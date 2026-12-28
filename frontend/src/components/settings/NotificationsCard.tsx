import { useAuth } from '../../auth/useAuth'
import { usePush } from '../../hooks/usePush'
import { formError } from '../../lib/errors'
import { isAppleMobile, isStandalone } from '../../lib/install'
import { REMINDER_TIMES } from '../../lib/push'
import Button from '../ui/Button'
import Card from '../ui/Card'
import Checkbox from '../ui/Checkbox'

function Note({ children }: { children: string }) {
  return <p className="type-body-s text-fg">{children}</p>
}

export default function NotificationsCard() {
  const { user } = useAuth()
  const push = usePush()

  const body = () => {
    if (!push.supported) {
      return isAppleMobile() && !isStandalone() ? (
        <Note>
          On iPhone and iPad, notifications work in the installed app. Add ApexPulse to your home screen, open it from
          there and come back to Settings.
        </Note>
      ) : (
        <Note>This browser does not support notifications.</Note>
      )
    }
    if (!push.ready) {
      return <p className="type-body-s text-muted">Loading…</p>
    }
    if (!push.configured) {
      return <Note>Notifications are not set up on the server yet.</Note>
    }
    if (!push.available) {
      return <Note>Notifications work on the live site, where the app runs in the background.</Note>
    }
    if (push.permission === 'denied') {
      return (
        <Note>
          Notifications are blocked for ApexPulse. Allow them in your browser or system settings, then reload this page.
        </Note>
      )
    }
    if (!push.enabled) {
      return (
        <Button variant="accent" size="l" onClick={push.enable} disabled={push.pending} className="self-start">
          Enable notifications
        </Button>
      )
    }
    return (
      <>
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2.5 type-caption-semibold text-fg">Remind me</legend>
          {REMINDER_TIMES.map((time) => (
            <Checkbox
              key={time.minutes}
              checked={push.minutes.includes(time.minutes)}
              disabled={push.pending}
              onChange={() => push.toggleMinutes(time.minutes)}
            >
              {time.label}
            </Checkbox>
          ))}
          {push.minutes.length === 0 && (
            <p className="type-caption text-accent-text">Pick at least one time, otherwise no reminders come.</p>
          )}
        </fieldset>
        <Checkbox
          checked={push.practice}
          disabled={push.pending}
          onChange={(event) => push.setPractice(event.target.checked)}
        >
          Practice sessions too
        </Checkbox>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={push.sendTest} disabled={push.pending}>
            Send a test notification
          </Button>
          <Button variant="ghost" onClick={push.disable} disabled={push.pending}>
            Turn off on this device
          </Button>
        </div>
        {push.sent !== null && (
          <p className="type-caption text-muted">
            {push.sent > 0
              ? 'Sent. It should appear in a few seconds.'
              : 'This device could not be reached. Turn notifications off and on again.'}
          </p>
        )}
      </>
    )
  }

  return (
    <Card
      title="Notifications"
      description={`Reminders before the qualifying and races of ${
        user?.is_premium ? 'all your favourite series' : 'your first 3 favourite series'
      }. Pick one time or several.`}
    >
      {body()}
      {push.error && <p className="type-caption text-accent-text">{formError(push.error)}</p>}
    </Card>
  )
}
