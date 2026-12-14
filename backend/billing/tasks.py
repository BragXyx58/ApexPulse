from celery import shared_task

from .services import SubscriptionService


@shared_task
def expire_subscriptions():
    result = SubscriptionService().expire_overdue()
    return f"past due {result['past_due']}, expired {result['expired']}"
