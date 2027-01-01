"""
Cross-platform ESC/POS driver for the Nigachi NC-TP300 (and compatible 80mm thermal printers).
Supports Windows Spooler, Serial COM ports, Linux CUPS /dev/usb/lp*, and LAN network sockets.
Prints in English ASCII, auto-cut blade trigger (GS V 0), no cash drawer kick.
Dynamically scales physical thermal print typography (Font A/Font B selection, character height
multipliers, and line spacing dot units) according to the configured font_scale percentage.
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

RECEIPT_WIDTH = 42

ESC = b'\x1b'
GS = b'\x1d'

CMD_INIT = ESC + b'@'
CMD_ALIGN_LEFT = ESC + b'a\x00'
CMD_ALIGN_CENTER = ESC + b'a\x01'
CMD_ALIGN_RIGHT = ESC + b'a\x02'
CMD_BOLD_ON = ESC + b'E\x01'
CMD_BOLD_OFF = ESC + b'E\x00'
CMD_TEXT_NORMAL = GS + b'!\x00'
CMD_TEXT_DOUBLE_H = GS + b'!\x01'
CMD_TEXT_DOUBLE_W = GS + b'!\x10'
CMD_TEXT_DOUBLE_W_H = GS + b'!\x11'

CMD_FONT_A = ESC + b'M\x00'  # 12x24 font (standard)
CMD_FONT_B = ESC + b'M\x01'  # 9x17 font (condensed/compact)

CMD_FEED_AND_CUT = b"\n\n\n\n" + GS + b"V\x00"

def strip_non_ascii(text: str) -> str:
    if not text:
        return ""
    cleaned = re.sub(r'[\u1200-\u137F]', '', str(text))
    cleaned = re.sub(r'\(\s*\)', '', cleaned)
    cleaned = re.sub(r'\s+', ' ', cleaned).strip()
    return cleaned

def get_line_width_for_scale(font_scale: int = 100) -> int:
    """Returns row column character budget based on active font."""
    if font_scale <= 80:
        return 56
    elif font_scale <= 90:
        return 48
    return 42

def get_font_commands_for_scale(font_scale: int = 100) -> bytes:
    """
    Translates percentage scale (70% - 150%) into ESC/POS hardware font commands:
    - <= 80%: Condensed Font B with compact 24-dot line spacing (ESC 3 \x18).
    - 90%: Condensed Font B with relaxed 28-dot line spacing (ESC 3 \x1c).
    - 100% (default): Standard Font A with default 30-dot line spacing (ESC 2).
    - 110% - 120%: Standard Font A with expanded 36-dot line spacing (ESC 3 \x24).
    - >= 130%: Standard Font A with 42-dot line spacing (ESC 3 \x2a) and double-height emphasis.
    """
    if font_scale <= 80:
        return CMD_FONT_B + ESC + b'3\x18'
    elif font_scale <= 90:
        return CMD_FONT_B + ESC + b'3\x1c'
    elif font_scale == 100:
        return CMD_FONT_A + ESC + b'2'
    elif font_scale <= 120:
        return CMD_FONT_A + ESC + b'3\x24'
    else:
        return CMD_FONT_A + ESC + b'3\x2a'

def format_row(left_str: str, right_str: str, width: int = RECEIPT_WIDTH) -> str:
    left = str(left_str)
    right = str(right_str)
    space_needed = width - len(left) - len(right)
    if space_needed < 1:
        left = left[:max(0, width - len(right) - 2)] + ".."
        space_needed = width - len(left) - len(right)
    return left + (" " * max(1, space_needed)) + right

def format_item_english_display_name(item: dict) -> str:
    raw_name = item.get('name') or item.get('product_name') or item.get('receipt_name') or "Item"
    clean_name = strip_non_ascii(raw_name) or "Item"
    
    variant = item.get('variant_name') or item.get('variant') or item.get('portion_name')
    if variant:
        clean_variant = strip_non_ascii(variant)
        if clean_variant and clean_variant.lower() not in ("base", "none", "standard") and f"({clean_variant})" not in clean_name:
            return f"{clean_name} ({clean_variant})"
            
    return clean_name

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
    footer_text: str = "Thank you for dining with us!",
    font_scale: int = 100
) -> bytes:
    buf = bytearray()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
    clean_venue = strip_non_ascii(venue_name) or "ZEMEN POS"
    clean_server = strip_non_ascii(server_name) or "Staff"
    raw_table = strip_non_ascii(table_name) or "Walk-in"
    clean_table = raw_table if "table" in raw_table.lower() or "walk" in raw_table.lower() else f"Table {raw_table}"
    clean_footer = strip_non_ascii(footer_text) or "Thank you for visiting!"

    width = get_line_width_for_scale(font_scale)
    sep_line = ("-" * width + "\n").encode('ascii')
    double_sep_line = ("=" * width + "\n").encode('ascii')
    dot_sep_line = ("- " * (width // 2) + "\n").encode('ascii')

    buf.extend(CMD_INIT)
    buf.extend(get_font_commands_for_scale(font_scale))

    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(CMD_BOLD_ON)
    if font_scale >= 120:
        buf.extend(CMD_TEXT_DOUBLE_H)
    buf.extend(f"{clean_venue.upper()}\n".encode('ascii', 'replace'))
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)
    buf.extend(b"Asmara, Eritrea\n")
    buf.extend(sep_line)
    buf.extend(b"*** CUSTOMER RECEIPT ***\n")
    buf.extend(sep_line)

    buf.extend(CMD_ALIGN_LEFT)
    buf.extend(f"Date:    {now_str}\n".encode('ascii', 'replace'))
    buf.extend(f"Server:  @{clean_server}\n".encode('ascii', 'replace'))
    
    # Prominent Table #
    buf.extend(CMD_BOLD_ON)
    if font_scale >= 110:
        buf.extend(CMD_TEXT_DOUBLE_H)
    buf.extend(f"Table #: {clean_table.upper()}\n".encode('ascii', 'replace'))
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)

    if order_id:
        buf.extend(f"Order #: #{order_id}\n".encode('ascii', 'replace'))
    buf.extend(f"Payment: {payment_method.upper()}\n".encode('ascii', 'replace'))
    buf.extend(sep_line)

    buf.extend(CMD_BOLD_ON)
    buf.extend(format_row("ITEM", "TOTAL", width).encode('ascii', 'replace') + b"\n")
    buf.extend(CMD_BOLD_OFF)
    buf.extend(dot_sep_line)

    for item in items:
        qty = float(item.get('qty', 1))
        price = float(item.get('price', item.get('unit_price', 0)))
        line_total = qty * price
        name = format_item_english_display_name(item)
        buf.extend(format_row(f"{qty:g}x {name}", f"{line_total:.2f} Nfk", width).encode('ascii', 'replace') + b"\n")

    buf.extend(double_sep_line)

    buf.extend(CMD_BOLD_ON)
    if font_scale >= 110:
        buf.extend(CMD_TEXT_DOUBLE_H)
    buf.extend(format_row("TOTAL DUE:", f"{total:.2f} Nfk", width if font_scale < 110 else width - 6).encode('ascii', 'replace') + b"\n")
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)
    buf.extend(double_sep_line)

    if paid_amount is not None:
        buf.extend(format_row("Tendered:", f"{float(paid_amount):.2f} Nfk", width).encode('ascii', 'replace') + b"\n")
    if change_due is not None and float(change_due) >= 0:
        buf.extend(CMD_BOLD_ON)
        buf.extend(format_row("Change Due:", f"{float(change_due):.2f} Nfk", width).encode('ascii', 'replace') + b"\n")
        buf.extend(CMD_BOLD_OFF)

    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(sep_line)
    buf.extend(f"{clean_footer}\n".encode('ascii', 'replace'))
    buf.extend(b"*** THANK YOU & COME AGAIN ***\n")

    buf.extend(CMD_FEED_AND_CUT)
    return bytes(buf)

def build_kitchen_ticket_bytes(
    venue_name: str,
    station_name: str,
    server_name: str,
    items: list,
    table_name: str = "",
    order_id: int = None,
    round_number: int = None,
    print_prices: bool = True,
    font_scale: int = 100
) -> bytes:
    buf = bytearray()
    time_str = datetime.now().strftime("%H:%M:%S")
    clean_venue = strip_non_ascii(venue_name) or "ZEMEN POS"
    
    raw_station = (station_name or "").strip()
    if not raw_station or raw_station.lower() in ("general prep", "general prep station"):
        clean_station = clean_venue
    else:
        clean_station = strip_non_ascii(raw_station) or clean_venue

    clean_server = strip_non_ascii(server_name) or "Staff"
    raw_table = strip_non_ascii(table_name) or "Walk-in"
    clean_table = raw_table if "table" in raw_table.lower() or "walk" in raw_table.lower() else f"Table {raw_table}"

    width = get_line_width_for_scale(font_scale)
    sep_line = ("-" * width + "\n").encode('ascii')
    double_sep_line = ("=" * width + "\n").encode('ascii')

    buf.extend(CMD_INIT)
    buf.extend(get_font_commands_for_scale(font_scale))

    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(CMD_BOLD_ON)
    buf.extend(f"*** {clean_station.upper()} (KOT) ***\n".encode('ascii', 'replace'))
    buf.extend(CMD_BOLD_OFF)
    buf.extend(sep_line)

    if order_id:
        buf.extend(CMD_BOLD_ON)
        buf.extend(CMD_TEXT_DOUBLE_H)
        round_tag = f" (Round {round_number})" if round_number and int(round_number) > 1 else ""
        buf.extend(f"ORDER #{order_id}{round_tag}\n".encode('ascii', 'replace'))
        buf.extend(CMD_TEXT_NORMAL)
        buf.extend(CMD_BOLD_OFF)

    buf.extend(CMD_BOLD_ON)
    buf.extend(CMD_TEXT_DOUBLE_H)
    buf.extend(f"{clean_table.upper()}\n".encode('ascii', 'replace'))
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)

    buf.extend(f"Server: @{clean_server} | Time: {time_str}\n".encode('ascii', 'replace'))
    buf.extend(double_sep_line)

    buf.extend(CMD_ALIGN_LEFT)
    round_total = 0.0

    for item in items:
        qty = float(item.get('qty', 1))
        price = float(item.get('price', item.get('unit_price', 0)))
        line_total = qty * price
        round_total += line_total
        name = format_item_english_display_name(item)

        buf.extend(CMD_BOLD_ON)
        if font_scale >= 130:
            buf.extend(CMD_TEXT_DOUBLE_H)

        if print_prices and price > 0:
            buf.extend(format_row(f"[ {qty:g} ] {name}", f"{line_total:.2f} Nfk", width).encode('ascii', 'replace') + b"\n")
        else:
            buf.extend(f"[ {qty:g} ] {name}\n".encode('ascii', 'replace'))

        if font_scale >= 130:
            buf.extend(CMD_TEXT_NORMAL)
        buf.extend(CMD_BOLD_OFF)

    buf.extend(sep_line)

    if print_prices and round_total > 0:
        buf.extend(CMD_BOLD_ON)
        if font_scale >= 110:
            buf.extend(CMD_TEXT_DOUBLE_H)
        buf.extend(format_row("ROUND TOTAL:", f"{round_total:.2f} Nfk", width if font_scale < 110 else width - 6).encode('ascii', 'replace') + b"\n")
        buf.extend(CMD_TEXT_NORMAL)
        buf.extend(CMD_BOLD_OFF)
        buf.extend(sep_line)

    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(b"*** PREPARATION COPY ***\n")
    buf.extend(CMD_FEED_AND_CUT)

    return bytes(buf)

def build_thermal_z_report_bytes(
    venue_name: str,
    z_data: dict,
    printed_by: str = "Admin",
    font_scale: int = 100
) -> bytes:
    buf = bytearray()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
    clean_venue = strip_non_ascii(venue_name) or "ZEMEN POS"
    f = z_data.get('financials', {})

    shift_id = z_data.get('shift_id', 1)
    shift_name = strip_non_ascii(z_data.get('shift_name', 'General Shift'))
    opened_at = z_data.get('opened_at')
    opened_str = datetime.fromisoformat(str(opened_at).replace('Z', '+00:00')).strftime("%Y-%m-%d %H:%M") if opened_at else "--"
    
    emp = z_data.get('employee')
    scope_str = f"@{emp['username']} ({emp['role'].upper()})" if emp else "TOTAL VENUE AGGREGATE"

    width = get_line_width_for_scale(font_scale)
    sep_line = ("-" * width + "\n").encode('ascii')
    double_sep_line = ("=" * width + "\n").encode('ascii')
    dot_sep_line = ("- " * (width // 2) + "\n").encode('ascii')

    buf.extend(CMD_INIT)
    buf.extend(get_font_commands_for_scale(font_scale))

    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(CMD_BOLD_ON)
    if font_scale >= 120:
        buf.extend(CMD_TEXT_DOUBLE_H)
    buf.extend(f"{clean_venue.upper()}\n".encode('ascii', 'replace'))
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(b"Z-REPORT (SHIFT FINANCIAL AUDIT)\n")
    buf.extend(CMD_BOLD_OFF)
    buf.extend(double_sep_line)

    buf.extend(CMD_ALIGN_LEFT)
    buf.extend(f"Shift:   #{shift_id} ({shift_name})\n".encode('ascii', 'replace'))
    buf.extend(f"Opened:  {opened_str}\n".encode('ascii', 'replace'))
    buf.extend(f"Printed: {now_str} by @{strip_non_ascii(printed_by)}\n".encode('ascii', 'replace'))
    buf.extend(f"Scope:   {strip_non_ascii(scope_str)}\n".encode('ascii', 'replace'))
    buf.extend(sep_line)

    gross = float(f.get('gross_sales', 0))
    voids = float(f.get('voids', 0))
    net = float(f.get('net_sales', 0))
    drawer = float(f.get('expected_drawer', 0))
    expenses = float(f.get('expenses', 0))

    buf.extend(format_row("Gross Sales:", f"{gross:.2f} Nfk", width).encode('ascii', 'replace') + b"\n")
    if voids > 0:
        buf.extend(format_row("Voids / Deductions:", f"-{voids:.2f} Nfk", width).encode('ascii', 'replace') + b"\n")
    buf.extend(format_row("Net Sales:", f"{net:.2f} Nfk", width).encode('ascii', 'replace') + b"\n")
    if expenses > 0:
        buf.extend(format_row("Logged Expenses:", f"-{expenses:.2f} Nfk", width).encode('ascii', 'replace') + b"\n")
    buf.extend(sep_line)
    buf.extend(CMD_BOLD_ON)
    if font_scale >= 110:
        buf.extend(CMD_TEXT_DOUBLE_H)
    buf.extend(format_row("EXPECTED DRAWER CASH:", f"{drawer:.2f} Nfk", width if font_scale < 110 else width - 6).encode('ascii', 'replace') + b"\n")
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)
    buf.extend(double_sep_line)

    items_sold = sorted(
        z_data.get('items_sold', []),
        key=lambda x: strip_non_ascii(x.get('name', '')).lower()
    )

    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(b"-- ITEMS SOLD (ALPHABETICAL) --\n")
    buf.extend(CMD_ALIGN_LEFT)
    buf.extend(CMD_BOLD_ON)
    buf.extend(format_row("QTY  ITEM DESCRIPTION", "TOTAL", width).encode('ascii', 'replace') + b"\n")
    buf.extend(CMD_BOLD_OFF)
    buf.extend(dot_sep_line)

    for item in items_sold:
        qty = float(item.get('quantity', 0))
        tot = float(item.get('total_price', 0))
        name = strip_non_ascii(item.get('name', 'Item'))
        buf.extend(format_row(f"{qty:g}x {name}", f"{tot:.2f} Nfk", width).encode('ascii', 'replace') + b"\n")

    if not items_sold:
        buf.extend(b"No items sold during this period.\n")

    buf.extend(sep_line)

    voided_orders = z_data.get('voided_orders', [])
    if voided_orders:
        buf.extend(CMD_ALIGN_CENTER)
        buf.extend(b"-- VOIDED ORDERS INSPECTION --\n")
        buf.extend(CMD_ALIGN_LEFT)
        for v in voided_orders:
            v_id = v.get('id')
            v_amt = float(v.get('amount', 0))
            v_server = strip_non_ascii(v.get('server', 'Staff'))
            v_reason = strip_non_ascii(v.get('reason', 'Cancelled'))
            buf.extend(format_row(f"Order #{v_id} (@{v_server})", f"-{v_amt:.2f} Nfk", width).encode('ascii', 'replace') + b"\n")
            buf.extend(f"  Reason: {v_reason[:width - 10]}\n".encode('ascii', 'replace'))
        buf.extend(sep_line)

    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(b"*** END OF SHIFT Z-REPORT ***\n")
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
    items_sold: list = None,
    font_scale: int = 100
) -> bytes:
    buf = bytearray()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
    clean_venue = strip_non_ascii(venue_name) or "ZEMEN POS"
    clean_server = strip_non_ascii(server_name) or "Staff"
    clean_shift = strip_non_ascii(shift_name) or "Shift"

    width = get_line_width_for_scale(font_scale)
    sep_line = ("-" * width + "\n").encode('ascii')
    double_sep_line = ("=" * width + "\n").encode('ascii')

    buf.extend(CMD_INIT)
    buf.extend(get_font_commands_for_scale(font_scale))

    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(CMD_BOLD_ON)
    if font_scale >= 120:
        buf.extend(CMD_TEXT_DOUBLE_H)
    buf.extend(f"{clean_venue.upper()}\n".encode('ascii', 'replace'))
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(b"SERVER CASH-OUT REPORT\n")
    buf.extend(CMD_BOLD_OFF)
    buf.extend(sep_line)

    buf.extend(CMD_ALIGN_LEFT)
    buf.extend(f"Server:  @{clean_server} ({server_role.upper()})\n".encode('ascii', 'replace'))
    buf.extend(f"Shift:   #{shift_id} ({clean_shift})\n".encode('ascii', 'replace'))
    buf.extend(f"Printed: {now_str}\n".encode('ascii', 'replace'))
    buf.extend(sep_line)

    buf.extend(CMD_BOLD_ON)
    buf.extend(format_row("TOTAL ORDERS:", str(order_count), width).encode('ascii', 'replace') + b"\n")
    if font_scale >= 110:
        buf.extend(CMD_TEXT_DOUBLE_H)
    buf.extend(format_row("TOTAL REVENUE:", f"{total_sales:.2f} Nfk", width if font_scale < 110 else width - 6).encode('ascii', 'replace') + b"\n")
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)
    buf.extend(double_sep_line)

    if items_sold:
        buf.extend(CMD_ALIGN_CENTER)
        buf.extend(b"-- ITEMS SOLD --\n")
        buf.extend(CMD_ALIGN_LEFT)
        for it in items_sold:
            qty = it.get('quantity', it.get('qty', 1))
            name = format_item_english_display_name(it)
            price = float(it.get('total_price', it.get('subtotal', 0)))
            buf.extend(format_row(f"{qty:g}x {name}", f"{price:.2f} Nfk", width).encode('ascii', 'replace') + b"\n")
        buf.extend(sep_line)

    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(b"*** SERVER RECONCILIATION SLIP ***\n")
    buf.extend(CMD_FEED_AND_CUT)

    return bytes(buf)

def build_cashier_summary_bytes(
    venue_name: str,
    shift_id: int,
    shift_name: str,
    totals: dict,
    employees: list = None,
    font_scale: int = 100
) -> bytes:
    buf = bytearray()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
    clean_venue = strip_non_ascii(venue_name) or "ZEMEN POS"
    clean_shift = strip_non_ascii(shift_name) or "Shift"

    width = get_line_width_for_scale(font_scale)
    sep_line = ("-" * width + "\n").encode('ascii')
    double_sep_line = ("=" * width + "\n").encode('ascii')

    buf.extend(CMD_INIT)
    buf.extend(get_font_commands_for_scale(font_scale))

    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(CMD_BOLD_ON)
    if font_scale >= 120:
        buf.extend(CMD_TEXT_DOUBLE_H)
    buf.extend(f"{clean_venue.upper()}\n".encode('ascii', 'replace'))
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(b"CASHIER SHIFT DRAWER AUDIT\n")
    buf.extend(CMD_BOLD_OFF)
    buf.extend(sep_line)

    buf.extend(CMD_ALIGN_LEFT)
    buf.extend(f"Shift:   #{shift_id} ({clean_shift})\n".encode('ascii', 'replace'))
    buf.extend(f"Printed: {now_str}\n".encode('ascii', 'replace'))
    buf.extend(double_sep_line)

    total_cash = float(totals.get('total_cash', 0))
    total_card = float(totals.get('total_card', 0))
    total_trans = float(totals.get('total_transfer', 0))
    order_count = totals.get('orders_count', 0)

    buf.extend(CMD_BOLD_ON)
    if font_scale >= 110:
        buf.extend(CMD_TEXT_DOUBLE_H)
    buf.extend(format_row("TOTAL CASH:", f"{total_cash:.2f} Nfk", width if font_scale < 110 else width - 6).encode('ascii', 'replace') + b"\n")
    buf.extend(CMD_TEXT_NORMAL)
    buf.extend(CMD_BOLD_OFF)
    buf.extend(sep_line)
    buf.extend(format_row("Card Payments:", f"{total_card:.2f} Nfk", width).encode('ascii', 'replace') + b"\n")
    buf.extend(format_row("Mobile Transfer:", f"{total_trans:.2f} Nfk", width).encode('ascii', 'replace') + b"\n")
    buf.extend(format_row("Total Orders:", str(order_count), width).encode('ascii', 'replace') + b"\n")
    buf.extend(double_sep_line)

    if employees:
        buf.extend(CMD_ALIGN_CENTER)
        buf.extend(b"-- STAFF CASH BREAKDOWN --\n")
        buf.extend(CMD_ALIGN_LEFT)
        for emp in employees:
            uname = strip_non_ascii(emp.get('username', 'staff'))
            orders = emp.get('orders_count', 0)
            cash = float(emp.get('cash_total', 0))
            buf.extend(format_row(f"@{uname} ({orders} ord)", f"{cash:.2f} Nfk", width).encode('ascii', 'replace') + b"\n")
        buf.extend(sep_line)

    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(b"*** VERIFIED CASH DRAWER BALANCE ***\n")
    buf.extend(CMD_FEED_AND_CUT)

    return bytes(buf)

def build_test_slip_bytes(venue_name: str, target: str, font_scale: int = 100) -> bytes:
    buf = bytearray()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    clean_venue = strip_non_ascii(venue_name) or "ZEMEN POS"

    width = get_line_width_for_scale(font_scale)
    sep_line = ("-" * width + "\n").encode('ascii')

    buf.extend(CMD_INIT)
    buf.extend(get_font_commands_for_scale(font_scale))

    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(CMD_BOLD_ON)
    buf.extend(b"TEST PRINT OK\n")
    buf.extend(f"{clean_venue.upper()}\n".encode('ascii', 'replace'))
    buf.extend(CMD_BOLD_OFF)
    buf.extend(b"Nigachi NC-TP300 Thermal Printer\n")
    buf.extend(sep_line)
    buf.extend(CMD_ALIGN_LEFT)
    buf.extend(f"Timestamp:  {now_str}\n".encode('ascii', 'replace'))
    buf.extend(f"Target:     {target}\n".encode('ascii', 'replace'))
    buf.extend(f"Platform:   {sys.platform}\n".encode('ascii', 'replace'))
    buf.extend(f"Font Scale: {font_scale}%\n".encode('ascii', 'replace'))
    buf.extend(f"Line Width: {width} columns\n".encode('ascii', 'replace'))
    buf.extend(b"Auto-Cut:   Enabled (GS V 0)\n")
    buf.extend(sep_line)
    buf.extend(CMD_ALIGN_CENTER)
    buf.extend(b"*** HARDWARE LINK OK ***\n")

    buf.extend(CMD_FEED_AND_CUT)

    return bytes(buf)

def _is_network_target(target: str) -> bool:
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
    try:
        with socket.create_connection((host, port), timeout=timeout) as sock:
            sock.sendall(data)
        return True, f"Printed successfully via network socket ({host}:{port})"
    except Exception as e:
        logger.warning(f"Network printer connection to {host}:{port} failed: {e}")
        return False, f"Network print error ({host}:{port}): {e}"

def _find_cups_queue(target_or_uri: str) -> str | None:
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
    try:
        with open(device_path, "wb", buffering=0) as f:
            f.write(data)
        return True, f"Printed successfully to device {device_path}"
    except Exception as e:
        logger.warning(f"Linux direct device printing to {device_path} failed: {e}")
        return False, f"Linux device error ({device_path}): {e}"

def _get_windows_spooler_api():
    import ctypes
    from ctypes import wintypes

    winspool = ctypes.WinDLL("winspool.drv", use_last_error=True)

    class DOC_INFO_1W(ctypes.Structure):
        _fields_ = [
            ("pDocName", wintypes.LPWSTR),
            ("pOutputFile", wintypes.LPWSTR),
            ("pDatatype", wintypes.LPWSTR),
        ]

    winspool.OpenPrinterW.restype = wintypes.BOOL
    winspool.OpenPrinterW.argtypes = [wintypes.LPWSTR, ctypes.POINTER(wintypes.HANDLE), ctypes.c_void_p]

    winspool.StartDocPrinterW.restype = wintypes.DWORD
    winspool.StartDocPrinterW.argtypes = [wintypes.HANDLE, wintypes.DWORD, ctypes.POINTER(DOC_INFO_1W)]

    winspool.StartPagePrinter.restype = wintypes.BOOL
    winspool.StartPagePrinter.argtypes = [wintypes.HANDLE]

    winspool.WritePrinter.restype = wintypes.BOOL
    winspool.WritePrinter.argtypes = [wintypes.HANDLE, ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(wintypes.DWORD)]

    winspool.EndPagePrinter.restype = wintypes.BOOL
    winspool.EndPagePrinter.argtypes = [wintypes.HANDLE]

    winspool.EndDocPrinter.restype = wintypes.BOOL
    winspool.EndDocPrinter.argtypes = [wintypes.HANDLE]

    winspool.ClosePrinter.restype = wintypes.BOOL
    winspool.ClosePrinter.argtypes = [wintypes.HANDLE]

    return winspool, DOC_INFO_1W

def _get_windows_default_printer() -> str | None:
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
    installed = _get_windows_installed_printers()
    req = requested_name.strip()

    if not req or req.lower() in ("default", "default printer", "(default)"):
        default_p = _get_windows_default_printer()
        if default_p:
            return default_p
        if installed:
            return installed[0]
        return req

    for p in installed:
        if p.lower() == req.lower():
            return p

    def normalize(s: str) -> str:
        return re.sub(r'[\s\-_]', '', s).lower()

    norm_req = normalize(req)
    for p in installed:
        if normalize(p) == norm_req:
            return p

    for p in installed:
        if req.lower() in p.lower() or p.lower() in req.lower():
            return p

    return req

def _send_windows_spooler(printer_name: str, data: bytes) -> tuple[bool, str]:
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
    clean_port = port_name.upper().strip()
    device_path = f"\\\\.\\{clean_port}" if not clean_port.startswith("\\\\.\\") else clean_port
    try:
        with open(device_path, "wb", buffering=0) as f:
            f.write(data)
        return True, f"Printed successfully to Windows serial port ({clean_port})"
    except Exception as e:
        return False, f"Windows COM port error ({clean_port}): {e}"

def detect_system_printers() -> list[dict]:
    results = []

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

def send_raw_to_printer(target: str, data: bytes) -> tuple[bool, str]:
    clean_target = (target or "").strip()
    if not clean_target:
        return False, "Printer target is empty or not configured."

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

    if sys.platform == "win32":
        clean_upper = clean_target.upper()
        if re.match(r'^(?:\\\\\.\\)?COM\d+$', clean_upper):
            return _send_windows_serial(clean_upper, data)
        return _send_windows_spooler(clean_target, data)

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
    if not target:
        return
    thread = threading.Thread(target=send_raw_to_printer, args=(target, data), daemon=True)
    thread.start()
