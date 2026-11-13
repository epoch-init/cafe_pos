from rest_framework import viewsets
from api.models import Category, Product, ProductVariant, InventoryItem, InventoryMapping, Kitchen
from api.serializers.pos import (CategorySerializer, ProductSerializer, 
                                ProductVariantSerializer, InventoryItemSerializer, 
                                InventoryMappingSerializer, KitchenSerializer)
from api.permissions import IsCashierOrAdmin, IsAdminUserRole

class KitchenViewSet(viewsets.ModelViewSet):
    queryset = Kitchen.objects.all().order_by('name')
    serializer_class = KitchenSerializer

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [IsCashierOrAdmin()]
        return [IsAdminUserRole()]

class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.all().order_by('sort_order')
    serializer_class = CategorySerializer
    
    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [IsCashierOrAdmin()]
        return [IsAdminUserRole()]

class ProductViewSet(viewsets.ModelViewSet):
    queryset = Product.objects.all().select_related('category', 'kitchen').prefetch_related('variants')
    serializer_class = ProductSerializer

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [IsCashierOrAdmin()]
        return [IsAdminUserRole()]

class ProductVariantViewSet(viewsets.ModelViewSet):
    queryset = ProductVariant.objects.all()
    serializer_class = ProductVariantSerializer
    permission_classes = [IsAdminUserRole]

class InventoryItemViewSet(viewsets.ModelViewSet):
    queryset = InventoryItem.objects.all()
    serializer_class = InventoryItemSerializer
    permission_classes = [IsAdminUserRole]

class InventoryMappingViewSet(viewsets.ModelViewSet):
    queryset = InventoryMapping.objects.all().select_related('product', 'inventory_item')
    serializer_class = InventoryMappingSerializer
    permission_classes = [IsAdminUserRole]
