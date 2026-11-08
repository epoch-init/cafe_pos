from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import (
    User, Setting, AccountingDay, Category, Product, ProductVariant,
    InventoryItem, InventoryMapping, Table, Sale, SaleItem, TableOrder,
    Expense, Employee, Salary, SalaryAdjustment, Log
)

admin.site.register(User, UserAdmin)
admin.site.register(Setting)
admin.site.register(AccountingDay)
admin.site.register(Category)
admin.site.register(Product)
admin.site.register(ProductVariant)
admin.site.register(InventoryItem)
admin.site.register(InventoryMapping)
admin.site.register(Table)
admin.site.register(Sale)
admin.site.register(SaleItem)
admin.site.register(TableOrder)
admin.site.register(Expense)
admin.site.register(Employee)
admin.site.register(Salary)
admin.site.register(SalaryAdjustment)
admin.site.register(Log)