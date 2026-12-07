from rest_framework import serializers

from schedule.models import Event, Session
from schedule.serializers import CircuitSerializer

from .models import Constructor, Driver


class DriverSerializer(serializers.ModelSerializer):
    id = serializers.CharField(source="jolpica_id")

    class Meta:
        model = Driver
        fields = ["id", "code", "number", "first_name", "last_name", "headshot_url"]


class DriverDetailSerializer(DriverSerializer):
    class Meta(DriverSerializer.Meta):
        fields = DriverSerializer.Meta.fields + ["nationality", "date_of_birth"]


class ConstructorSerializer(serializers.ModelSerializer):
    id = serializers.CharField(source="jolpica_id")

    class Meta:
        model = Constructor
        fields = ["id", "name", "color"]


class ConstructorDetailSerializer(ConstructorSerializer):
    class Meta(ConstructorSerializer.Meta):
        fields = ConstructorSerializer.Meta.fields + ["nationality"]


class EventBriefSerializer(serializers.ModelSerializer):
    class Meta:
        model = Event
        fields = ["id", "name", "season", "round", "start_date", "end_date"]


class EventHeaderSerializer(EventBriefSerializer):
    circuit = CircuitSerializer(read_only=True)

    class Meta(EventBriefSerializer.Meta):
        fields = EventBriefSerializer.Meta.fields + ["circuit"]


class SessionBriefSerializer(serializers.ModelSerializer):
    class Meta:
        model = Session
        fields = ["id", "type", "name", "start_time"]
