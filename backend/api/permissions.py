from rest_framework import permissions

class IsAdminUserRole(permissions.BasePermission):
    """
    Allows access to users with 'superadmin', 'admin', or 'manager' roles OR Django superusers.
    """
    def has_permission(self, request, view):
        return bool(
            request.user and 
            request.user.is_authenticated and 
            (request.user.role in ['superadmin', 'admin', 'manager'] or request.user.is_superuser)
        )

class IsCashierOrAdmin(permissions.BasePermission):
    """
    Allows access to operational staff across all front-of-house roles.
    """
    def has_permission(self, request, view):
        return bool(
            request.user and 
            request.user.is_authenticated and 
            (request.user.role in ['superadmin', 'admin', 'manager', 'cashier', 'waitstaff'] or request.user.is_superuser)
        )
