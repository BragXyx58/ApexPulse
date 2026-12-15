import zoneinfo

from django.contrib.auth import password_validation
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from rest_framework import serializers

from config.exceptions import PremiumRequired
from f1.models import Constructor, Driver
from f1.serializers import ConstructorSerializer
from schedule.models import Series

from .models import DashboardBlock, User

TIMEZONES = zoneinfo.available_timezones()


def validate_timezone(value):
    if value not in TIMEZONES:
        raise serializers.ValidationError("Unknown time zone.")
    return value


class SeriesCodesField(serializers.ListField):
    child = serializers.SlugField()

    def to_internal_value(self, data):
        codes = list(dict.fromkeys(super().to_internal_value(data)))
        series = {s.code: s for s in Series.objects.filter(code__in=codes, is_active=True)}
        unknown = [code for code in codes if code not in series]
        if unknown:
            raise serializers.ValidationError(f"Unknown series: {', '.join(unknown)}.")
        return [series[code] for code in codes]


class PasswordField(serializers.CharField):
    def __init__(self, **kwargs):
        kwargs.setdefault("write_only", True)
        kwargs.setdefault("trim_whitespace", False)
        super().__init__(**kwargs)


def check_passwords_match(attrs, field, confirm_field):
    if attrs[field] != attrs.pop(confirm_field):
        raise serializers.ValidationError({confirm_field: ["Passwords do not match."]})


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = PasswordField()
    password_confirm = PasswordField()
    timezone = serializers.CharField(validators=[validate_timezone])
    series = SeriesCodesField(required=False, max_length=3)
    consent = serializers.BooleanField()

    def validate_email(self, value):
        value = value.lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("This email is already registered.")
        return value

    def validate_consent(self, value):
        if not value:
            raise serializers.ValidationError("Consent is required to create an account.")
        return value

    def validate(self, attrs):
        check_passwords_match(attrs, "password", "password_confirm")
        try:
            password_validation.validate_password(attrs["password"], User(email=attrs["email"]))
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)})
        return attrs


class MeSerializer(serializers.ModelSerializer):
    timezone = serializers.CharField(validators=[validate_timezone])
    is_premium = serializers.SerializerMethodField()
    name = serializers.CharField(source="first_name", max_length=40, allow_blank=True, required=False)
    theme = serializers.SlugRelatedField(
        source="theme_constructor",
        slug_field="jolpica_id",
        queryset=Constructor.objects.all(),
        allow_null=True,
        required=False,
    )

    class Meta:
        model = User
        fields = ["id", "email", "name", "timezone", "consent_at", "date_joined", "is_premium", "theme"]
        read_only_fields = ["id", "email", "consent_at", "date_joined"]

    def get_is_premium(self, user):
        return user.is_premium()

    def validate_theme(self, value):
        if value is not None and not self.instance.is_premium():
            raise PremiumRequired()
        return value

    def to_representation(self, user):
        data = super().to_representation(user)
        team = user.theme_constructor if data["is_premium"] else None
        data["theme"] = ConstructorSerializer(team).data if team else None
        return data


class PasswordChangeSerializer(serializers.Serializer):
    old_password = PasswordField()
    new_password = PasswordField()
    new_password_confirm = PasswordField()

    def validate_old_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Wrong password.")
        return value

    def validate_new_password(self, value):
        try:
            password_validation.validate_password(value, self.context["request"].user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        return value

    def validate(self, attrs):
        check_passwords_match(attrs, "new_password", "new_password_confirm")
        return attrs


class PasswordResetSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = PasswordField()
    new_password_confirm = PasswordField()

    def validate(self, attrs):
        try:
            user = User.objects.get(pk=force_str(urlsafe_base64_decode(attrs["uid"])), is_active=True)
        except (User.DoesNotExist, ValueError, TypeError, OverflowError):
            user = None
        if user is None or not default_token_generator.check_token(user, attrs["token"]):
            raise serializers.ValidationError({"token": ["The link is invalid or has expired."]})
        check_passwords_match(attrs, "new_password", "new_password_confirm")
        try:
            password_validation.validate_password(attrs["new_password"], user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)})
        attrs["user"] = user
        return attrs


class DeleteAccountSerializer(serializers.Serializer):
    password = PasswordField()

    def validate_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Wrong password.")
        return value


class FavoriteSeriesSerializer(serializers.Serializer):
    series = SeriesCodesField()


class FavoriteDriverSerializer(serializers.Serializer):
    driver = serializers.SlugRelatedField(slug_field="jolpica_id", queryset=Driver.objects.all())


class FavoriteConstructorSerializer(serializers.Serializer):
    constructor = serializers.SlugRelatedField(slug_field="jolpica_id", queryset=Constructor.objects.all())


class DashboardBlockSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=DashboardBlock.Kind.choices)
    is_visible = serializers.BooleanField(default=True)


class DashboardLayoutSerializer(serializers.Serializer):
    blocks = DashboardBlockSerializer(many=True)

    def validate_blocks(self, blocks):
        kinds = [block["kind"] for block in blocks]
        if sorted(kinds) != sorted(DashboardBlock.Kind.values):
            raise serializers.ValidationError("List every block once.")
        return blocks
