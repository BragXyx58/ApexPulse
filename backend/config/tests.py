from django.http import Http404
from django.test import SimpleTestCase, override_settings
from django.urls import path
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .exceptions import FavoriteSeriesLimit, PremiumRequired


class PrivateView(APIView):
    def get(self, request):
        return Response({"ok": True})


class PremiumView(APIView):
    permission_classes = []

    def get(self, request):
        raise PremiumRequired()


class LimitView(APIView):
    permission_classes = []

    def get(self, request):
        raise FavoriteSeriesLimit()


class MissingView(APIView):
    permission_classes = []

    def get(self, request):
        raise Http404


class EmailSerializer(serializers.Serializer):
    email = serializers.EmailField()


class FormView(APIView):
    permission_classes = []

    def post(self, request):
        EmailSerializer(data=request.data).is_valid(raise_exception=True)
        return Response(status=204)


urlpatterns = [
    path("private/", PrivateView.as_view()),
    path("premium/", PremiumView.as_view()),
    path("limit/", LimitView.as_view()),
    path("missing/", MissingView.as_view()),
    path("form/", FormView.as_view()),
]


@override_settings(ROOT_URLCONF=__name__)
class ErrorFormatTests(SimpleTestCase):
    def test_closed_by_default(self):
        response = self.client.get("/private/")
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()["code"], "not_authenticated")

    def test_premium_required(self):
        response = self.client.get("/premium/")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["code"], "premium_required")
        self.assertEqual(response.json()["pricing_url"], "/pricing")

    def test_favorite_series_limit(self):
        response = self.client.get("/limit/")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["code"], "favorite_series_limit")

    def test_not_found(self):
        response = self.client.get("/missing/")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["code"], "not_found")

    def test_validation_errors_keep_fields(self):
        response = self.client.post("/form/", {"email": "not-an-email"})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["code"], "invalid")
        self.assertIn("email", response.json()["fields"])
