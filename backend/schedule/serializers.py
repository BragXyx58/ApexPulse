from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

from .models import Circuit, Event, Series, Session

MAX_RANGE_DAYS = 366
DEFAULT_RANGE_DAYS = 30


class SeriesSerializer(serializers.ModelSerializer):
    class Meta:
        model = Series
        fields = ["code", "name", "color", "logo_url"]


class CircuitSerializer(serializers.ModelSerializer):
    class Meta:
        model = Circuit
        fields = ["name", "locality", "country"]


class SessionSerializer(serializers.ModelSerializer):
    is_tba = serializers.BooleanField(read_only=True)

    class Meta:
        model = Session
        fields = ["id", "type", "name", "start_time", "is_tba"]


class EventSerializer(serializers.ModelSerializer):
    series = serializers.SlugRelatedField(slug_field="code", read_only=True)
    circuit = CircuitSerializer(read_only=True)
    sessions = SessionSerializer(many=True, read_only=True)

    class Meta:
        model = Event
        fields = ["id", "series", "name", "season", "round", "start_date", "end_date", "is_cancelled", "circuit", "sessions"]


class EventDetailSerializer(EventSerializer):
    series = SeriesSerializer(read_only=True)


class SearchResultSerializer(serializers.ModelSerializer):
    series = serializers.SlugRelatedField(slug_field="code", read_only=True)
    circuit = CircuitSerializer(read_only=True)

    class Meta:
        model = Event
        fields = ["id", "series", "name", "season", "start_date", "end_date", "circuit"]


class CalendarQuerySerializer(serializers.Serializer):
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    series = serializers.CharField(required=False)

    def to_internal_value(self, data):
        data = {
            "date_from": data.get("from"),
            "date_to": data.get("to"),
            "series": data.get("series"),
        }
        return super().to_internal_value({key: value for key, value in data.items() if value})

    def validate_series(self, value):
        codes = [code.strip() for code in value.split(",") if code.strip()]
        found = set(Series.objects.filter(code__in=codes, is_active=True).values_list("code", flat=True))
        unknown = [code for code in codes if code not in found]
        if unknown:
            raise serializers.ValidationError(f"Unknown series: {', '.join(unknown)}.")
        return codes

    def validate(self, attrs):
        date_from = attrs.get("date_from") or timezone.now().date()
        date_to = attrs.get("date_to") or date_from + timedelta(days=DEFAULT_RANGE_DAYS)
        if date_to < date_from:
            raise serializers.ValidationError({"to": ["Must not be earlier than from."]})
        if (date_to - date_from).days > MAX_RANGE_DAYS:
            raise serializers.ValidationError({"to": [f"The period can be at most {MAX_RANGE_DAYS} days."]})
        attrs["date_from"], attrs["date_to"] = date_from, date_to
        return attrs
