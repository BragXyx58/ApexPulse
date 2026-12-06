from rest_framework.permissions import BasePermission

from config.exceptions import PremiumRequired


class IsPremium(BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False
        if not request.user.is_premium():
            raise PremiumRequired()
        return True
