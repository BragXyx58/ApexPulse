from django.conf import settings
from rest_framework import status, viewsets
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from config.exceptions import NoPushSubscription, PushUnavailable

from .serializers import (
    PushEndpointSerializer,
    PushSettingsSerializer,
    PushSubscriptionSerializer,
)
from .services import TEST_PUSH, PushService


class PushView(viewsets.ViewSet):
    throttle_scope = "push_test"

    def get_throttles(self):
        throttles = super().get_throttles()
        if self.action == "test":
            throttles.append(ScopedRateThrottle())
        return throttles

    def retrieve(self, request):
        return Response(self._state(request.user))

    def update_settings(self, request):
        serializer = PushSettingsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        changes = {f"notify_{key}": value for key, value in serializer.validated_data.items()}
        for field, value in changes.items():
            setattr(request.user, field, value)
        request.user.save(update_fields=list(changes))
        return Response(self._state(request.user))

    def subscribe(self, request):
        service = PushService()
        if not service.configured:
            raise PushUnavailable()
        serializer = PushSubscriptionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        service.subscribe(
            request.user,
            data["endpoint"],
            data["keys"]["p256dh"],
            data["keys"]["auth"],
            request.META.get("HTTP_USER_AGENT", ""),
        )
        return Response(self._state(request.user), status=status.HTTP_201_CREATED)

    def unsubscribe(self, request):
        serializer = PushEndpointSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        PushService().unsubscribe(request.user, serializer.validated_data["endpoint"])
        return Response(self._state(request.user))

    def test(self, request):
        service = PushService()
        if not service.configured:
            raise PushUnavailable()
        if not request.user.push_subscriptions.exists():
            raise NoPushSubscription()
        return Response({"sent": service.send(request.user, TEST_PUSH)})

    @staticmethod
    def _state(user):
        return {
            "public_key": settings.VAPID_PUBLIC_KEY,
            "practice": user.notify_practice,
            "minutes": user.notify_minutes,
            "devices": user.push_subscriptions.count(),
        }
