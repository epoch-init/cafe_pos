from rest_framework import permissions

class IsAdminUserRole(permissions.BasePermission):
    """
    Allows access only to users with the 'admin' or 'manager' role OR Django superusers.
    """
    def has_permission(self, request, view):
        return bool(
            request.user and 
            request.user.is_authenticated and 
            (request.user.role in ['admin', 'manager'] or request.user.is_superuser)
        )

class IsCashierOrAdmin(permissions.BasePermission):
    """
    Allows access only to the 4 system user classes: admin, manager, waitstaff, and cashier.
    """
    def has_permission(self, request, view):
        return bool(
            request.user and 
            request.user.is_authenticated and 
            (request.user.role in ['admin', 'manager', 'cashier', 'waitstaff'] or request.user.is_superuser)
        )
