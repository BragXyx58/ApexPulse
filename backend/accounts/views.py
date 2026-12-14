from django.db import transaction
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from .dashboard import DashboardService
from .models import User
from .permissions import IsPremium
from .serializers import (
    DashboardLayoutSerializer,
    DeleteAccountSerializer,
    FavoriteConstructorSerializer,
    FavoriteDriverSerializer,
    FavoriteSeriesSerializer,
    MeSerializer,
    PasswordChangeSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetSerializer,
    RegisterSerializer,
)
from .services import AccountDeletionService, FavoritesService, PasswordResetService, blacklist_all_tokens


def tokens_for(user):
    refresh = RefreshToken.for_user(user)
    return {"refresh": str(refresh), "access": str(refresh.access_token)}


class AuthView(viewsets.ViewSet):
    throttle_scope = "auth"
    limited_actions = {"register", "login", "password_reset", "password_reset_confirm"}

    def get_permissions(self):
        if self.action in {"logout", "password_change"}:
            return [IsAuthenticated()]
        return [AllowAny()]

    def get_throttles(self):
        throttles = super().get_throttles()
        if self.action in self.limited_actions:
            throttles.append(ScopedRateThrottle())
        return throttles

    @transaction.atomic
    def register(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        user = User.objects.create_user(
            email=data["email"],
            password=data["password"],
            timezone=data["timezone"],
            consent_at=timezone.now(),
        )
        favorites = FavoritesService()
        for series in data.get("series", []):
            favorites.add_series(user, series)
        return Response({"user": MeSerializer(user).data, **tokens_for(user)}, status=status.HTTP_201_CREATED)

    def login(self, request):
        serializer = TokenObtainPairSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.validated_data)

    def refresh(self, request):
        serializer = TokenRefreshSerializer(data=request.data)
        try:
            serializer.is_valid(raise_exception=True)
        except TokenError as exc:
            raise InvalidToken(exc.args[0])
        return Response(serializer.validated_data)

    def logout(self, request):
        try:
            token = RefreshToken(request.data.get("refresh", ""))
        except TokenError as exc:
            raise InvalidToken(exc.args[0])
        if str(token.get("user_id")) != str(request.user.pk):
            raise InvalidToken("Token belongs to another user.")
        token.blacklist()
        return Response(status=status.HTTP_204_NO_CONTENT)

    def password_reset(self, request):
        serializer = PasswordResetSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.filter(email__iexact=serializer.validated_data["email"], is_active=True).first()
        if user is not None:
            PasswordResetService().send_link(user)
        return Response(status=status.HTTP_204_NO_CONTENT)

    def password_reset_confirm(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self._set_password(serializer.validated_data["user"], serializer.validated_data["new_password"])
        return Response(status=status.HTTP_204_NO_CONTENT)

    def password_change(self, request):
        serializer = PasswordChangeSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        self._set_password(request.user, serializer.validated_data["new_password"])
        return Response(tokens_for(request.user))

    @staticmethod
    def _set_password(user, password):
        user.set_password(password)
        user.save(update_fields=["password"])
        blacklist_all_tokens(user)


class AccountView(viewsets.ViewSet):
    def retrieve(self, request):
        return Response(MeSerializer(request.user).data)

    def update_profile(self, request):
        serializer = MeSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete_account(self, request):
        serializer = DeleteAccountSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        AccountDeletionService().delete(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class FavoritesView(viewsets.ViewSet):
    def list(self, request):
        return Response(self._favorites(request.user))

    def set_series(self, request):
        serializer = FavoriteSeriesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        FavoritesService().set_series(request.user, serializer.validated_data["series"])
        return Response(self._favorites(request.user))

    def add(self, request, kind):
        service = FavoritesService()
        if kind == "drivers":
            serializer = FavoriteDriverSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            service.add_driver(request.user, serializer.validated_data["driver"])
        else:
            serializer = FavoriteConstructorSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            service.add_constructor(request.user, serializer.validated_data["constructor"])
        return Response(self._favorites(request.user), status=status.HTTP_201_CREATED)

    def remove(self, request, kind, item):
        if kind == "drivers":
            request.user.favorite_drivers.filter(driver__jolpica_id=item).delete()
        else:
            request.user.favorite_constructors.filter(constructor__jolpica_id=item).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @staticmethod
    def _favorites(user):
        return {
            "series": [favorite.series.code for favorite in user.favorite_series.select_related("series")],
            "drivers": list(user.favorite_drivers.values_list("driver__jolpica_id", flat=True)),
            "constructors": list(user.favorite_constructors.values_list("constructor__jolpica_id", flat=True)),
        }


class DashboardView(viewsets.ViewSet):
    permission_classes = [IsAuthenticated, IsPremium]

    def get(self, request):
        return Response({"blocks": DashboardService().blocks(request.user)})

    def update_blocks(self, request):
        serializer = DashboardLayoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        service = DashboardService()
        service.save_order(
            request.user, [(block["kind"], block["is_visible"]) for block in serializer.validated_data["blocks"]]
        )
        return Response({"blocks": service.blocks(request.user)})
