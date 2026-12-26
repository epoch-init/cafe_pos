from rest_framework import permissions

class IsStrictSuperAdminUser(permissions.BasePermission):
    """
    Strictly allows access to Super Admins (role == 'superadmin' or is_superuser == True).
    Normal admins, managers, cashiers, and waitstaff are strictly forbidden.
    Used for sensitive operations like changing system settings.
    """
    def has_permission(self, request, view):
        return bool(
            request.user and
            request.user.is_authenticated and
            (request.user.role == 'superadmin' or request.user.is_superuser)
        )

class IsSuperAdminUser(permissions.BasePermission):
    """
    Allows full master access to Super Admins and Admins (or Django superusers).
    Admin role holds operational application-level privileges.
    """
    def has_permission(self, request, view):
        return bool(
            request.user and
            request.user.is_authenticated and
            (request.user.role in ['superadmin', 'admin'] or request.user.is_superuser)
        )

class IsSuperAdminOrReadOnly(permissions.BasePermission):
    """
    Allows full write/CRUD access to Super Admins and Admins.
    Allows read-only access (GET, HEAD, OPTIONS) to Managers.
    """
    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False

        if request.user.role in ['superadmin', 'admin'] or request.user.is_superuser:
            return True

        if request.method in permissions.SAFE_METHODS:
            return request.user.role == 'manager'

        return False

class IsProductAndStaffManager(permissions.BasePermission):
    """
    Allows full CRUD access on Products and Staff (HR) to Super Admins,
    Admins, and Cashiers (or Django superusers).
    Allows read-only access to Managers.
    """
    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False

        if request.user.role in ['superadmin', 'admin', 'cashier'] or request.user.is_superuser:
            return True

        if request.method in permissions.SAFE_METHODS:
            return request.user.role == 'manager'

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
