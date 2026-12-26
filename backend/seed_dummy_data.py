"""
Zemen POS - Database Seeder with Eritrean Hospitality Context.
Populates staff, tables, kitchens, inventory items, BOM recipes,
menu products, shifts, expenses, and realistic sales transactions.

Usage:
    python seed_dummy_data.py
"""

import os
import sys
from decimal import Decimal
from datetime import time, timedelta

# Initialize Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.settings')
import django
django.setup()

from django.utils import timezone
from django.contrib.auth import get_user_model
from django.db import transaction

from api.models import (
    Setting, Kitchen, Category, Product, ProductVariant,
    InventoryItem, InventoryMapping, Table, TableOrder,
    ShiftSchedule, AccountingDay, Sale, SaleItem,
    Expense, Salary, SalaryAdjustment, StockTransaction
)
from api.services.drm_service import get_machine_fingerprint, compute_device_signature

User = get_user_model()


@transaction.atomic
def seed_database():
    print("=" * 60)
    print("  🇪🇷 SEEDING ZEMEN POS DATABASE WITH ERITREAN CONTEXT")
    print("=" * 60)

    # -------------------------------------------------------------------------
    # 1. VENUE SETTINGS & HARDWARE DRM ACTIVATION
    # -------------------------------------------------------------------------
    print("\n[1/10] Configuring Venue & Hardware Licensing...")
    setting, _ = Setting.objects.get_or_create(id=1)
    setting.venue_name = "Harnet Boulevard Lounge & Bistro"
    setting.footer_text = "ቀዳማይ ምርጫኹም ስለ ዝገበርኩሙና ነመስግን! የቐንየልና!"
    setting.printer_target = "POS-80"
    setting.auto_print_receipt = False
    setting.auto_settle_orders = False
    setting.print_price_on_kot = True
    setting.is_setup_completed = True

    # Activate license to allow unlimited products on this machine
    mid = get_machine_fingerprint()
    lic_key = "ZMN-2026-ERIT-FULL"
    setting.is_activated = True
    setting.license_key = lic_key
    setting.device_signature = compute_device_signature(mid, lic_key)
    setting.activated_at = timezone.now()
    setting.save()
    print(f"       Venue: {setting.venue_name} (Licensed to {mid})")

    # -------------------------------------------------------------------------
    # 2. STAFF ACCOUNTS & PINs
    # -------------------------------------------------------------------------
    print("\n[2/10] Seeding Staff Accounts & Roles...")
    staff_data = [
        {"username": "admin_yonas", "first": "Yonas", "last": "Tesfay", "role": "admin", "pin": "1111", "salary": 7500},
        {"username": "mgr_senait", "first": "Senait", "last": "Berhane", "role": "manager", "pin": "2222", "salary": 6500},
        {"username": "cashier_rahel", "first": "Rahel", "last": "Ghebremeskel", "role": "cashier", "pin": "3333", "salary": 4800},
        {"username": "cashier_meron", "first": "Meron", "last": "Habtemariam", "role": "cashier", "pin": "4444", "salary": 4800},
        {"username": "waiter_amanuel", "first": "Amanuel", "last": "Weldeab", "role": "waitstaff", "pin": "1234", "salary": 3800},
        {"username": "waiter_saron", "first": "Saron", "last": "Kiflemariam", "role": "waitstaff", "pin": "1234", "salary": 3800},
        {"username": "waiter_filmon", "first": "Filmon", "last": "Tekle", "role": "waitstaff", "pin": "1234", "salary": 3800},
        {"username": "waiter_helen", "first": "Helen", "last": "Yohannes", "role": "waitstaff", "pin": "1234", "salary": 3800},
    ]

    users = {}
    for s in staff_data:
        user, created = User.objects.get_or_create(username=s["username"])
        user.first_name = s["first"]
        user.last_name = s["last"]
        user.role = s["role"]
        user.pin = s["pin"]
        user.is_active_user = True
        user.is_active = True
        user.set_unusable_password()
        user.save()
        users[s["username"]] = user

        # Setup Salaries
        sal, _ = Salary.objects.get_or_create(user=user)
        sal.base_salary = Decimal(str(s["salary"]))
        sal.pay_day = 30
        sal.join_date = (timezone.now() - timedelta(days=90)).date()
        sal.current_debt = Decimal("100.00") if "waiter" in s["username"] else Decimal("0.00")
        sal.current_bonus = Decimal("150.00") if "waiter" in s["username"] else Decimal("0.00")
        sal.save()

    # Master Superadmin
    master, _ = User.objects.get_or_create(username="owner_habte")
    master.first_name = "Habte"
    master.last_name = "Ghebreab"
    master.role = "superadmin"
    master.is_superuser = True
    master.is_staff = True
    master.pin = "9999"
    master.is_active_user = True
    master.is_active = True
    master.set_password("Asmara@2026")
    master.save()
    users["owner_habte"] = master
    print(f"       Created {len(users)} staff profiles with PINs.")

    # -------------------------------------------------------------------------
    # 3. KITCHENS & PREP STATIONS
    # -------------------------------------------------------------------------
    print("\n[3/10] Configuring Kitchen & Station Ticket Routing...")
    stations_data = [
        {"name": "Main Kitchen (ክሽነ)", "printer": "Kitchen"},
        {"name": "Main Bar (ባር)", "printer": "Bar"},
        {"name": "Buna & Shahi Station (ቡን ጀበና)", "printer": "Coffee"},
        {"name": "Piazza Grill & Pizza (መጥበሲ ስጋ)", "printer": "Grill"},
    ]
    kitchens = {}
    for st in stations_data:
        k, _ = Kitchen.objects.get_or_create(name=st["name"], defaults={"printer_target": st["printer"], "active": True})
        kitchens[st["name"]] = k
    print(f"       Configured {len(kitchens)} prep stations.")

    # -------------------------------------------------------------------------
    # 4. DINING FLOOR TABLES
    # -------------------------------------------------------------------------
    print("\n[4/10] Building Floor Layout...")
    table_names = [
        "1", "2", "3", "4", "5", "6", "7", "8", "9", "10",
        "VIP 1", "VIP 2", "Terrace 1", "Terrace 2"
    ]
    tables = {}
    for t_name in table_names:
        tbl, _ = Table.objects.get_or_create(name=t_name, defaults={"status": "free", "running_total": Decimal("0.00")})
        tbl.status = "free"
        tbl.running_total = Decimal("0.00")
        tbl.opener_user = None
        tbl.active_order_id = None
        tbl.save()
        tables[t_name] = tbl
    print(f"       Registered {len(tables)} tables (Standard, VIP, Terrace).")

    # -------------------------------------------------------------------------
    # 5. STOREROOM RAW INVENTORY & AVCO INGREDIENTS
    # -------------------------------------------------------------------------
    print("\n[5/10] Registering Storeroom Raw Ingredients...")
    inv_data = [
        {"name": "Teff Flour (ሓርጭ ጣፍ)", "name_ti": "ሓርጭ ጣፍ ሰርጋየ", "cat": "Grains", "unit": "kg", "stock": "120.00", "cost": "75.00", "alert": "25.00"},
        {"name": "Beef Meat (ስጋ ከብቲ)", "name_ti": "ስጋ ከብቲ ፍሩሽ", "cat": "Meat", "unit": "kg", "stock": "45.00", "cost": "320.00", "alert": "10.00"},
        {"name": "Chicken Meat (ስጋ ደርሆ)", "name_ti": "ስጋ ደርሆ", "cat": "Meat", "unit": "kg", "stock": "25.00", "cost": "260.00", "alert": "8.00"},
        {"name": "Shiro Powder (ሓርጭ ሽሮ)", "name_ti": "ሕውስዋስ ሓርጭ ሽሮ", "cat": "Grains", "unit": "kg", "stock": "30.00", "cost": "110.00", "alert": "5.00"},
        {"name": "Berbere & Spices (በርበረ)", "name_ti": "በርበረን ቀመማትን", "cat": "Spices", "unit": "kg", "stock": "18.00", "cost": "220.00", "alert": "4.00"},
        {"name": "Cooking Oil (ዘይቲ)", "name_ti": "ዘይቲ መግቢ", "cat": "Liquids", "unit": "liter", "stock": "60.00", "cost": "85.00", "alert": "15.00"},
        {"name": "Fava Beans (ፉል)", "name_ti": "ፉል ባልዶንጓ", "cat": "Grains", "unit": "kg", "stock": "40.00", "cost": "55.00", "alert": "10.00"},
        {"name": "Asmara Draft Keg 50L", "name_ti": "በርሚል ቢራ ኣስመራ 50 ሊ", "cat": "Draft", "unit": "liter", "stock": "150.00", "cost": "38.00", "alert": "20.00"},
        {"name": "Asmara Lager Beer Bottles (Crate)", "name_ti": "ሳንዱቕ ቢራ ኣስመራ", "cat": "Beers", "unit": "bottle", "stock": "240.00", "cost": "22.00", "alert": "48.00"},
        {"name": "Asmara Zibib 750ml Bottle", "name_ti": "ጥርሙዝ ዓረቒ ዝቢብ", "cat": "Spirits", "unit": "bottle", "stock": "35.00", "cost": "280.00", "alert": "5.00"},
        {"name": "Asmara Gin 750ml Bottle", "name_ti": "ጥርሙዝ ጂን ኣስመራ", "cat": "Spirits", "unit": "bottle", "stock": "28.00", "cost": "320.00", "alert": "5.00"},
        {"name": "Coffee Beans (ቡን ጥረ)", "name_ti": "ጥረ ቡን", "cat": "Beverages", "unit": "kg", "stock": "22.00", "cost": "280.00", "alert": "5.00"},
        {"name": "Fresh Dairy Milk (ጸባ ላም)", "name_ti": "ጸባ ላም", "cat": "Dairy", "unit": "liter", "stock": "30.00", "cost": "35.00", "alert": "10.00"},
        {"name": "Burger Buns & Rolls (ባኒ)", "name_ti": "ባኒ መግቢ", "cat": "Bakery", "unit": "pcs", "stock": "150.00", "cost": "6.00", "alert": "30.00"},
    ]
    inventory = {}
    for inv in inv_data:
        item, _ = InventoryItem.objects.get_or_create(
            item_name=inv["name"],
            defaults={
                "item_name_ti": inv["name_ti"],
                "category": inv["cat"],
                "unit": inv["unit"],
                "stock_quantity": Decimal(inv["stock"]),
                "unit_cost": Decimal(inv["cost"]),
                "alert_threshold": Decimal(inv["alert"]),
            }
        )
        inventory[inv["name"]] = item
    print(f"       Logged {len(inventory)} raw inventory items.")

    # -------------------------------------------------------------------------
    # 6. MENU CATEGORIES & PRODUCTS (BILINGUAL)
    # -------------------------------------------------------------------------
    print("\n[6/10] Loading Bilingual Eritrean Menu Catalog...")
    categories_data = [
        {"name": "Traditional Dishes", "name_ti": "ባህላዊ መግብታት", "sort": 1},
        {"name": "Breakfast & Fast Food", "name_ti": "ቁርሲን ቅልጡፍ መግብን", "sort": 2},
        {"name": "Beers & Ciders", "name_ti": "ቢራታትን ሳይደርን", "sort": 3},
        {"name": "Spirits & Liquors", "name_ti": "መስተታትን ዓረቒን", "sort": 4},
        {"name": "Coffee & Hot Drinks", "name_ti": "ውዑይ መስተን ቡንን", "sort": 5},
        {"name": "Soft Drinks & Juices", "name_ti": "ለስላሳን ጁስን", "sort": 6},
    ]
    categories = {}
    for cd in categories_data:
        cat, _ = Category.objects.get_or_create(name=cd["name"], defaults={"name_ti": cd["name_ti"], "sort_order": cd["sort"], "active": True})
        categories[cd["name"]] = cat

    # Products Definition: (Name EN, Name TI, Cat, Kitchen, Price, Cost, Stock, Variants List, BOM mappings)
    products_data = [
        # Traditional
        {
            "name": "Zigni Beef with Injera",
            "name_ti": "ዝግኒ ስጋ ብእንጀራ",
            "cat": "Traditional Dishes",
            "kitchen": "Main Kitchen (ክሽነ)",
            "price": "180.00", "cost": "75.00", "stock": "40.00",
            "variants": [],
            "bom": [("Beef Meat (ስጋ ከብቲ)", Decimal("0.2000")), ("Teff Flour (ሓርጭ ጣፍ)", Decimal("0.1500")), ("Berbere & Spices (በርበረ)", Decimal("0.0400"))]
        },
        {
            "name": "Tibsi Kulwa (Sautéed Beef)",
            "name_ti": "ጥብሲ ቁልዋ ስጋ",
            "cat": "Traditional Dishes",
            "kitchen": "Piazza Grill & Pizza (መጥበሲ ስጋ)",
            "price": "200.00", "cost": "85.00", "stock": "50.00",
            "variants": [
                {"name": "Standard Mild", "name_ti": "ኣልጫ", "price": "200.00", "ratio": "1.00"},
                {"name": "Spicy with Awaze", "name_ti": "ብኣዋዘ ዝተጠብሰ", "price": "210.00", "ratio": "1.00"},
            ],
            "bom": [("Beef Meat (ስጋ ከብቲ)", Decimal("0.2200")), ("Cooking Oil (ዘይቲ)", Decimal("0.0500"))]
        },
        {
            "name": "Shiro Tegamino with Injera",
            "name_ti": "ሽሮ ተጋሚኖ ብእንጀራ",
            "cat": "Traditional Dishes",
            "kitchen": "Main Kitchen (ክሽነ)",
            "price": "90.00", "cost": "30.00", "stock": "60.00",
            "variants": [],
            "bom": [("Shiro Powder (ሓርጭ ሽሮ)", Decimal("0.1000")), ("Teff Flour (ሓርጭ ጣፍ)", Decimal("0.1200"))]
        },
        {
            "name": "Alicha Derho (Chicken Stew)",
            "name_ti": "ኣልጫ ደርሆ ብእንጀራ",
            "cat": "Traditional Dishes",
            "kitchen": "Main Kitchen (ክሽነ)",
            "price": "220.00", "cost": "95.00", "stock": "25.00",
            "variants": [],
            "bom": [("Chicken Meat (ስጋ ደርሆ)", Decimal("0.3000")), ("Teff Flour (ሓርጭ ጣፍ)", Decimal("0.1500"))]
        },
        # Fast Food
        {
            "name": "Ful Meselah with Bread",
            "name_ti": "ፉል መሰላሕ ብባኒ",
            "cat": "Breakfast & Fast Food",
            "kitchen": "Main Kitchen (ክሽነ)",
            "price": "75.00", "cost": "24.00", "stock": "50.00",
            "variants": [],
            "bom": [("Fava Beans (ፉል)", Decimal("0.1800")), ("Burger Buns & Rolls (ባኒ)", Decimal("2.0000"))]
        },
        {
            "name": "Classic Beef Burger",
            "name_ti": "በርገር ስጋ ከብቲ",
            "cat": "Breakfast & Fast Food",
            "kitchen": "Piazza Grill & Pizza (መጥበሲ ስጋ)",
            "price": "140.00", "cost": "55.00", "stock": "45.00",
            "variants": [
                {"name": "Single Patty", "name_ti": "ነጸላ", "price": "140.00", "ratio": "1.00"},
                {"name": "Double Patty & Cheese", "name_ti": "ድርብ ምስ ፎርማጆ", "price": "190.00", "ratio": "2.00"},
            ],
            "bom": [("Beef Meat (ስጋ ከብቲ)", Decimal("0.1500")), ("Burger Buns & Rolls (ባኒ)", Decimal("1.0000"))]
        },
        # Beers
        {
            "name": "Asmara Draft Beer",
            "name_ti": "ናይ በርሚል ቢራ ኣስመራ",
            "cat": "Beers & Ciders",
            "kitchen": "Main Bar (ባር)",
            "price": "40.00", "cost": "18.00", "stock": "150.00",
            "variants": [
                {"name": "0.3L Glass", "name_ti": "0.3 ሊትሮ", "price": "25.00", "ratio": "0.30"},
                {"name": "0.5L Mug", "name_ti": "0.5 ሊትሮ", "price": "40.00", "ratio": "0.50"},
            ],
            "bom": [("Asmara Draft Keg 50L", Decimal("1.0000"))]
        },
        {
            "name": "Asmara Lager Beer (Bottle)",
            "name_ti": "ናይ ጥርሙዝ ቢራ ኣስመራ",
            "cat": "Beers & Ciders",
            "kitchen": "Main Bar (ባር)",
            "price": "35.00", "cost": "22.00", "stock": "180.00",
            "variants": [],
            "bom": [("Asmara Lager Beer Bottles (Crate)", Decimal("1.0000"))]
        },
        # Spirits
        {
            "name": "Asmara Zibib (Areki)",
            "name_ti": "ዓረቒ ዝቢብ ኣስመራ",
            "cat": "Spirits & Liquors",
            "kitchen": "Main Bar (ባር)",
            "price": "30.00", "cost": "12.00", "stock": "25.00",
            "variants": [
                {"name": "Single Shot", "name_ti": "ነጸላ ሾት", "price": "25.00", "ratio": "0.0385"},
                {"name": "Double Shot", "name_ti": "ድርብ ሾት", "price": "50.00", "ratio": "0.0770"},
                {"name": "Full Bottle 750ml", "name_ti": "ምሉእ ጥርሙዝ", "price": "450.00", "ratio": "1.0000"},
            ],
            "bom": [("Asmara Zibib 750ml Bottle", Decimal("1.0000"))]
        },
        {
            "name": "Asmara Gin",
            "name_ti": "ጂን ኣስመራ",
            "cat": "Spirits & Liquors",
            "kitchen": "Main Bar (ባር)",
            "price": "30.00", "cost": "15.00", "stock": "20.00",
            "variants": [
                {"name": "Single Shot", "name_ti": "ነጸላ ሾት", "price": "30.00", "ratio": "0.0385"},
                {"name": "Double Shot", "name_ti": "ድርብ ሾት", "price": "60.00", "ratio": "0.0770"},
                {"name": "Full Bottle 750ml", "name_ti": "ምሉእ ጥርሙዝ", "price": "550.00", "ratio": "1.0000"},
            ],
            "bom": [("Asmara Gin 750ml Bottle", Decimal("1.0000"))]
        },
        # Hot Drinks
        {
            "name": "Traditional Buna (Jebena Clay Pot)",
            "name_ti": "ናይ ጀበና ቡን ብዕጣን",
            "cat": "Coffee & Hot Drinks",
            "kitchen": "Buna & Shahi Station (ቡን ጀበና)",
            "price": "15.00", "cost": "4.50", "stock": "100.00",
            "variants": [],
            "bom": [("Coffee Beans (ቡን ጥረ)", Decimal("0.0200"))]
        },
        {
            "name": "Special Asmara Macchiato",
            "name_ti": "ማክያቶ ፍሉይ",
            "cat": "Coffee & Hot Drinks",
            "kitchen": "Buna & Shahi Station (ቡን ጀበና)",
            "price": "25.00", "cost": "7.00", "stock": "100.00",
            "variants": [],
            "bom": [("Coffee Beans (ቡን ጥረ)", Decimal("0.0150")), ("Fresh Dairy Milk (ጸባ ላም)", Decimal("0.1000"))]
        },
        {
            "name": "Tea with Spices (Shahi bi-Qerfa)",
            "name_ti": "ሻሂ ብቐረፋን ቅርንፉድን",
            "cat": "Coffee & Hot Drinks",
            "kitchen": "Buna & Shahi Station (ቡን ጀበና)",
            "price": "15.00", "cost": "3.00", "stock": "100.00",
            "variants": [],
            "bom": []
        },
        # Soft Drinks
        {
            "name": "Mai Krestal Water 1L",
            "name_ti": "ማይ ክረስትል 1 ሊትሮ",
            "cat": "Soft Drinks & Juices",
            "kitchen": "Main Bar (ባር)",
            "price": "20.00", "cost": "10.00", "stock": "120.00",
            "variants": [],
            "bom": []
        },
        {
            "name": "Coca Cola 330ml Glass",
            "name_ti": "ኮካ ኮላ 330 ሚሊ",
            "cat": "Soft Drinks & Juices",
            "kitchen": "Main Bar (ባር)",
            "price": "25.00", "cost": "14.00", "stock": "90.00",
            "variants": [],
            "bom": []
        },
    ]

    products = {}
    for pd in products_data:
        p, _ = Product.objects.get_or_create(
            name=pd["name"],
            defaults={
                "name_ti": pd["name_ti"],
                "category": categories[pd["cat"]],
                "kitchen": kitchens[pd["kitchen"]],
                "price": Decimal(pd["price"]),
                "cost_price": Decimal(pd["cost"]),
                "stock_quantity": Decimal(pd["stock"]),
                "order_count": 0,
                "active": True
            }
        )
        products[pd["name"]] = p

        # Variants
        for vd in pd["variants"]:
            v, _ = ProductVariant.objects.get_or_create(
                product=p,
                variant_name=vd["name"],
                defaults={
                    "variant_name_ti": vd["name_ti"],
                    "variant_price": Decimal(vd["price"]),
                    "shots_per_variant": Decimal(vd["ratio"]),
                }
            )

        # BOM Recipe mappings
        for bom_item_name, rate in pd["bom"]:
            if bom_item_name in inventory:
                InventoryMapping.objects.get_or_create(
                    product=p,
                    inventory_item=inventory[bom_item_name],
                    defaults={"consumption_rate": rate}
                )

    print(f"       Registered {len(products)} menu products with portions & recipes.")

    # -------------------------------------------------------------------------
    # 7. SHIFT SCHEDULES & SHIFTS
    # -------------------------------------------------------------------------
    print("\n[7/10] Setting Up 24-Hour Shift Schedules...")
    schedules_data = [
        {"name": "Morning & Lunch Shift", "start": time(7, 0), "end": time(15, 30), "offset": 0},
        {"name": "Evening & Dinner Shift", "start": time(15, 30), "end": time(23, 30), "offset": 0},
        {"name": "Overnight Bar Lounge", "start": time(21, 0), "end": time(4, 0), "offset": 1},
    ]
    for sc in schedules_data:
        ShiftSchedule.objects.get_or_create(
            name=sc["name"],
            defaults={
                "start_time": sc["start"],
                "end_time": sc["end"],
                "end_day_offset": sc["offset"],
                "is_active": True,
            }
        )

    # Historical Shift (Closed Yesterday)
    yesterday = timezone.now() - timedelta(days=1)
    closed_shift, _ = AccountingDay.objects.get_or_create(
        name="Evening Shift (Yesterday)",
        defaults={
            "shift_type": "automatic",
            "datetime_opened": yesterday.replace(hour=16, minute=0),
            "datetime_closed": yesterday.replace(hour=23, minute=45),
            "active_status": False,
            "z_report_printed": True
        }
    )

    # Active Shift (Today)
    today = timezone.now()
    active_shift, _ = AccountingDay.objects.get_or_create(
        name=f"Main Shift ({today.strftime('%d/%m')})",
        active_status=True,
        defaults={
            "shift_type": "automatic",
            "datetime_opened": today.replace(hour=8, minute=0),
            "active_status": True,
        }
    )
    print(f"       Active Shift: #{active_shift.id} - {active_shift.name}")

    # -------------------------------------------------------------------------
    # 8. OPERATING EXPENSES (ERITREAN PETTY CASH LOGS)
    # -------------------------------------------------------------------------
    print("\n[8/10] Logging Operating Petty Cash Expenses...")
    expenses_data = [
        {"desc": "Fresh Cow Milk delivery (ጸባ) from Dubarwa farm", "cat": "Supplies", "amt": "350.00", "user": "admin_yonas"},
        {"desc": "Market spices and fresh onions from Medebar Market", "cat": "Supplies", "amt": "480.00", "user": "mgr_senait"},
        {"desc": "Kesen (Charcoal) for Buna Jebena ceramic stove", "cat": "Utilities", "amt": "160.00", "user": "cashier_rahel"},
        {"desc": "City Water tanker refilling", "cat": "Utilities", "amt": "400.00", "user": "mgr_senait"},
    ]
    for exp in expenses_data:
        Expense.objects.get_or_create(
            accounting_day=active_shift,
            description=exp["desc"],
            defaults={
                "created_by": users[exp["user"]],
                "category": exp["cat"],
                "amount": Decimal(exp["amt"]),
                "payment_method": "Cash",
                "voided": False
            }
        )
    print(f"       Logged {len(expenses_data)} shift expenses.")

    # -------------------------------------------------------------------------
    # 9. REALISTIC ORDERS & SALES TRANSACTIONS
    # -------------------------------------------------------------------------
    print("\n[9/10] Simulating Orders, Tables, and Checkouts...")

    # Helper function to place order
    def create_sale(user, shift, table, items_list, pay_method="cash", is_paid=True, is_void=False, void_reason=None):
        total = Decimal("0.00")
        sale = Sale.objects.create(
            user=user,
            accounting_day=shift,
            table=table,
            total=Decimal("0.00"),
            total_cost=Decimal("0.00"),
            payment_method=pay_method,
            paid_amount=Decimal("0.00"),
            is_paid=is_paid,
            is_void=is_void,
            void_reason=void_reason,
            voided_by=users["mgr_senait"] if is_void else None,
            voided_at=timezone.now() if is_void else None,
        )

        sale_items = []
        for p_name, v_name, qty_val in items_list:
            prod = products[p_name]
            variant = None
            if v_name:
                variant = prod.variants.filter(variant_name=v_name).first()

            unit_p = Decimal(str(variant.variant_price if variant else prod.price))
            qty = Decimal(str(qty_val))
            sub = unit_p * qty
            total += sub

            clean_name = f"{prod.name} ({variant.variant_name})" if variant else prod.name
            sale_items.append(SaleItem(
                sale=sale,
                product=prod,
                variant=variant,
                kitchen=prod.kitchen,
                product_name=clean_name,
                unit_price=unit_p,
                qty=qty,
                subtotal=sub,
                stock_deducted=qty
            ))
            prod.order_count += int(qty)
            prod.save(update_fields=["order_count"])

        SaleItem.objects.bulk_create(sale_items)
        sale.total = total
        sale.paid_amount = total if is_paid else Decimal("0.00")
        sale.save()
        return sale

    # A. Completed Past Sales (Cashier Drawer Revenue)
    create_sale(
        user=users["waiter_amanuel"],
        shift=active_shift,
        table=None,
        items_list=[("Zigni Beef with Injera", None, 2), ("Asmara Lager Beer (Bottle)", None, 2)],
        pay_method="cash", is_paid=True
    )
    create_sale(
        user=users["waiter_saron"],
        shift=active_shift,
        table=None,
        items_list=[("Tibsi Kulwa (Sautéed Beef)", "Standard Mild", 2), ("Asmara Draft Beer", "0.5L Mug", 3)],
        pay_method="cash", is_paid=True
    )
    create_sale(
        user=users["waiter_filmon"],
        shift=active_shift,
        table=None,
        items_list=[("Special Asmara Macchiato", None, 4), ("Ful Meselah with Bread", None, 2)],
        pay_method="card", is_paid=True
    )
    create_sale(
        user=users["waiter_helen"],
        shift=active_shift,
        table=None,
        items_list=[("Asmara Zibib (Areki)", "Double Shot", 4), ("Mai Krestal Water 1L", None, 2)],
        pay_method="transfer", is_paid=True
    )
    create_sale(
        user=users["waiter_amanuel"],
        shift=active_shift,
        table=None,
        items_list=[("Traditional Buna (Jebena Clay Pot)", None, 3), ("Tea with Spices (Shahi bi-Qerfa)", None, 2)],
        pay_method="cash", is_paid=True
    )

    # B. Voided Order for Auditor Inspection
    create_sale(
        user=users["waiter_saron"],
        shift=active_shift,
        table=None,
        items_list=[("Alicha Derho (Chicken Stew)", None, 1), ("Coca Cola 330ml Glass", None, 1)],
        pay_method="cash", is_paid=True, is_void=True,
        void_reason="Customer had to leave unexpectedly before kitchen served"
    )

    # C. Seated Tables with Active Running Tabs
    # Table 2: Occupied by Waiter Amanuel
    t2 = tables["2"]
    sale_t2 = create_sale(
        user=users["waiter_amanuel"],
        shift=active_shift,
        table=t2,
        items_list=[("Tibsi Kulwa (Sautéed Beef)", "Spicy with Awaze", 2), ("Asmara Draft Beer", "0.5L Mug", 4)],
        pay_method="cash", is_paid=False
    )
    t2_order = TableOrder.objects.create(table=t2, user=users["waiter_amanuel"], sale=sale_t2, is_open=True, total=sale_t2.total)
    t2.status = "occupied"
    t2.running_total = sale_t2.total
    t2.opener_user = users["waiter_amanuel"]
    t2.active_order_id = t2_order.id
    t2.save()

    # Table 5: Occupied by Waiter Saron
    t5 = tables["5"]
    sale_t5 = create_sale(
        user=users["waiter_saron"],
        shift=active_shift,
        table=t5,
        items_list=[("Classic Beef Burger", "Double Patty & Cheese", 2), ("Coca Cola 330ml Glass", None, 2)],
        pay_method="cash", is_paid=False
    )
    t5_order = TableOrder.objects.create(table=t5, user=users["waiter_saron"], sale=sale_t5, is_open=True, total=sale_t5.total)
    t5.status = "occupied"
    t5.running_total = sale_t5.total
    t5.opener_user = users["waiter_saron"]
    t5.active_order_id = t5_order.id
    t5.save()

    # D. Active Walk-in Queue Ticket (Waiting at counter)
    create_sale(
        user=users["waiter_filmon"],
        shift=active_shift,
        table=None,
        items_list=[("Shiro Tegamino with Injera", None, 1), ("Mai Krestal Water 1L", None, 1)],
        pay_method="cash", is_paid=False
    )

    print("       Created completed sales, occupied tables, walk-in queue, and voided tickets.")

    # -------------------------------------------------------------------------
    # 10. SUMMARY
    # -------------------------------------------------------------------------
    print("\n" + "=" * 60)
    print("  ✅ SEEDING COMPLETE! YOUR POS IS READY TO USE.")
    print("=" * 60)
    print("\nStaff PIN Credentials (for Login Screen):")
    print("  • Yonas Tesfay        (Admin)     PIN: 1111")
    print("  • Senait Berhane      (Manager)   PIN: 2222")
    print("  • Rahel Ghebremeskel  (Cashier)   PIN: 3333")
    print("  • Meron Habtemariam   (Cashier)   PIN: 4444")
    print("  • Amanuel Weldeab     (Waitstaff) PIN: 1234")
    print("  • Saron Kiflemariam   (Waitstaff) PIN: 1234")
    print("  • Filmon Tekle        (Waitstaff) PIN: 1234")
    print("  • Helen Yohannes      (Waitstaff) PIN: 1234")
    print("\nMaster Super-Admin (Console Modal):")
    print("  • Username: owner_habte | Password: Asmara@2026 | PIN: 9999")
    print("\nActive Floor Status:")
    print("  • Table 2: Occupied by @waiter_amanuel (Running Tab: 580.00 Nfk)")
    print("  • Table 5: Occupied by @waiter_saron   (Running Tab: 430.00 Nfk)")
    print("  • Walk-in Queue: 1 pending ticket (110.00 Nfk)")
    print("=" * 60)


if __name__ == "__main__":
    seed_database()
