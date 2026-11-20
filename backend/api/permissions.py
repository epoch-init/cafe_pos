from rest_framework import permissions

class IsAdminUserRole(permissions.BasePermission):
    """
    Allows access only to users with the 'admin' role OR Django superusers.
    """
    def has_permission(self, request, view):
        return bool(
            request.user and 
            request.user.is_authenticated and 
            (request.user.role in ['admin', 'manager'] or request.user.is_superuser)
        )

class IsCashierOrAdmin(permissions.BasePermission):
    """
    Allows access to all operational staff across cafes, restaurants, and lounges.
    """
    def has_permission(self, request, view):
        return bool(
            request.user and 
            request.user.is_authenticated and 
            (request.user.role in ['admin', 'manager', 'cashier', 'waitstaff', 'server', 'kitchen'] or request.user.is_superuser)
        )
