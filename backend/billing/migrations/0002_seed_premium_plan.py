from django.db import migrations


def seed_plan(apps, schema_editor):
    Plan = apps.get_model("billing", "Plan")
    Plan.objects.update_or_create(
        code="premium_monthly",
        defaults={"name": "Premium", "price_cents": 299, "currency": 840, "is_active": True},
    )


def remove_plan(apps, schema_editor):
    Plan = apps.get_model("billing", "Plan")
    Plan.objects.filter(code="premium_monthly").delete()


class Migration(migrations.Migration):

    dependencies = [
        ("billing", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(seed_plan, remove_plan),
    ]
