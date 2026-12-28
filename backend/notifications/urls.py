from django.urls import path

from .views import PushView

urlpatterns = [
    path("me/push/", PushView.as_view({"get": "retrieve", "patch": "update_settings"}), name="push"),
    path(
        "me/push/subscriptions/",
        PushView.as_view({"post": "subscribe", "delete": "unsubscribe"}),
        name="push_subscriptions",
    ),
    path("me/push/test/", PushView.as_view({"post": "test"}), name="push_test"),
]
