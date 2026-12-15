from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("billing", "0005_stripe"),
    ]

    operations = [
        migrations.RenameField(
            model_name="subscription",
            old_name="stripe_id",
            new_name="mono_id",
        ),
        migrations.AlterField(
            model_name="subscription",
            name="mono_id",
            field=models.CharField(blank=True, db_index=True, help_text="monobank subscription id.", max_length=64),
        ),
        migrations.AlterField(
            model_name="payment",
            name="checkout_id",
            field=models.CharField(
                blank=True, db_index=True, help_text="monobank subscription id created at checkout.", max_length=255
            ),
        ),
        migrations.AlterField(
            model_name="payment",
            name="payment_id",
            field=models.CharField(
                blank=True,
                help_text="monobank charge: subscription id and time.",
                max_length=64,
                null=True,
                unique=True,
            ),
        ),
    ]
