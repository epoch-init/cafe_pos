from rest_framework import permissions

class IsSuperAdminUser(permissions.BasePermission):
    """
    Strictly allows access to Super Admins (role == 'superadmin' or is_superuser).
    """
    def has_permission(self, request, view):
        return bool(
            request.user and
            request.user.is_authenticated and
            (request.user.role == 'superadmin' or request.user.is_superuser)
        )

class IsSuperAdminOrReadOnly(permissions.BasePermission):
    """
    Allows read-only access (GET, HEAD, OPTIONS) to Admins and Managers,
    but restricts all write/CRUD operations (POST, PUT, PATCH, DELETE) strictly to Super-Admins.
    """
    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False

        if request.user.role == 'superadmin' or request.user.is_superuser:
            return True

        if request.method in permissions.SAFE_METHODS:
            return request.user.role in ['admin', 'manager']

        return False

class IsAdminUserRole(permissions.BasePermission):
    """
    Allows access to users with 'superadmin', 'admin', or 'manager' roles OR Django superusers.
    Used for reading analytical reports and monitoring dashboards.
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
