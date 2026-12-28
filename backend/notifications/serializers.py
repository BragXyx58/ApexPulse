from rest_framework import serializers

from .services import LEADS, is_push_endpoint


class PushKeysSerializer(serializers.Serializer):
    p256dh = serializers.CharField(max_length=200)
    auth = serializers.CharField(max_length=100)


class PushEndpointSerializer(serializers.Serializer):
    endpoint = serializers.URLField(max_length=500)


class PushSubscriptionSerializer(PushEndpointSerializer):
    keys = PushKeysSerializer()

    def validate_endpoint(self, value):
        if not is_push_endpoint(value):
            raise serializers.ValidationError("This is not a browser push service address.")
        return value


class PushSettingsSerializer(serializers.Serializer):
    practice = serializers.BooleanField(required=False)
    minutes = serializers.ListField(child=serializers.ChoiceField(choices=LEADS), required=False, max_length=len(LEADS))

    def validate_minutes(self, value):
        return sorted(set(value), reverse=True)

    def validate(self, data):
        if not data:
            raise serializers.ValidationError("Send practice or minutes.")
        return data
