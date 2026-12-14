from django.urls import path, re_path

from .views import AccountView, AuthView, DashboardView, FavoritesView

urlpatterns = [
    path("auth/register/", AuthView.as_view({"post": "register"}), name="register"),
    path("auth/token/", AuthView.as_view({"post": "login"}), name="token_obtain_pair"),
    path("auth/token/refresh/", AuthView.as_view({"post": "refresh"}), name="token_refresh"),
    path("auth/logout/", AuthView.as_view({"post": "logout"}), name="logout"),
    path("auth/password/reset/", AuthView.as_view({"post": "password_reset"}), name="password_reset"),
    path(
        "auth/password/reset/confirm/",
        AuthView.as_view({"post": "password_reset_confirm"}),
        name="password_reset_confirm",
    ),
    path("auth/password/change/", AuthView.as_view({"post": "password_change"}), name="password_change"),
    path(
        "me/",
        AccountView.as_view({"get": "retrieve", "patch": "update_profile", "delete": "delete_account"}),
        name="me",
    ),
    path("me/dashboard/", DashboardView.as_view({"get": "get", "put": "update_blocks"}), name="dashboard"),
    path("me/favorites/", FavoritesView.as_view({"get": "list"}), name="favorites"),
    path("me/favorites/series/", FavoritesView.as_view({"put": "set_series"}), name="favorite_series"),
    re_path(
        r"^me/favorites/(?P<kind>drivers|constructors)/$",
        FavoritesView.as_view({"post": "add"}),
        name="favorite_add",
    ),
    re_path(
        r"^me/favorites/(?P<kind>drivers|constructors)/(?P<item>[\w-]+)/$",
        FavoritesView.as_view({"delete": "remove"}),
        name="favorite_remove",
    ),
]
