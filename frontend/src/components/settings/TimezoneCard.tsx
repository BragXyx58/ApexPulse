import { useMemo, useState, type FormEvent } from 'react'
import { api, apiError } from '../../api/client'
import { useAuth } from '../../auth/useAuth'
import { fieldError, formError } from '../../lib/errors'
import { detectTimezone, timezoneOptions } from '../../lib/timezones'
import type { ApiError, User } from '../../types/api'
import Button from '../ui/Button'
import Card from '../ui/Card'
import ComboboxField from '../ui/ComboboxField'

export default function TimezoneCard({ user }: { user: User }) {
  const { setUser } = useAuth()
  const [detected] = useState(detectTimezone)
  const zones = useMemo(() => timezoneOptions(detected, user.timezone), [detected, user.timezone])
  const [timezone, setTimezone] = useState(user.timezone)
  const [error, setError] = useState<ApiError | null>(null)
  const [saved, setSaved] = useState(false)
  const [pending, setPending] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      const { data } = await api.patch<User>('/me/', { timezone })
      setUser(data)
      setSaved(true)
    } catch (err) {
      setError(apiError(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <Card title="Time zone">
      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <ComboboxField
          label="Show session times in"
          options={zones}
          value={timezone}
          onChange={(zone) => {
            setTimezone(zone)
            setSaved(false)
          }}
          placeholder="Search by city or UTC offset"
          error={fieldError(error, 'timezone') ?? (error?.code === 'invalid' ? undefined : formError(error))}
          className="sm:flex-1"
        />
        <Button type="submit" size="l" disabled={pending || timezone === user.timezone} className="h-12">
          {saved && timezone === user.timezone ? 'Saved' : 'Save'}
        </Button>
      </form>
    </Card>
  )
}
