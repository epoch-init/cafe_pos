"""
Cross-platform ESC/POS driver for the Nigachi NC-TP300 (and compatible 80mm thermal printers).
Supports:
1. TCP Network printing (socket://<ip>:<port> or <ip>:<port> or <ip>) on Ubuntu and Windows.
2. Windows Spooler raw printing (by printer name e.g. 'Nigachi NC-TP300' or 'POS80') via ctypes.
3. Linux direct device node printing (e.g. '/dev/usb/lp0', '/dev/ttyUSB0').

Design constraints:
- Feeds 5 empty lines at the end of the slip to clear the manual tear bar.
- NO auto-cut command is emitted.
- NO cash drawer kick command is emitted.
"""

import sys
import socket
import logging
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

def format_row(left_str: str, right_str: str, width: int = RECEIPT_WIDTH) -> str:
    """Formats a left-and-right justified row on the 80mm receipt."""
    left = str(left_str)
    right = str(right_str)
    space_needed = width - len(left) - len(right)
    if space_needed < 1:
        # Wrap left text if it's too long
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
    Ends with 5 line feeds for manual tear-off.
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
    buf.extend(b"HOSPITALITY TERMINAL\n")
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

        # Line 1: Item description and subtotal
        buf.extend(CMD_BOLD_ON)
        buf.extend(format_row(f"{name}", f"{line_total:.2f} Nfk").encode('latin-1', 'replace') + b"\n")
        buf.extend(CMD_BOLD_OFF)

        # Line 2: Quantity x unit price breakdown
        buf.extend(f"  {qty:g}x @ {price:.2f} Nfk each\n".encode('latin-1', 'replace'))

    buf.extend(b"==========================================\n")

    # 6. Total Box
    buf.extend(CMD_BOLD_ON)
    buf.extend(CMD_TEXT_DOUBLE_H)
    buf.extend(format_row("TOTAL DUE:", f"{total:.2f} Nfk").encode('latin-1', 'replace') + b"\n")
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)
    buf.extend(b"==========================================\n")

    # Tendered and change
    if paid_amount is not None:
        buf.extend(format_row("Tendered:", f"{float(paid_amount):.2f} Nfk").encode('latin-1', 'replace') + b"\n")
    if change_due is not None and float(change_due) >= 0:
        buf.extend(CMD_BOLD_ON)
        buf.extend(format_row("Change Due:", f"{float(change_due):.2f} Nfk").encode('latin-1', 'replace') + b"\n")
        buf.extend(CMD_BOLD_OFF)

    # 7. Footer & Tear-off Spacing
    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(b"------------------------------------------\n")
    if footer_text:
        buf.extend(f"{footer_text}\n".encode('latin-1', 'replace'))
    buf.extend(b"*** THANK YOU & COME AGAIN ***\n")

    # 5 blank line feeds to advance paper past the manual tear bar
    buf.extend(b"\n\n\n\n\n")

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
    Ends with 5 line feeds for manual tear-off.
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

    # Large Table Identifier
    buf.extend(CMD_BOLD_ON)
    buf.extend(CMD_TEXT_DOUBLE_HW)
    buf.extend(f"{table_name.upper()}\n".encode('latin-1', 'replace'))
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)

    buf.extend(f"Server: @{server_name} | Time: {time_str}\n".encode('latin-1', 'replace'))
    if order_id:
        buf.extend(f"Ticket: #{order_id}\n".encode('latin-1', 'replace'))
    buf.extend(b"==========================================\n")

    # Prep Items list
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

    # 5 blank line feeds for manual tear bar
    buf.extend(b"\n\n\n\n\n")

    return bytes(buf)

def build_test_slip_bytes(venue_name: str, target: str) -> bytes:
    """Builds a diagnostic test slip."""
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
    buf.extend(b"Tear-off:   Manual (5 Feed Lines)\n")
    buf.extend(b"Drawer:     Manual (No Kick Command)\n")
    buf.extend(b"------------------------------------------\n")
    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(b"*** ZEMEN POS HARDWARE LINK OK ***\n")
    buf.extend(b"\n\n\n\n\n")

    return bytes(buf)

# ---------------------------------------------------------------------------
# Hardware Dispatchers (Network Socket, Windows Spooler, Linux Device Node)
# ---------------------------------------------------------------------------

def _send_network(host: str, port: int, data: bytes, timeout: float = 4.0) -> tuple[bool, str]:
    """Sends raw bytes over standard TCP socket (port 9100). Works on Ubuntu & Windows."""
    try:
        with socket.create_connection((host, port), timeout=timeout) as sock:
            sock.sendall(data)
        return True, f"Printed successfully via network socket ({host}:{port})"
    except Exception as e:
        logger.warning(f"Network printer connection to {host}:{port} failed: {e}")
        return False, f"Network print error ({host}:{port}): {e}"

def _send_windows_spooler(printer_name: str, data: bytes) -> tuple[bool, str]:
    """
    Sends raw bytes to the Windows Print Spooler using standard library ctypes (winspool.drv).
    Requires zero external pip packages and compiles cleanly into standalone Nuitka executables.
    """
    try:
        import ctypes
        from ctypes import wintypes

        winspool = ctypes.WinDLL("winspool.drv")

        class DOC_INFO_1W(ctypes.Structure):
            _fields_ = [
                ("pDocName", wintypes.LPWSTR),
                ("pOutputFile", wintypes.LPWSTR),
                ("pDatatype", wintypes.LPWSTR),
            ]

        handle = wintypes.HANDLE()
        if not winspool.OpenPrinterW(printer_name, ctypes.byref(handle), None):
            return False, f"Windows Spooler could not open printer: '{printer_name}'"

        try:
            doc_info = DOC_INFO_1W("Zemen_POS_Receipt", None, "RAW")
            job_id = winspool.StartDocPrinterW(handle, 1, ctypes.byref(doc_info))
            if job_id <= 0:
                return False, f"Windows Spooler failed to start print job on '{printer_name}'"

            winspool.StartPagePrinter(handle)
            written = wintypes.DWORD()
            winspool.WritePrinter(handle, data, len(data), ctypes.byref(written))
            winspool.EndPagePrinter(handle)
            winspool.EndDocPrinter(handle)
            return True, f"Printed successfully via Windows Spooler ('{printer_name}')"
        finally:
            winspool.ClosePrinter(handle)
    except Exception as e:
        logger.warning(f"Windows Spooler printing to '{printer_name}' failed: {e}")
        return False, f"Windows spooler error: {e}"

def _send_linux_device(device_path: str, data: bytes) -> tuple[bool, str]:
    """Sends raw bytes to a Linux character device (e.g. /dev/usb/lp0)."""
    try:
        with open(device_path, "wb", buffering=0) as f:
            f.write(data)
        return True, f"Printed successfully to device {device_path}"
    except Exception as e:
        logger.warning(f"Linux direct device printing to {device_path} failed: {e}")
        return False, f"Linux device error ({device_path}): {e}"

def send_raw_to_printer(target: str, data: bytes) -> tuple[bool, str]:
    """
    Inspects the target string and operating system, selecting the correct driver:
    - If IP or IP:Port: uses TCP network socket (cross-platform).
    - If Windows: uses Windows print spooler queue.
    - If Linux device path: writes to character device.
    """
    clean_target = (target or "").strip()
    if not clean_target:
        return False, "Printer target is empty or not configured."

    # 1. Network Target: IP address or host:port
    # Examples: '192.168.1.100:9100', '192.168.1.100', 'socket://192.168.1.100:9100'
    net_target = clean_target.replace("socket://", "")
    if ":" in net_target:
        parts = net_target.split(":")
        host = parts[0].strip()
        try:
            port = int(parts[1].strip())
            return _send_network(host, port, data)
        except ValueError:
            pass
    elif any(char.isdigit() for char in net_target) and net_target.count(".") == 3:
        # IPv4 without explicit port -> default thermal port 9100
        return _send_network(net_target, 9100, data)

    # 2. Windows Operating System Queue Name
    if sys.platform == "win32":
        return _send_windows_spooler(clean_target, data)

    # 3. Linux Direct Device Node
    if clean_target.startswith("/dev/"):
        return _send_linux_device(clean_target, data)

    # 4. Fallback: try TCP on port 9100 as hostname
    return _send_network(clean_target, 9100, data)

def dispatch_print_in_background(target: str, data: bytes):
    """Fires the print job in a daemon thread so POS checkout responses remain instantaneous."""
    if not target:
        return
    thread = threading.Thread(target=send_raw_to_printer, args=(target, data), daemon=True)
    thread.start()
