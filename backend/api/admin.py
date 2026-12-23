from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.utils.html import format_html
from api.models import (
    User, Setting, AccountingDay, ShiftSchedule, Kitchen, Category, Product, ProductVariant,
    InventoryItem, InventoryMapping, Table, TableOrder, Sale, SaleItem,
    Expense, Salary, SalaryAdjustment, Log
)

admin.site.site_header = "🍸 Zemen POS — Admin Center"
admin.site.site_title = "Zemen POS Admin"
admin.site.index_title = "Back-Office Administration"

# Strictly restrict Django Admin Panel (/admin/) access to superadmin and Django superusers only.
# Standard 'admin' role has full POS app rights but is rejected from this Django admin portal.
admin.site.has_permission = lambda request: bool(
    request.user and
    request.user.is_active and
    (request.user.is_superuser or getattr(request.user, 'role', None) == 'superadmin')
)

class ProductVariantInline(admin.TabularInline):
    model = ProductVariant
    extra = 1
    fields = ('variant_name', 'variant_name_ti', 'variant_price', 'shots_per_variant')

class InventoryMappingInline(admin.TabularInline):
    model = InventoryMapping
    extra = 1
    fields = ('inventory_item', 'variant', 'consumption_rate')
    autocomplete_fields = ('inventory_item',)

class SaleItemInline(admin.TabularInline):
    model = SaleItem
    extra = 0
    readonly_fields = ('product', 'variant', 'kitchen', 'product_name', 'unit_price', 'qty', 'subtotal', 'stock_deducted')
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False

class SalaryInline(admin.StackedInline):
    model = Salary
    can_delete = False
    extra = 0
    fields = ('base_salary', 'join_date', 'pay_day', ('current_debt', 'current_bonus'))

class SalaryAdjustmentInline(admin.TabularInline):
    model = SalaryAdjustment
    extra = 0
    readonly_fields = ('adjustment_date', 'type', 'amount', 'description')
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False

@admin.register(User)
class CustomUserAdmin(UserAdmin):
    inlines = [SalaryInline, SalaryAdjustmentInline]
    list_display = ('username', 'role_badge', 'pin', 'active_status_badge', 'is_staff', 'is_superuser')
    list_filter = ('role', 'is_active_user', 'is_staff', 'is_superuser')
    search_fields = ('username', 'first_name', 'last_name', 'email')

    fieldsets = UserAdmin.fieldsets + (
        ('POS & Role Configuration', {
            'fields': ('role', 'pin', 'is_active_user'),
            'description': 'Configure staff role (admin, manager, waitstaff, cashier) and 4-digit PIN.'
        }),
    )

    add_fieldsets = UserAdmin.add_fieldsets + (
        ('POS & Role Configuration', {
            'fields': ('role', 'pin', 'is_active_user'),
        }),
    )

    @admin.display(description="Role")
    def role_badge(self, obj):
        colors = {
            'superadmin': 'background:#581c87;color:#f3e8ff;border:1px solid #a855f7;',
            'admin': 'background:#fee2e2;color:#991b1b;border:1px solid #f87171;',
            'manager': 'background:#ffedd5;color:#9a3412;border:1px solid #fb923c;',
            'waitstaff': 'background:#dcfce7;color:#166534;border:1px solid #4ade80;',
            'cashier': 'background:#e0e7ff;color:#3730a3;border:1px solid #818cf8;',
        }
        style = colors.get(obj.role, 'background:#f3f4f6;color:#374151;')
        return format_html(
            '<span style="padding:3px 10px;border-radius:12px;font-weight:700;font-size:11px;text-transform:uppercase;{}">{}</span>',
            style, obj.role
        )

    @admin.display(description="POS Login")
    def active_status_badge(self, obj):
        if obj.is_active_user:
            return format_html('<span style="color:#15803d;font-weight:bold;">● Active</span>')
        return format_html('<span style="color:#b91c1c;font-weight:bold;">○ Disabled</span>')

@admin.register(ShiftSchedule)
class ShiftScheduleAdmin(admin.ModelAdmin):
    list_display = ('name', 'start_time', 'end_time', 'end_day_tag', 'is_active', 'created_at')
    list_filter = ('is_active', 'end_day_offset')
    search_fields = ('name',)

    @admin.display(description="Spans Days")
    def end_day_tag(self, obj):
        if obj.end_day_offset == 0:
            return "Current Day"
        elif obj.end_day_offset == 1:
            return format_html('<span style="color:#ea580c;font-weight:bold;">Next Day (+1 Day)</span>')
        return format_html('<span style="color:#7c3aed;font-weight:bold;">+{} Days</span>', obj.end_day_offset)

@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ('name', 'name_ti', 'sort_order', 'status_badge')
    list_editable = ('sort_order',)
    search_fields = ('name', 'name_ti')
    list_filter = ('active',)

    @admin.display(description="Status")
    def status_badge(self, obj):
        if obj.active:
            return format_html('<span style="background:#dcfce7;color:#15803d;padding:2px 8px;border-radius:10px;font-weight:bold;font-size:11px;">Active</span>')
        return format_html('<span style="background:#fee2e2;color:#b91c1c;padding:2px 8px;border-radius:10px;font-weight:bold;font-size:11px;">Hidden</span>')

@admin.register(Kitchen)
class KitchenAdmin(admin.ModelAdmin):
    list_display = ('name', 'printer_target', 'status_badge')
    search_fields = ('name', 'printer_target')
    list_filter = ('active',)

    @admin.display(description="Status")
    def status_badge(self, obj):
        if obj.active:
            return format_html('<span style="color:#15803d;font-weight:bold;">Active</span>')
        return format_html('<span style="color:#b91c1c;font-weight:bold;">Disabled</span>')

@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    inlines = [ProductVariantInline, InventoryMappingInline]
    list_display = ('name', 'name_ti', 'category', 'kitchen', 'price_display', 'cost_display', 'order_count', 'stock_badge', 'shots_per_unit', 'active_badge')
    list_filter = ('category', 'kitchen', 'active')
    search_fields = ('name', 'name_ti')
    autocomplete_fields = ('category', 'kitchen')
    save_on_top = True

    fieldsets = (
        ('Basic Information', {
            'fields': (('name', 'name_ti'), ('category', 'kitchen'), 'image', 'active')
        }),
        ('Pricing & Cost', {
            'fields': (('price', 'cost_price'),)
        }),
        ('Inventory & Unit Conversion', {
            'fields': (('stock_quantity', 'low_stock_threshold'), 'shots_per_unit'),
        }),
    )

    @admin.display(description="Price")
    def price_display(self, obj):
        return f"{obj.price:.2f} Nfk"

    @admin.display(description="Cost")
    def cost_display(self, obj):
        return f"{obj.cost_price:.2f} Nfk"

    @admin.display(description="Stock Level")
    def stock_badge(self, obj):
        if obj.stock_quantity <= obj.low_stock_threshold:
            return format_html(
                '<span style="background:#fee2e2;color:#991b1b;padding:3px 8px;border-radius:10px;font-weight:bold;font-size:11px;border:1px solid #f87171;">⚠️ Low ({})</span>',
                f"{obj.stock_quantity:.2f}"
            )
        return format_html(
            '<span style="background:#dcfce7;color:#166534;padding:3px 8px;border-radius:10px;font-weight:bold;font-size:11px;">{}</span>',
            f"{obj.stock_quantity:.2f}"
        )

    @admin.display(description="Visible")
    def active_badge(self, obj):
        if obj.active:
            return format_html('<span style="color:#15803d;font-weight:bold;">✓</span>')
        return format_html('<span style="color:#b91c1c;font-weight:bold;">✗</span>')

@admin.register(InventoryItem)
class InventoryItemAdmin(admin.ModelAdmin):
    list_display = ('item_name', 'category', 'stock_display', 'unit_cost_display', 'alert_threshold_display')
    search_fields = ('item_name', 'item_name_ti', 'category')
    list_filter = ('category', 'unit')

    @admin.display(description="Current Stock")
    def stock_display(self, obj):
        if obj.stock_quantity <= obj.alert_threshold:
            return format_html('<span style="color:#dc2626;font-weight:bold;">⚠️ {} {}</span>', f"{obj.stock_quantity:g}", obj.unit)
        return format_html('<span style="color:#15803d;font-weight:bold;">{} {}</span>', f"{obj.stock_quantity:g}", obj.unit)

    @admin.display(description="Unit Cost")
    def unit_cost_display(self, obj):
        return f"{obj.unit_cost:.2f} Nfk"

    @admin.display(description="Alert Threshold")
    def alert_threshold_display(self, obj):
        return f"{obj.alert_threshold:g} {obj.unit}"

@admin.register(InventoryMapping)
class InventoryMappingAdmin(admin.ModelAdmin):
    list_display = ('product', 'variant', 'inventory_item', 'consumption_rate_display')
    autocomplete_fields = ('product', 'inventory_item')
    list_filter = ('product__category',)

    @admin.display(description="Consumption Rate")
    def consumption_rate_display(self, obj):
        return f"{obj.consumption_rate:g} {obj.inventory_item.unit}"

@admin.register(Table)
class TableAdmin(admin.ModelAdmin):
    list_display = ('name', 'status_badge', 'running_total_display', 'opener_user', 'last_update')
    list_filter = ('status',)
    search_fields = ('name',)

    @admin.display(description="Status")
    def status_badge(self, obj):
        if obj.status == 'free':
            return format_html('<span style="background:#dcfce7;color:#15803d;padding:3px 10px;border-radius:12px;font-weight:bold;font-size:11px;">FREE</span>')
        return format_html('<span style="background:#ffedd5;color:#c2410c;padding:3px 10px;border-radius:12px;font-weight:bold;font-size:11px;border:1px solid #ea580c;">OCCUPIED</span>')

    @admin.display(description="Running Total")
    def running_total_display(self, obj):
        return f"{obj.running_total:.2f} Nfk"

@admin.register(TableOrder)
class TableOrderAdmin(admin.ModelAdmin):
    list_display = ('id', 'table', 'user', 'total_display', 'open_badge', 'opened_at')
    list_filter = ('is_open', 'table')
    search_fields = ('table__name', 'user__username')

    @admin.display(description="Total")
    def total_display(self, obj):
        return f"{obj.total:.2f} Nfk"

    @admin.display(description="Status")
    def open_badge(self, obj):
        if obj.is_open:
            return format_html('<span style="color:#ea580c;font-weight:bold;">● Active Round</span>')
        return format_html('<span style="color:#6b7280;">Closed</span>')

@admin.register(Sale)
class SaleAdmin(admin.ModelAdmin):
    inlines = [SaleItemInline]
    list_display = ('id', 'created_at', 'user', 'table', 'total_display', 'payment_method', 'paid_status', 'void_status')
    list_filter = ('is_paid', 'is_void', 'payment_method', 'accounting_day', 'created_at')
    search_fields = ('id', 'user__username', 'table__name')
    date_hierarchy = 'created_at'
    readonly_fields = ('created_at', 'total', 'total_cost', 'paid_amount', 'change_amount')

    @admin.display(description="Total")
    def total_display(self, obj):
        return f"{obj.total:.2f} Nfk"

    @admin.display(description="Payment")
    def paid_status(self, obj):
        if obj.is_paid:
            return format_html('<span style="background:#dcfce7;color:#15803d;padding:2px 8px;border-radius:10px;font-weight:bold;font-size:11px;">PAID</span>')
        return format_html('<span style="background:#fef3c7;color:#b45309;padding:2px 8px;border-radius:10px;font-weight:bold;font-size:11px;">OPEN TAB</span>')

    @admin.display(description="State")
    def void_status(self, obj):
        if obj.is_void:
            return format_html('<span style="background:#fee2e2;color:#991b1b;padding:2px 8px;border-radius:10px;font-weight:bold;font-size:11px;">VOIDED</span>')
        return format_html('<span style="color:#15803d;font-weight:bold;">Valid</span>')

@admin.register(AccountingDay)
class AccountingDayAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'shift_type', 'datetime_opened', 'datetime_closed', 'status_badge', 'z_report_badge')
    list_filter = ('active_status', 'shift_type', 'z_report_printed')

    @admin.display(description="Shift State")
    def status_badge(self, obj):
        if obj.active_status:
            return format_html('<span style="background:#dcfce7;color:#15803d;padding:3px 10px;border-radius:12px;font-weight:bold;font-size:11px;">ACTIVE SHIFT</span>')
        return format_html('<span style="color:#6b7280;font-weight:bold;">Closed</span>')

    @admin.display(description="Z-Report")
    def z_report_badge(self, obj):
        if obj.z_report_printed:
            return format_html('<span style="color:#15803d;font-weight:bold;">✓ Printed</span>')
        return format_html('<span style="color:#6b7280;">—</span>')

@admin.register(Expense)
class ExpenseAdmin(admin.ModelAdmin):
    list_display = ('expense_date', 'description', 'category', 'amount_display', 'payment_method', 'created_by', 'status_badge')
    list_filter = ('category', 'payment_method', 'voided', 'accounting_day')
    search_fields = ('description', 'created_by__username')

    @admin.display(description="Amount")
    def amount_display(self, obj):
        return f"{obj.amount:.2f} Nfk"

    @admin.display(description="Status")
    def status_badge(self, obj):
        if obj.voided:
            return format_html('<span style="color:#b91c1c;font-weight:bold;">Voided</span>')
        return format_html('<span style="color:#15803d;font-weight:bold;">Active</span>')

@admin.register(Salary)
class SalaryAdmin(admin.ModelAdmin):
    list_display = ('user', 'base_salary_display', 'join_date', 'pay_day', 'debt_display', 'bonus_display')
    search_fields = ('user__username',)

    @admin.display(description="Base Salary")
    def base_salary_display(self, obj):
        return f"{obj.base_salary:.2f} Nfk"

    @admin.display(description="Current Debt")
    def debt_display(self, obj):
        return format_html('<span style="color:#b91c1c;font-weight:bold;">-{} Nfk</span>', f"{obj.current_debt:.2f}")

    @admin.display(description="Current Bonus")
    def bonus_display(self, obj):
        return format_html('<span style="color:#15803d;font-weight:bold;">+{} Nfk</span>', f"{obj.current_bonus:.2f}")

@admin.register(SalaryAdjustment)
class SalaryAdjustmentAdmin(admin.ModelAdmin):
    list_display = ('adjustment_date', 'user', 'type_badge', 'amount_display', 'description')
    list_filter = ('type', 'adjustment_date')
    search_fields = ('user__username', 'description')

    @admin.display(description="Type")
    def type_badge(self, obj):
        colors = {
            'bonus': 'background:#dcfce7;color:#166534;',
            'debt': 'background:#fee2e2;color:#991b1b;',
            'payment': 'background:#e0e7ff;color:#3730a3;',
        }
        style = colors.get(obj.type, '')
        return format_html(
            '<span style="padding:2px 8px;border-radius:10px;font-weight:bold;font-size:11px;text-transform:uppercase;{}">{}</span>',
            style, obj.type
        )

    @admin.display(description="Amount")
    def amount_display(self, obj):
        return f"{obj.amount:.2f} Nfk"

@admin.register(Log)
class LogAdmin(admin.ModelAdmin):
    list_display = ('created_at', 'user', 'action', 'meta_preview')
    search_fields = ('action', 'meta', 'user__username')
    readonly_fields = ('created_at', 'user', 'action', 'meta')
    date_hierarchy = 'created_at'

    def has_add_permission(self, request):
        return False

    @admin.display(description="Details")
    def meta_preview(self, obj):
        if not obj.meta:
            return "—"
        return obj.meta[:80] + ("..." if len(obj.meta) > 80 else "")

@admin.register(Setting)
class SettingAdmin(admin.ModelAdmin):
    list_display = ('venue_name', 'printer_target', 'auto_print_receipt', 'auto_settle_orders', 'print_price_on_kot', 'is_setup_completed')
