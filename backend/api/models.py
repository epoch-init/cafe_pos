from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils import timezone

class User(AbstractUser):
    ROLE_CHOICES = (
        ('admin', 'Admin'),
        ('cashier', 'Cashier'),
    )
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='cashier')
    pin = models.CharField(max_length=4, blank=True, null=True)
    is_active_user = models.BooleanField(default=True)

    def __str__(self):
        return self.username

class Setting(models.Model):
    logo = models.ImageField(upload_to='settings/', blank=True, null=True)
    footer_text = models.TextField(default="Bar Lodi Since 1938!")

class AccountingDay(models.Model):
    datetime_opened = models.DateTimeField(default=timezone.now)
    datetime_closed = models.DateTimeField(blank=True, null=True)
    active_status = models.BooleanField(default=True)
    z_report_printed = models.BooleanField(default=False)

    def __str__(self):
        return f"Day #{self.id} - {'Active' if self.active_status else 'Closed'}"

class Category(models.Model):
    name = models.CharField(max_length=255)
    name_ti = models.CharField(max_length=255, blank=True, null=True)
    sort_order = models.IntegerField(default=0)
    active = models.BooleanField(default=True)

    def __str__(self):
        return self.name

class Product(models.Model):
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, related_name='products')
    name = models.CharField(max_length=255)
    name_ti = models.CharField(max_length=255, blank=True, null=True)
    price = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    cost_price = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    stock_quantity = models.DecimalField(max_digits=12, decimal_places=4, default=0.0000)
    shots_per_unit = models.DecimalField(max_digits=10, decimal_places=2, default=1.00)
    low_stock_threshold = models.DecimalField(max_digits=10, decimal_places=2, default=5.00)
    active = models.BooleanField(default=True)
    image = models.ImageField(upload_to='products/', blank=True, null=True)

    def __str__(self):
        return self.name

class ProductVariant(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='variants')
    variant_name = models.CharField(max_length=255)
    variant_price = models.DecimalField(max_digits=10, decimal_places=2)
    shots_per_variant = models.DecimalField(max_digits=10, decimal_places=2, default=1.00)

    def __str__(self):
        return f"{self.product.name} - {self.variant_name}"

class InventoryItem(models.Model):
    item_name = models.CharField(max_length=255)
    category = models.CharField(max_length=255, blank=True, null=True)
    stock_quantity = models.DecimalField(max_digits=12, decimal_places=4, default=0)
    unit_cost = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    def __str__(self):
        return self.item_name

class InventoryMapping(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='inventory_mappings')
    inventory_item = models.ForeignKey(InventoryItem, on_delete=models.CASCADE)
    consumption_rate = models.DecimalField(max_digits=10, decimal_places=4)

    def __str__(self):
        return f"{self.product.name} consumes {self.consumption_rate} of {self.inventory_item.item_name}"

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
    total = models.DecimalField(max_digits=10, decimal_places=2)
    total_cost = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    payment_method = models.CharField(max_length=50, default='cash')
    paid_amount = models.DecimalField(max_digits=10, decimal_places=2)
    change_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    created_at = models.DateTimeField(default=timezone.now)
    is_void = models.BooleanField(default=False)
    printed = models.BooleanField(default=False)

    def __str__(self):
        return f"Sale #{self.id} - {self.total} Nfk"

class SaleItem(models.Model):
    sale = models.ForeignKey(Sale, on_delete=models.CASCADE, related_name='items')
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True)
    variant = models.ForeignKey(ProductVariant, on_delete=models.SET_NULL, null=True, blank=True) # Added for robustness
    product_name = models.CharField(max_length=255) 
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    qty = models.DecimalField(max_digits=10, decimal_places=2)
    subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    stock_deducted = models.DecimalField(max_digits=12, decimal_places=4, default=0.0000) # Tracks exact stock removed

    def __str__(self):
        return f"{self.qty}x {self.product_name}"

class TableOrder(models.Model):
    table = models.ForeignKey(Table, on_delete=models.CASCADE, related_name='orders')
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    sale = models.ForeignKey(Sale, on_delete=models.SET_NULL, null=True, blank=True)
    is_open = models.BooleanField(default=True)
    total = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    opened_at = models.DateTimeField(default=timezone.now)
    last_update = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Order for {self.table.name} - Open: {self.is_open}"

class Expense(models.Model):
    accounting_day = models.ForeignKey(AccountingDay, on_delete=models.SET_NULL, null=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    expense_date = models.DateTimeField(default=timezone.now)
    description = models.CharField(max_length=255)
    category = models.CharField(max_length=100)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    payment_method = models.CharField(max_length=50)
    voided = models.BooleanField(default=False)

class Employee(models.Model):
    name = models.CharField(max_length=255)
    role = models.CharField(max_length=100)
    active = models.BooleanField(default=True)

    def __str__(self):
        return self.name

class Salary(models.Model):
    employee = models.OneToOneField(Employee, on_delete=models.CASCADE, related_name='salary')
    base_salary = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    join_date = models.DateField()
    pay_day = models.IntegerField(default=30)
    current_debt = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    current_bonus = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)

class SalaryAdjustment(models.Model):
    ADJUSTMENT_TYPES = (
        ('debt', 'Debt'),
        ('bonus', 'Bonus'),
        ('payment', 'Payment'),
    )
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name='adjustments')
    adjustment_date = models.DateTimeField(default=timezone.now)
    type = models.CharField(max_length=20, choices=ADJUSTMENT_TYPES)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    description = models.CharField(max_length=255, blank=True, null=True)

class Log(models.Model):
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    action = models.CharField(max_length=255)
    meta = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(default=timezone.now)
