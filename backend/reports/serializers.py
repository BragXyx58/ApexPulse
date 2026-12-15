from rest_framework import serializers

from f1.serializers import EventBriefSerializer

from .models import RaceReport, pdf_url


class RaceReportSerializer(serializers.ModelSerializer):
    event = EventBriefSerializer()
    pdf_url = serializers.SerializerMethodField()

    class Meta:
        model = RaceReport
        fields = ["event", "status", "size", "generated_at", "pdf_url"]

    def get_pdf_url(self, report):
        return pdf_url(report.event_id)
