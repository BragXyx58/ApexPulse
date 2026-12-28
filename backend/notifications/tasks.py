from celery import shared_task

from .services import PushService


@shared_task
def send_session_reminders():
    return f"sent {PushService().remind()}"
