import os
import sys
from io import BytesIO
from PIL import Image, ImageOps
from django.db import models
from django.contrib.auth.models import AbstractUser
from django.core.files.uploadedfile import InMemoryUploadedFile
from django.utils import timezone

class User(AbstractUser):
    ROLE_CHOICES = (
        ('superadmin', 'Super Admin'),
        ('admin', 'Admin'),
        ('manager', 'Manager'),
        ('waitstaff', 'Waitstaff'),
        ('cashier', 'Cashier'),
    )
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='cashier')
    pin = models.CharField(max_length=4, blank=True, null=True, default='1234')
    is_active_user = models.BooleanField(default=True)

    def __str__(self):
        return f"{self.username} ({self.role})"

class Setting(models.Model):
    venue_name = models.CharField(max_length=255, default='Zemen Lounge')
    logo = models.ImageField(upload_to='settings/', blank=True, null=True)
    login_background = models.ImageField(upload_to='settings/', blank=True, null=True)
    footer_text = models.TextField(default="Thank you for dining with us!")
    is_setup_completed = models.BooleanField(default=False)
    
    # DRM & Licensing Fields (Hardware-Bound Anti-Cloning)
    is_activated = models.BooleanField(default=False)
    license_key = models.CharField(max_length=64, blank=True, null=True)
    device_signature = models.CharField(max_length=128, blank=True, null=True)
    activation_nonce = models.CharField(max_length=32, blank=True, null=True)
    activated_at = models.DateTimeField(blank=True, null=True)

    # Thermal Receipt Printer Configuration (e.g. Nigachi NC-TP300)
    printer_target = models.CharField(max_length=255, blank=True, null=True, default='')
    auto_print_receipt = models.BooleanField(default=False)

    # Operational Workflow Toggles
    auto_settle_orders = models.BooleanField(default=False)
    print_price_on_kot = models.BooleanField(default=True)

    # UI Customization & Proportional Font Size Scaling (100% is standard)
    font_scale = models.PositiveSmallIntegerField(default=100)

    def __str__(self):
        return self.venue_name

class ShiftSchedule(models.Model):
    name = models.CharField(max_length=100)
    start_time = models.TimeField()
    end_time = models.TimeField()
    end_day_offset = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)

    def __str__(self):
        offset_tag = f" (+{self.end_day_offset} Day)" if self.end_day_offset > 0 else ""
        return f"{self.name} ({self.start_time.strftime('%H:%M')} - {self.end_time.strftime('%H:%M')}{offset_tag})"

class AccountingDay(models.Model):
    SHIFT_TYPE_CHOICES = (
        ('manual', 'Manual'),
        ('automatic', 'Automatic'),
        ('default', 'Default'),
    )
    name = models.CharField(max_length=100, default='General Shift')
    shift_type = models.CharField(max_length=20, choices=SHIFT_TYPE_CHOICES, default='manual')
    schedule = models.ForeignKey(ShiftSchedule, on_delete=models.SET_NULL, null=True, blank=True, related_name='accounting_days')
    datetime_opened = models.DateTimeField(default=timezone.now)
    datetime_closed = models.DateTimeField(blank=True, null=True)
    active_status = models.BooleanField(default=True)
    z_report_printed = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.name} #{self.id} ({self.shift_type}) - {'Active' if self.active_status else 'Closed'}"

class Kitchen(models.Model):
    name = models.CharField(max_length=100)
    printer_target = models.CharField(max_length=255, blank=True, null=True, default='')
    active = models.BooleanField(default=True)

    def __str__(self):
        return self.name

class Category(models.Model):
    name = models.CharField(max_length=255)
    name_ti = models.CharField(max_length=255, blank=True, null=True)
    sort_order = models.IntegerField(default=0)
    active = models.BooleanField(default=True)

    def __str__(self):
        return self.name

class Product(models.Model):
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, related_name='products')
    kitchen = models.ForeignKey(Kitchen, on_delete=models.SET_NULL, null=True, blank=True, related_name='products')
    name = models.CharField(max_length=255)
    name_ti = models.CharField(max_length=255, blank=True, null=True)
    price = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    cost_price = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    stock_quantity = models.DecimalField(max_digits=12, decimal_places=4, default=0.0000)
    shots_per_unit = models.DecimalField(max_digits=10, decimal_places=2, default=1.00)
    low_stock_threshold = models.DecimalField(max_digits=10, decimal_places=2, default=5.00)
    order_count = models.PositiveIntegerField(default=0, db_index=True)
    active = models.BooleanField(default=True)
    image = models.ImageField(upload_to='products/', blank=True, null=True)

    def save(self, *args, **kwargs):
        # Auto-downscale uploaded images to crisp 480x480 thumbnails (saves 95%+ LAN bandwidth on mobile tablets)
        if self.image and hasattr(self.image, '_committed') and not self.image._committed:
            try:
                img = Image.open(self.image)
                img = ImageOps.exif_transpose(img)  # Correct orientation from phone cameras
                max_dimension = 480

                if img.width > max_dimension or img.height > max_dimension or not self.image.name.lower().endswith(('.jpg', '.jpeg')):
                    img.thumbnail((max_dimension, max_dimension), Image.Resampling.LANCZOS)
                    
                    if img.mode in ('RGBA', 'LA', 'P'):
                        bg = Image.new('RGB', img.size, (255, 255, 255))
                        bg.paste(img, mask=img.split()[-1] if img.mode in ('RGBA', 'LA') else None)
                        img = bg
                    elif img.mode != 'RGB':
                        img = img.convert('RGB')

                    out = BytesIO()
                    img.save(out, format='JPEG', quality=82, optimize=True)
                    out.seek(0)

                    base_name = os.path.splitext(os.path.basename(self.image.name))[0]
                    new_name = f"{base_name}.jpg"

                    self.image = InMemoryUploadedFile(
                        out, 'ImageField', new_name, 'image/jpeg',
                        sys.getsizeof(out), None
                    )
            except Exception:
                pass
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name

class ProductVariant(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='variants')
    variant_name = models.CharField(max_length=255)
    variant_name_ti = models.CharField(max_length=255, blank=True, null=True)
    variant_price = models.DecimalField(max_digits=10, decimal_places=2)
    shots_per_variant = models.DecimalField(max_digits=10, decimal_places=2, default=1.00)

    def __str__(self):
        return f"{self.product.name} - {self.variant_name}"

class InventoryItem(models.Model):
    """
    Physical items stored in storerooms/fridges (meat, buns, cheese, whole bottles, coffee beans).
    Maintains a Moving Weighted Average Cost (AVCO) for exact valuation when purchased at different prices.
    """
    UNIT_CHOICES = (
        ('bottle', 'Bottle'),
        ('can', 'Can'),
        ('kg', 'Kilogram (kg)'),
        ('g', 'Gram (g)'),
        ('liter', 'Liter (L)'),
        ('ml', 'Milliliter (ml)'),
        ('pcs', 'Pieces (pcs)'),
        ('box', 'Box/Crate'),
    )
    item_name = models.CharField(max_length=255)
    item_name_ti = models.CharField(max_length=255, blank=True, null=True)
    category = models.CharField(max_length=255, blank=True, null=True)
    unit = models.CharField(max_length=20, choices=UNIT_CHOICES, default='pcs')
    stock_quantity = models.DecimalField(max_digits=12, decimal_places=4, default=0.0000)
    alert_threshold = models.DecimalField(max_digits=12, decimal_places=4, default=5.0000)
    unit_cost = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)

    def __str__(self):
        return f"{self.item_name} ({self.stock_quantity:g} {self.unit})"

class StockTransaction(models.Model):
    """
    Audit log of all stock movements: purchases at varying prices, inventory counts,
    spillage, wastage, and manual corrections.
    """
    TRANSACTION_TYPES = (
        ('purchase', 'Purchase / Stock In'),
        ('adjustment', 'Physical Count Adjustment'),
        ('spillage', 'Spillage / Wastage / Breakage'),
        ('return', 'Supplier Return'),
    )
    inventory_item = models.ForeignKey(InventoryItem, on_delete=models.CASCADE, related_name='transactions')
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    transaction_type = models.CharField(max_length=20, choices=TRANSACTION_TYPES, default='purchase')
    quantity_change = models.DecimalField(max_digits=12, decimal_places=4)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    total_cost = models.DecimalField(max_digits=12, decimal_places=2)
    stock_after = models.DecimalField(max_digits=12, decimal_places=4)
    reason = models.CharField(max_length=255, blank=True, null=True)
    created_at = models.DateTimeField(default=timezone.now)

    def __str__(self):
        return f"{self.transaction_type.upper()} {self.quantity_change:g} {self.inventory_item.unit} @ {self.unit_price} Nfk ({self.inventory_item.item_name})"

class InventoryMapping(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='inventory_mappings')
    variant = models.ForeignKey(ProductVariant, on_delete=models.CASCADE, null=True, blank=True, related_name='inventory_mappings')
    inventory_item = models.ForeignKey(InventoryItem, on_delete=models.CASCADE, related_name='mappings')
    consumption_rate = models.DecimalField(max_digits=10, decimal_places=4)

    def __str__(self):
        target = f"{self.product.name}" + (f" ({self.variant.variant_name})" if self.variant else "")
        return f"{target} -> {self.consumption_rate:g} {self.inventory_item.unit} of {self.inventory_item.item_name}"

class Table(models.Model):
    STATUS_CHOICES = (
        ('free', 'Free'),
        ('occupied', 'Occupied'),
    )
    name = models.CharField(max_length=50)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='free')
    running_total = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    opener_user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='opened_tables')
    last_update = models.DateTimeField(auto_now=True)
    active_order_id = models.IntegerField(null=True, blank=True)

    def __str__(self):
        return self.name

class Sale(models.Model):
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    accounting_day = models.ForeignKey(AccountingDay, on_delete=models.SET_NULL, null=True)
    table = models.ForeignKey(Table, on_delete=models.SET_NULL, null=True, blank=True, related_name='sales')
    total = models.DecimalField(max_digits=10, decimal_places=2)
    total_cost = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    payment_method = models.CharField(max_length=50, default='cash')
    paid_amount = models.DecimalField(max_digits=10, decimal_places=2)
    change_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    created_at = models.DateTimeField(default=timezone.now)
    is_paid = models.BooleanField(default=True)
    is_void = models.BooleanField(default=False)
    void_reason = models.CharField(max_length=255, blank=True, null=True)
    voided_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='voided_sales')
    voided_at = models.DateTimeField(blank=True, null=True)
    printed = models.BooleanField(default=False)

    def __str__(self):
        return f"Sale #{self.id} - {self.total} Nfk {'(VOID)' if self.is_void else ''}"

class SaleItem(models.Model):
    sale = models.ForeignKey(Sale, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True)
    variant = models.ForeignKey(ProductVariant, on_delete=models.SET_NULL, null=True, blank=True)
    kitchen = models.ForeignKey(Kitchen, on_delete=models.SET_NULL, null=True, blank=True, related_name='sale_items')
    product_name = models.CharField(max_length=255) 
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    qty = models.DecimalField(max_digits=10, decimal_places=2)
    subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    stock_deducted = models.DecimalField(max_digits=12, decimal_places=4, default=0.0000)

class TableOrder(models.Model):
    table = models.ForeignKey(Table, on_delete=models.CASCADE, related_name='orders')
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    sale = models.ForeignKey(Sale, on_delete=models.SET_NULL, null=True, blank=True)
    is_open = models.BooleanField(default=True)
    total = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    opened_at = models.DateTimeField(default=timezone.now)
    last_update = models.DateTimeField(auto_now=True)

class Expense(models.Model):
    accounting_day = models.ForeignKey(AccountingDay, on_delete=models.SET_NULL, null=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    expense_date = models.DateTimeField(default=timezone.now)
    description = models.CharField(max_length=255)
    category = models.CharField(max_length=100)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    payment_method = models.CharField(max_length=50)
    voided = models.BooleanField(default=False)

class Salary(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='salary', null=True)
    base_salary = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    join_date = models.DateField(default=timezone.now)
    pay_day = models.IntegerField(default=30)
    current_debt = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    current_bonus = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)

class SalaryAdjustment(models.Model):
    ADJUSTMENT_TYPES = (
        ('debt', 'Debt'),
        ('bonus', 'Bonus'),
        ('payment', 'Payment'),
    )
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='adjustments', null=True)
    adjustment_date = models.DateTimeField(default=timezone.now)
    type = models.CharField(max_length=20, choices=ADJUSTMENT_TYPES)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    description = models.CharField(max_length=255, blank=True, null=True)

class Log(models.Model):
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    action = models.CharField(max_length=255)
    meta = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(default=timezone.now)
