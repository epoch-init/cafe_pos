"""
Cross-platform ESC/POS driver for the Nigachi NC-TP300 (and compatible 80mm thermal printers).
Supports:
1. Windows Spooler raw printing (via robust 32/64-bit ctypes winspool.drv with fuzzy matching & default printer fallback).
2. Windows COM/Serial ports (e.g. COM1, COM3 via \\.\COMx).
3. Linux CUPS URIs (e.g. usb://Printer/POS-80?serial=00FCE8ACDFBD) via CUPS backend or queue.
4. Linux CUPS Queue Names (e.g. 'POS-80', 'POS80') via 'lp -d <name> -o raw' / 'lpr -P <name> -l'.
5. Linux Direct Device Nodes (e.g. '/dev/usb/lp0', '/dev/ttyUSB0').
6. TCP Network printing (socket://<ip>:<port> or <ip>:<port> or <ip>) on Ubuntu and Windows.

Design constraints:
- Feeds 6 empty lines past the printhead so the cutter blade never cuts the footer text.
- Triggers the auto-cutter blade (GS V 0).
- NO cash drawer kick command is emitted.
- NO 'Hospitality Terminal' header text.
"""

import sys
import os
import re
import glob
import socket
import logging
import subprocess
import threading
from datetime import datetime
from decimal import Decimal

logger = logging.getLogger(__name__)

# Standard 80mm thermal receipt line character width (Font A)
RECEIPT_WIDTH = 42

# ESC/POS Command Constants
ESC = b'\x1b'
GS = b'\x1d'

CMD_INIT = ESC + b'@'                    # Initialize printer
CMD_ALIGN_LEFT = ESC + b'a\x00'          # Left align
CMD_ALIGN_CENTER = ESC + b'a\x01'        # Center align
CMD_ALIGN_RIGHT = ESC + b'a\x02'         # Right align
CMD_BOLD_ON = ESC + b'E\x01'             # Bold on
CMD_BOLD_OFF = ESC + b'E\x00'            # Bold off
CMD_TEXT_NORMAL = GS + b'!\x00'          # 1x normal font size
CMD_TEXT_DOUBLE_HW = GS + b'!\x11'       # 2x height and 2x width
CMD_TEXT_DOUBLE_H = GS + b'!\x01'        # 2x height

# Auto-cutter: feed 6 blank lines to clear the blade offset, then trigger auto-cut (GS V 0)
CMD_FEED_AND_CUT = b"\n\n\n\n\n\n" + GS + b"V\x00"

def format_row(left_str: str, right_str: str, width: int = RECEIPT_WIDTH) -> str:
    """Formats a left-and-right justified row on the 80mm receipt."""
    left = str(left_str)
    right = str(right_str)
    space_needed = width - len(left) - len(right)
    if space_needed < 1:
        left = left[:max(0, width - len(right) - 2)] + ".."
        space_needed = width - len(left) - len(right)
    return left + (" " * max(1, space_needed)) + right

def build_customer_receipt_bytes(
    venue_name: str,
    table_name: str,
    server_name: str,
    items: list,
    total: float,
    paid_amount: float = None,
    change_due: float = None,
    payment_method: str = "Cash",
    order_id: int = None,
    footer_text: str = "Thank you for dining with us!"
) -> bytes:
    """
    Builds the binary ESC/POS stream for an itemized customer receipt.
    Removes 'Hospitality Terminal' and adds safe bottom margin before cutting.
    """
    buf = bytearray()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")

    # 1. Initialize
    buf.extend(CMD_INIT)

    # 2. Header
    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(CMD_BOLD_ON)
    buf.extend(CMD_TEXT_DOUBLE_HW)
    buf.extend(f"{venue_name.upper()}\n".encode('latin-1', 'replace'))
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)
    buf.extend(b"Asmara, Eritrea\n")
    buf.extend(b"------------------------------------------\n")
    buf.extend(b"*** CUSTOMER RECEIPT ***\n")
    buf.extend(b"------------------------------------------\n")

    # 3. Metadata
    buf.extend(CMD_ALIGN_LEFT)
    buf.extend(f"Date:        {now_str}\n".encode('latin-1', 'replace'))
    buf.extend(f"Server:      @{server_name}\n".encode('latin-1', 'replace'))
    buf.extend(f"Destination: {table_name}\n".encode('latin-1', 'replace'))
    if order_id:
        buf.extend(f"Order #:     #{order_id}\n".encode('latin-1', 'replace'))
    buf.extend(f"Payment:     {payment_method.upper()}\n".encode('latin-1', 'replace'))
    buf.extend(b"------------------------------------------\n")

    # 4. Items Table Header
    buf.extend(CMD_BOLD_ON)
    buf.extend(format_row("ITEM DESCRIPTION", "TOTAL").encode('latin-1', 'replace') + b"\n")
    buf.extend(CMD_BOLD_OFF)
    buf.extend(b"- - - - - - - - - - - - - - - - - - - - -\n")

    # 5. Items Lines
    for item in items:
        qty = float(item.get('qty', 1))
        price = float(item.get('price', item.get('unit_price', 0)))
        line_total = qty * price
        name = item.get('receipt_name') or item.get('name') or item.get('product_name') or "Item"

        buf.extend(CMD_BOLD_ON)
        buf.extend(format_row(f"{name}", f"{line_total:.2f} Nfk").encode('latin-1', 'replace') + b"\n")
        buf.extend(CMD_BOLD_OFF)
        buf.extend(f"  {qty:g}x @ {price:.2f} Nfk each\n".encode('latin-1', 'replace'))

    buf.extend(b"==========================================\n")

    # 6. Total Box
    buf.extend(CMD_BOLD_ON)
    buf.extend(CMD_TEXT_DOUBLE_H)
    buf.extend(format_row("TOTAL DUE:", f"{total:.2f} Nfk").encode('latin-1', 'replace') + b"\n")
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)
    buf.extend(b"==========================================\n")

    if paid_amount is not None:
        buf.extend(format_row("Tendered:", f"{float(paid_amount):.2f} Nfk").encode('latin-1', 'replace') + b"\n")
    if change_due is not None and float(change_due) >= 0:
        buf.extend(CMD_BOLD_ON)
        buf.extend(format_row("Change Due:", f"{float(change_due):.2f} Nfk").encode('latin-1', 'replace') + b"\n")
        buf.extend(CMD_BOLD_OFF)

    # 7. Footer & Safe Auto-Cut Spacing
    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(b"------------------------------------------\n")
    if footer_text:
        buf.extend(f"{footer_text}\n".encode('latin-1', 'replace'))
    buf.extend(b"*** THANK YOU & COME AGAIN ***\n")

    # 6 lines of blank feed so the cutter never cuts across the text
    buf.extend(CMD_FEED_AND_CUT)

    return bytes(buf)

def build_kitchen_ticket_bytes(
    venue_name: str,
    station_name: str,
    table_name: str,
    server_name: str,
    items: list,
    order_id: int = None
) -> bytes:
    """
    Builds the binary ESC/POS stream for a Kitchen Order Ticket (KOT).
    Feeds past printhead and executes auto-cut.
    """
    buf = bytearray()
    time_str = datetime.now().strftime("%H:%M:%S")

    buf.extend(CMD_INIT)
    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(CMD_BOLD_ON)
    buf.extend(CMD_TEXT_DOUBLE_HW)
    buf.extend(f"*** {station_name.upper()} ***\n".encode('latin-1', 'replace'))
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)
    buf.extend(b"KITCHEN ORDER TICKET (KOT)\n")
    buf.extend(b"------------------------------------------\n")

    buf.extend(CMD_BOLD_ON)
    buf.extend(CMD_TEXT_DOUBLE_HW)
    buf.extend(f"{table_name.upper()}\n".encode('latin-1', 'replace'))
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)

    buf.extend(f"Server: @{server_name} | Time: {time_str}\n".encode('latin-1', 'replace'))
    if order_id:
        buf.extend(f"Ticket: #{order_id}\n".encode('latin-1', 'replace'))
    buf.extend(b"==========================================\n")

    buf.extend(CMD_ALIGN_LEFT)
    buf.extend(CMD_BOLD_ON)
    for item in items:
        qty = item.get('qty', 1)
        name = item.get('name') or item.get('product_name') or item.get('receipt_name') or "Item"
        buf.extend(CMD_TEXT_DOUBLE_H)
        buf.extend(f"[ {qty:g} ] {name}\n".encode('latin-1', 'replace'))
        buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)

    buf.extend(b"------------------------------------------\n")
    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(b"*** PREPARATION COPY ***\n")

    buf.extend(CMD_FEED_AND_CUT)

    return bytes(buf)

def build_server_cashout_bytes(
    venue_name: str,
    server_name: str,
    server_role: str,
    shift_id: int,
    shift_name: str,
    order_count: int,
    total_sales: float,
    items_sold: list = None
) -> bytes:
    """
    Builds the binary ESC/POS stream for a Server End-of-Shift Cash-Out Slip.
    """
    buf = bytearray()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")

    buf.extend(CMD_INIT)
    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(CMD_BOLD_ON)
    buf.extend(CMD_TEXT_DOUBLE_HW)
    buf.extend(f"{venue_name.upper()}\n".encode('latin-1', 'replace'))
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)
    buf.extend(b"SERVER CASH-OUT REPORT\n")
    buf.extend(b"------------------------------------------\n")

    buf.extend(CMD_ALIGN_LEFT)
    buf.extend(f"Server:     @{server_name} ({server_role.upper()})\n".encode('latin-1', 'replace'))
    buf.extend(f"Shift:      #{shift_id} ({shift_name})\n".encode('latin-1', 'replace'))
    buf.extend(f"Printed:    {now_str}\n".encode('latin-1', 'replace'))
    buf.extend(b"------------------------------------------\n")

    buf.extend(CMD_BOLD_ON)
    buf.extend(format_row("TOTAL ORDERS:", str(order_count)).encode('latin-1', 'replace') + b"\n")
    buf.extend(CMD_TEXT_DOUBLE_H)
    buf.extend(format_row("TOTAL REVENUE:", f"{total_sales:.2f} Nfk").encode('latin-1', 'replace') + b"\n")
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)
    buf.extend(b"==========================================\n")

    if items_sold:
        buf.extend(CMD_ALIGN_CENTER)
        buf.extend(b"-- ITEMS SOLD --\n")
        buf.extend(CMD_ALIGN_LEFT)
        for it in items_sold:
            qty = it.get('quantity', it.get('qty', 1))
            name = it.get('name', 'Item')
            price = float(it.get('total_price', it.get('subtotal', 0)))
            buf.extend(format_row(f"{qty:g}x {name}", f"{price:.2f} Nfk").encode('latin-1', 'replace') + b"\n")
        buf.extend(b"------------------------------------------\n")

    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(b"*** SERVER RECONCILIATION SLIP ***\n")
    buf.extend(b"Please hand to Cashier or Manager\n")
    buf.extend(CMD_FEED_AND_CUT)

    return bytes(buf)

def build_cashier_summary_bytes(
    venue_name: str,
    shift_id: int,
    shift_name: str,
    totals: dict,
    employees: list = None
) -> bytes:
    """
    Builds the binary ESC/POS stream for a Cashier Shift Drawer Audit Sheet.
    """
    buf = bytearray()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")

    buf.extend(CMD_INIT)
    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(CMD_BOLD_ON)
    buf.extend(CMD_TEXT_DOUBLE_HW)
    buf.extend(f"{venue_name.upper()}\n".encode('latin-1', 'replace'))
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)
    buf.extend(b"CASHIER SHIFT DRAWER AUDIT\n")
    buf.extend(b"------------------------------------------\n")

    buf.extend(CMD_ALIGN_LEFT)
    buf.extend(f"Shift:      #{shift_id} ({shift_name})\n".encode('latin-1', 'replace'))
    buf.extend(f"Printed:    {now_str}\n".encode('latin-1', 'replace'))
    buf.extend(b"==========================================\n")

    total_cash = float(totals.get('total_cash', 0))
    total_card = float(totals.get('total_card', 0))
    total_trans = float(totals.get('total_transfer', 0))
    order_count = totals.get('orders_count', 0)

    buf.extend(CMD_BOLD_ON)
    buf.extend(CMD_TEXT_DOUBLE_H)
    buf.extend(format_row("TOTAL CASH:", f"{total_cash:.2f} Nfk").encode('latin-1', 'replace') + b"\n")
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)
    buf.extend(b"------------------------------------------\n")
    buf.extend(format_row("Card Payments:", f"{total_card:.2f} Nfk").encode('latin-1', 'replace') + b"\n")
    buf.extend(format_row("Mobile Transfer:", f"{total_trans:.2f} Nfk").encode('latin-1', 'replace') + b"\n")
    buf.extend(format_row("Total Orders:", str(order_count)).encode('latin-1', 'replace') + b"\n")
    buf.extend(b"==========================================\n")

    if employees:
        buf.extend(CMD_ALIGN_CENTER)
        buf.extend(b"-- STAFF CASH BREAKDOWN --\n")
        buf.extend(CMD_ALIGN_LEFT)
        for emp in employees:
            uname = emp.get('username', 'staff')
            orders = emp.get('orders_count', 0)
            cash = float(emp.get('cash_total', 0))
            buf.extend(format_row(f"@{uname} ({orders} ord)", f"{cash:.2f} Nfk").encode('latin-1', 'replace') + b"\n")
        buf.extend(b"------------------------------------------\n")

    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(b"*** VERIFIED CASH DRAWER BALANCE ***\n")
    buf.extend(CMD_FEED_AND_CUT)

    return bytes(buf)

def build_test_slip_bytes(venue_name: str, target: str) -> bytes:
    """Builds a diagnostic test slip with safe auto-cut."""
    buf = bytearray()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    buf.extend(CMD_INIT)
    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(CMD_BOLD_ON)
    buf.extend(CMD_TEXT_DOUBLE_HW)
    buf.extend(b"TEST PRINT OK\n")
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)
    buf.extend(f"{venue_name.upper()}\n".encode('latin-1', 'replace'))
    buf.extend(b"Nigachi NC-TP300 Thermal Printer\n")
    buf.extend(b"------------------------------------------\n")
    buf.extend(CMD_ALIGN_LEFT)
    buf.extend(f"Timestamp:  {now_str}\n".encode('latin-1', 'replace'))
    buf.extend(f"Target:     {target}\n".encode('latin-1', 'replace'))
    buf.extend(f"Platform:   {sys.platform}\n".encode('latin-1', 'replace'))
    buf.extend(b"Column:     42 Columns (80mm Paper Roll)\n")
    buf.extend(b"Auto-Cut:   Enabled (GS V 0)\n")
    buf.extend(b"Drawer:     Manual (No Kick Command)\n")
    buf.extend(b"------------------------------------------\n")
    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(b"*** ZEMEN POS HARDWARE LINK OK ***\n")

    buf.extend(CMD_FEED_AND_CUT)

    return bytes(buf)

# ---------------------------------------------------------------------------
# Hardware Dispatchers (Network Socket, Linux CUPS / USB, Windows Spooler)
# ---------------------------------------------------------------------------

def _is_network_target(target: str) -> bool:
    """Checks if the target is an IP address or network host."""
    clean = target.lower().strip()
    if clean.startswith("usb://") or clean.startswith("/dev/") or clean.startswith("com"):
        return False
    if clean.startswith("socket://"):
        return True
    if ":" in clean:
        parts = clean.split(":")
        if parts[-1].isdigit():
            return True
    if clean.count(".") == 3 and all(p.isdigit() for p in clean.split(".")):
        return True
    return False

def _send_network(host: str, port: int, data: bytes, timeout: float = 4.0) -> tuple[bool, str]:
    """Sends raw bytes over standard TCP socket (port 9100). Works on Ubuntu & Windows."""
    try:
        with socket.create_connection((host, port), timeout=timeout) as sock:
            sock.sendall(data)
        return True, f"Printed successfully via network socket ({host}:{port})"
    except Exception as e:
        logger.warning(f"Network printer connection to {host}:{port} failed: {e}")
        return False, f"Network print error ({host}:{port}): {e}"

# ---------------------------------------------------------------------------
# Linux CUPS & Device Helpers
# ---------------------------------------------------------------------------

def _find_cups_queue(target_or_uri: str) -> str | None:
    """Finds existing CUPS queue for a printer name or device URI from 'lpstat -v'."""
    try:
        res = subprocess.run(["lpstat", "-v"], capture_output=True, text=True, timeout=3)
        if res.returncode == 0:
            lines = res.stdout.splitlines()

            for line in lines:
                m = re.search(r'device\s+for\s+([^:]+):\s*(.+)', line)
                if m:
                    q_name = m.group(1).strip()
                    q_uri = m.group(2).strip()
                    if q_name.lower() == target_or_uri.lower():
                        return q_name

            for line in lines:
                m = re.search(r'device\s+for\s+([^:]+):\s*(.+)', line)
                if m:
                    q_name = m.group(1).strip()
                    q_uri = m.group(2).strip()
                    if target_or_uri.lower() in q_uri.lower() or q_uri.lower() in target_or_uri.lower():
                        return q_name
                    if "serial=" in target_or_uri:
                        serial = target_or_uri.split("serial=")[-1].split("&")[0].strip()
                        if serial and serial.lower() in q_uri.lower():
                            return q_name
    except Exception as e:
        logger.warning(f"Error querying lpstat: {e}")
    return None

def _send_linux_cups_queue(queue_name: str, data: bytes) -> tuple[bool, str]:
    """Sends raw bytes to a CUPS printer queue using 'lp -d <queue> -o raw' or 'lpr'."""
    try:
        proc = subprocess.run(
            ["lp", "-d", queue_name, "-o", "raw"],
            input=data,
            capture_output=True,
            timeout=8
        )
        if proc.returncode == 0:
            return True, f"Printed successfully via CUPS queue '{queue_name}'"
        err_msg = proc.stderr.decode('utf-8', 'replace').strip()
    except FileNotFoundError:
        err_msg = "lp command not found"
    except Exception as e:
        err_msg = str(e)

    try:
        proc = subprocess.run(
            ["lpr", "-P", queue_name, "-l"],
            input=data,
            capture_output=True,
            timeout=8
        )
        if proc.returncode == 0:
            return True, f"Printed successfully via LPR queue '{queue_name}'"
        err_msg += f"; lpr error: {proc.stderr.decode('utf-8', 'replace').strip()}"
    except Exception as e:
        err_msg += f"; lpr failed: {e}"

    return False, f"CUPS print to '{queue_name}' failed: {err_msg}"

def _send_cups_backend_usb(uri: str, data: bytes) -> tuple[bool, str]:
    """Sends raw bytes directly through the CUPS USB backend executable."""
    backend_candidates = ["/usr/lib/cups/backend/usb", "/usr/libexec/cups/backend/usb"]
    backend_path = None
    for path in backend_candidates:
        if os.path.isfile(path) and os.access(path, os.X_OK):
            backend_path = path
            break

    if not backend_path:
        return False, "CUPS USB backend executable not found on system."

    try:
        env = os.environ.copy()
        env["DEVICE_URI"] = uri
        proc = subprocess.run(
            [backend_path, "1", "zemen", "Receipt", "1", ""],
            input=data,
            env=env,
            capture_output=True,
            timeout=8
        )
        if proc.returncode == 0:
            return True, f"Printed successfully via CUPS USB backend ({uri})"
        err = proc.stderr.decode('utf-8', 'replace').strip()
        return False, f"CUPS USB backend error: {err or f'exit code {proc.returncode}'}"
    except Exception as e:
        return False, f"Direct CUPS USB backend failed: {e}"

def _send_linux_device(device_path: str, data: bytes) -> tuple[bool, str]:
    """Sends raw bytes to a Linux character device (e.g. /dev/usb/lp0)."""
    try:
        with open(device_path, "wb", buffering=0) as f:
            f.write(data)
        return True, f"Printed successfully to device {device_path}"
    except Exception as e:
        logger.warning(f"Linux direct device printing to {device_path} failed: {e}")
        return False, f"Linux device error ({device_path}): {e}"

# ---------------------------------------------------------------------------
# Windows Spooler & Hardware Helpers (Bulletproof 32/64-bit ctypes)
# ---------------------------------------------------------------------------

def _get_windows_spooler_api():
    """
    Configures explicit 64-bit and 32-bit ctypes function signatures on winspool.drv.
    Prevents 64-bit pointer truncation and invalid parameter errors.
    """
    import ctypes
    from ctypes import wintypes

    winspool = ctypes.WinDLL("winspool.drv", use_last_error=True)

    class DOC_INFO_1W(ctypes.Structure):
        _fields_ = [
            ("pDocName", wintypes.LPWSTR),
            ("pOutputFile", wintypes.LPWSTR),
            ("pDatatype", wintypes.LPWSTR),
        ]

    # OpenPrinterW(LPWSTR, LPHANDLE, LPPRINTER_DEFAULTSW)
    winspool.OpenPrinterW.restype = wintypes.BOOL
    winspool.OpenPrinterW.argtypes = [wintypes.LPWSTR, ctypes.POINTER(wintypes.HANDLE), ctypes.c_void_p]

    # StartDocPrinterW(HANDLE, DWORD, LPBYTE)
    winspool.StartDocPrinterW.restype = wintypes.DWORD
    winspool.StartDocPrinterW.argtypes = [wintypes.HANDLE, wintypes.DWORD, ctypes.POINTER(DOC_INFO_1W)]

    # StartPagePrinter(HANDLE)
    winspool.StartPagePrinter.restype = wintypes.BOOL
    winspool.StartPagePrinter.argtypes = [wintypes.HANDLE]

    # WritePrinter(HANDLE, LPVOID, DWORD, LPDWORD)
    winspool.WritePrinter.restype = wintypes.BOOL
    winspool.WritePrinter.argtypes = [wintypes.HANDLE, ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(wintypes.DWORD)]

    # EndPagePrinter(HANDLE)
    winspool.EndPagePrinter.restype = wintypes.BOOL
    winspool.EndPagePrinter.argtypes = [wintypes.HANDLE]

    # EndDocPrinter(HANDLE)
    winspool.EndDocPrinter.restype = wintypes.BOOL
    winspool.EndDocPrinter.argtypes = [wintypes.HANDLE]

    # ClosePrinter(HANDLE)
    winspool.ClosePrinter.restype = wintypes.BOOL
    winspool.ClosePrinter.argtypes = [wintypes.HANDLE]

    return winspool, DOC_INFO_1W

def _get_windows_default_printer() -> str | None:
    """Returns the Windows default printer name via GetDefaultPrinterW."""
    try:
        import ctypes
        from ctypes import wintypes

        winspool = ctypes.WinDLL("winspool.drv", use_last_error=True)
        size = wintypes.DWORD(0)
        winspool.GetDefaultPrinterW(None, ctypes.byref(size))
        if size.value > 0:
            buf = ctypes.create_unicode_buffer(size.value)
            if winspool.GetDefaultPrinterW(buf, ctypes.byref(size)):
                return buf.value.strip()
    except Exception:
        pass
    return None

def _get_windows_installed_printers() -> list[str]:
    """Returns a list of all installed printer names on Windows using PRINTER_INFO_4W."""
    names = []
    try:
        import ctypes
        from ctypes import wintypes

        winspool = ctypes.WinDLL("winspool.drv", use_last_error=True)
        PRINTER_ENUM_LOCAL = 0x00000002
        PRINTER_ENUM_CONNECTIONS = 0x00000004
        flags = PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS

        class PRINTER_INFO_4W(ctypes.Structure):
            _fields_ = [
                ("pPrinterName", wintypes.LPWSTR),
                ("pServerName", wintypes.LPWSTR),
                ("Attributes", wintypes.DWORD),
            ]

        needed = wintypes.DWORD(0)
        returned = wintypes.DWORD(0)
        winspool.EnumPrintersW(flags, None, 4, None, 0, ctypes.byref(needed), ctypes.byref(returned))
        if needed.value > 0:
            buf = ctypes.create_string_buffer(needed.value)
            if winspool.EnumPrintersW(flags, None, 4, buf, needed.value, ctypes.byref(needed), ctypes.byref(returned)):
                printers = ctypes.cast(buf, ctypes.POINTER(PRINTER_INFO_4W))
                for i in range(returned.value):
                    p_name = printers[i].pPrinterName
                    if p_name and p_name not in names:
                        names.append(p_name)
    except Exception as e:
        logger.warning(f"Error enumerating Windows printers: {e}")
    return names

def _resolve_windows_printer_name(requested_name: str) -> str:
    """
    Intelligently resolves the exact Windows printer name:
    1. If requested_name is 'default' or empty, returns the default printer.
    2. Exact case-insensitive match against installed printers.
    3. Substring match (e.g. user typed 'POS-80' and installed name is 'POS-80 Series').
    """
    installed = _get_windows_installed_printers()
    req = requested_name.strip()

    if not req or req.lower() in ("default", "default printer", "(default)"):
        default_p = _get_windows_default_printer()
        if default_p:
            return default_p
        if installed:
            return installed[0]
        return req

    # Exact case-insensitive match
    for p in installed:
        if p.lower() == req.lower():
            return p

    # Normalized comparison (ignore dashes, underscores, spaces)
    def normalize(s: str) -> str:
        return re.sub(r'[\s\-_]', '', s).lower()

    norm_req = normalize(req)
    for p in installed:
        if normalize(p) == norm_req:
            return p

    # Substring search (e.g. 'POS-80' in 'POS-80 Series', or 'Nigachi' in 'Nigachi NC-TP300')
    for p in installed:
        if req.lower() in p.lower() or p.lower() in req.lower():
            return p

    return req

def _send_windows_spooler(printer_name: str, data: bytes) -> tuple[bool, str]:
    """
    Sends raw bytes to the Windows Print Spooler using standard library ctypes (winspool.drv).
    Configures full 64-bit argument/return types and attempts fuzzy printer name resolution.
    """
    import ctypes
    from ctypes import wintypes

    resolved_name = _resolve_windows_printer_name(printer_name)

    try:
        winspool, DOC_INFO_1W = _get_windows_spooler_api()
        handle = wintypes.HANDLE()

        if not winspool.OpenPrinterW(resolved_name, ctypes.byref(handle), None):
            err_code = ctypes.get_last_error()
            installed = _get_windows_installed_printers()
            hint = f" Available Windows printers: {installed}" if installed else ""
            return False, f"Windows could not open printer '{resolved_name}' (Error {err_code}: {ctypes.FormatError(err_code).strip()}).{hint}"

        try:
            doc_info = DOC_INFO_1W("Zemen_POS_Receipt", None, "RAW")
            job_id = winspool.StartDocPrinterW(handle, 1, ctypes.byref(doc_info))
            if job_id <= 0:
                err_code = ctypes.get_last_error()
                return False, f"Windows failed to start print job on '{resolved_name}' (Error {err_code}: {ctypes.FormatError(err_code).strip()})"

            winspool.StartPagePrinter(handle)
            written = wintypes.DWORD(0)
            raw_buf = (ctypes.c_char * len(data)).from_buffer_copy(data)
            success = winspool.WritePrinter(handle, raw_buf, len(data), ctypes.byref(written))
            winspool.EndPagePrinter(handle)
            winspool.EndDocPrinter(handle)

            if not success or written.value == 0:
                err_code = ctypes.get_last_error()
                return False, f"Windows Spooler write failed on '{resolved_name}' (Error {err_code})"

            return True, f"Printed successfully via Windows Spooler ('{resolved_name}')"
        finally:
            winspool.ClosePrinter(handle)

    except Exception as e:
        logger.warning(f"Windows Spooler printing to '{resolved_name}' failed: {e}")
        return False, f"Windows spooler error on '{resolved_name}': {e}"

def _send_windows_serial(port_name: str, data: bytes) -> tuple[bool, str]:
    """Sends raw bytes to a Windows COM port (e.g. COM1, COM3)."""
    clean_port = port_name.upper().strip()
    device_path = f"\\\\.\\{clean_port}" if not clean_port.startswith("\\\\.\\") else clean_port
    try:
        with open(device_path, "wb", buffering=0) as f:
            f.write(data)
        return True, f"Printed successfully to Windows serial port ({clean_port})"
    except Exception as e:
        return False, f"Windows COM port error ({clean_port}): {e}"

# ---------------------------------------------------------------------------
# Cross-Platform Hardware Auto-Detection
# ---------------------------------------------------------------------------

def detect_system_printers() -> list[dict]:
    """
    Discovers available local printers on Ubuntu (CUPS queues, discovery URIs, /dev/usb/lp*)
    and Windows (Spooler print queues & default printer).
    """
    results = []

    # 1. Linux / Ubuntu Discovery
    if sys.platform.startswith("linux") or sys.platform == "darwin":
        try:
            res = subprocess.run(["lpstat", "-v"], capture_output=True, text=True, timeout=3)
            if res.returncode == 0:
                for line in res.stdout.splitlines():
                    m = re.search(r'device\s+for\s+([^:]+):\s*(.+)', line)
                    if m:
                        q_name = m.group(1).strip()
                        q_uri = m.group(2).strip()
                        results.append({
                            "name": f"CUPS Queue: {q_name}",
                            "target": q_name,
                            "uri": q_uri,
                            "type": "cups_queue"
                        })
        except Exception:
            pass

        try:
            res = subprocess.run(["lpinfo", "-v"], capture_output=True, text=True, timeout=3)
            if res.returncode == 0:
                for line in res.stdout.splitlines():
                    parts = line.strip().split(None, 1)
                    if len(parts) == 2 and parts[0] == "direct" and parts[1].startswith("usb://"):
                        uri = parts[1].strip()
                        if not any(r.get("uri") == uri for r in results):
                            short = uri.split("://")[-1].split("?")[0]
                            results.append({
                                "name": f"USB Device: {short}",
                                "target": uri,
                                "uri": uri,
                                "type": "cups_usb_uri"
                            })
        except Exception:
            pass

        for node in glob.glob("/dev/usb/lp*"):
            if not any(r.get("target") == node for r in results):
                results.append({
                    "name": f"Device Node ({node})",
                    "target": node,
                    "uri": node,
                    "type": "device_node"
                })

    # 2. Windows Discovery via Spooler API
    elif sys.platform == "win32":
        default_printer = _get_windows_default_printer()
        installed_printers = _get_windows_installed_printers()

        for p_name in installed_printers:
            is_default = (default_printer and p_name.lower() == default_printer.lower())
            label = f"{p_name} (Default)" if is_default else p_name
            results.append({
                "name": label,
                "target": p_name,
                "uri": p_name,
                "is_default": bool(is_default),
                "type": "windows_queue"
            })

    return results

# ---------------------------------------------------------------------------
# Master Dispatch Engine
# ---------------------------------------------------------------------------

def send_raw_to_printer(target: str, data: bytes) -> tuple[bool, str]:
    """
    Main dispatch engine. Intelligently selects the correct protocol:
    1. TCP Socket if IP or host:port.
    2. Windows Spooler or COM port on Windows.
    3. CUPS USB URI or CUPS Printer Queue Name on Linux.
    4. Direct Linux device path (/dev/usb/lp0).
    """
    clean_target = (target or "").strip()
    if not clean_target:
        return False, "Printer target is empty or not configured."

    # 1. Network Target: IP address or host:port
    if _is_network_target(clean_target):
        net_target = clean_target.replace("socket://", "")
        if ":" in net_target:
            parts = net_target.split(":")
            host = parts[0].strip()
            try:
                port = int(parts[1].strip())
                return _send_network(host, port, data)
            except ValueError:
                pass
        return _send_network(net_target, 9100, data)

    # 2. Windows Operating System Dispatch Logic
    if sys.platform == "win32":
        # Check if COM/Serial port: COM1, COM3, \\.\COM3
        clean_upper = clean_target.upper()
        if re.match(r'^(?:\\\\\.\\)?COM\d+$', clean_upper):
            return _send_windows_serial(clean_upper, data)

        # Standard Windows Spooler queue name
        return _send_windows_spooler(clean_target, data)

    # 3. Linux / Ubuntu Dispatch Logic
    if sys.platform.startswith("linux") or sys.platform == "darwin":
        if clean_target.startswith("/dev/"):
            return _send_linux_device(clean_target, data)

        mapped_queue = _find_cups_queue(clean_target)
        if mapped_queue:
            success, msg = _send_linux_cups_queue(mapped_queue, data)
            if success:
                return True, msg

        if clean_target.startswith("usb://"):
            b_success, b_msg = _send_cups_backend_usb(clean_target, data)
            if b_success:
                return True, b_msg

            raw_queue_name = "Zemen_POS80"
            try:
                subprocess.run(
                    ["lpadmin", "-p", raw_queue_name, "-E", "-v", clean_target, "-m", "raw"],
                    capture_output=True,
                    timeout=5
                )
                success, msg = _send_linux_cups_queue(raw_queue_name, data)
                if success:
                    return True, f"Printed via auto-created raw queue ({raw_queue_name})"
            except Exception:
                pass

        return _send_linux_cups_queue(clean_target, data)

    return False, f"Unsupported printer configuration on {sys.platform}: '{clean_target}'"

def dispatch_print_in_background(target: str, data: bytes):
    """Fires the print job in a daemon thread so POS checkout responses remain instantaneous."""
    if not target:
        return
    thread = threading.Thread(target=send_raw_to_printer, args=(target, data), daemon=True)
    thread.start()
