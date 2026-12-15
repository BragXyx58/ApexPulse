from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("billing", "0004_expire_subscriptions_task"),
    ]

    operations = [
        migrations.AddField(
            model_name="subscription",
            name="stripe_id",
            field=models.CharField(blank=True, db_index=True, help_text="Stripe subscription id.", max_length=64),
        ),
        migrations.AlterField(
            model_name="subscription",
            name="order_id",
            field=models.CharField(blank=True, help_text="Our order_id of the first payment.", max_length=64),
        ),
        migrations.AddField(
            model_name="payment",
            name="checkout_id",
            field=models.CharField(blank=True, db_index=True, help_text="Stripe Checkout Session id.", max_length=255),
        ),
        migrations.AlterField(
            model_name="payment",
            name="payment_id",
            field=models.CharField(blank=True, help_text="Stripe invoice id.", max_length=64, null=True, unique=True),
        ),
    ]
