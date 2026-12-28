from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.http import Http404
from rest_framework import exceptions
from rest_framework.views import exception_handler as drf_exception_handler


class PremiumRequired(exceptions.PermissionDenied):
    default_detail = "This feature is available on Premium."
    default_code = "premium_required"


class AnalyticsUnavailable(exceptions.APIException):
    status_code = 503
    default_detail = "Race data is not available right now. Try again in a minute."
    default_code = "analytics_unavailable"


class TelemetryMissing(exceptions.NotFound):
    default_detail = "Lap data for this race is not loaded."
    default_code = "no_telemetry"


class FavoriteSeriesLimit(exceptions.PermissionDenied):
    default_detail = "Free accounts can follow up to 3 series."
    default_code = "favorite_series_limit"


class AlreadyPremium(exceptions.APIException):
    status_code = 409
    default_detail = "You already have an active Premium subscription."
    default_code = "already_premium"


class PaymentUnavailable(exceptions.APIException):
    status_code = 503
    default_detail = "Payments are not available right now. Try again later."
    default_code = "payment_unavailable"


class EmailUnavailable(exceptions.APIException):
    status_code = 503
    default_detail = "We could not send the email right now. Try again in a few minutes."
    default_code = "email_unavailable"


class PushUnavailable(exceptions.APIException):
    status_code = 503
    default_detail = "Notifications are not set up on the server."
    default_code = "push_unavailable"


class NoPushSubscription(exceptions.APIException):
    status_code = 409
    default_detail = "Turn on notifications on this device first."
    default_code = "no_push_subscription"


class InvalidSignature(exceptions.APIException):
    status_code = 400
    default_detail = "Signature check failed."
    default_code = "invalid_signature"


def exception_handler(exc, context):
    if isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, DjangoPermissionDenied):
        exc = exceptions.PermissionDenied()

    response = drf_exception_handler(exc, context)
    if response is None:
        return response

    if isinstance(exc, exceptions.ValidationError):
        response.data = {
            "detail": "Invalid input.",
            "code": "invalid",
            "fields": response.data,
        }
        return response

    if isinstance(response.data, dict) and "detail" in response.data:
        codes = exc.get_codes()
        response.data.setdefault("code", codes if isinstance(codes, str) else exc.default_code)
        if isinstance(exc, PremiumRequired):
            response.data["pricing_url"] = "/pricing"
    return response
