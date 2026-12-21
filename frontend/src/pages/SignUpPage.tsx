import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { apiError } from '../api/client'
import { useAuth } from '../auth/useAuth'
import AuthLayout from '../components/auth/AuthLayout'
import Button from '../components/ui/Button'
import Checkbox from '../components/ui/Checkbox'
import ComboboxField from '../components/ui/ComboboxField'
import SeriesPicker from '../components/ui/SeriesPicker'
import TextField from '../components/ui/TextField'
import { usePageTitle } from '../hooks/usePageTitle'
import { useSeries } from '../hooks/useSeries'
import { fieldError, formError, mismatchError } from '../lib/errors'
import { FREE_SERIES_LIMIT } from '../lib/series'
import { detectTimezone, timezoneOptions } from '../lib/timezones'
import type { ApiError } from '../types/api'

export default function SignUpPage() {
  const { signUp } = useAuth()
  const { series } = useSeries()
  const [detected] = useState(detectTimezone)
  const zones = useMemo(() => timezoneOptions(detected), [detected])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [timezone, setTimezone] = useState(detected)
  const [picked, setPicked] = useState<string[]>([])
  const [consent, setConsent] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [pending, setPending] = useState(false)
  usePageTitle('Create account')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (password !== passwordConfirm) {
      setError(mismatchError('password_confirm'))
      return
    }
    setPending(true)
    setError(null)
    try {
      await signUp({
        email: email.trim(),
        password,
        password_confirm: passwordConfirm,
        timezone,
        series: picked,
        consent,
      })
    } catch (err) {
      setError(apiError(err))
      setPending(false)
    }
  }

  return (
    <AuthLayout
      title="Create an account"
      subtitle="Free. Unlocks F1 results, standings and favourites."
      mobileTitle="Create a free account"
      tabs
      footer={
        <>
          Already have an account?
          <Link to="/sign-in" className="type-body-s-semibold text-accent-text">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-3.5 pt-5 lg:pt-6">
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fieldError(error, 'email')}
          required
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldError(error, 'password')}
          required
        />
        <TextField
          label="Repeat password"
          type="password"
          autoComplete="new-password"
          placeholder="Same password again"
          value={passwordConfirm}
          onChange={(event) => setPasswordConfirm(event.target.value)}
          error={fieldError(error, 'password_confirm')}
          required
        />
        <ComboboxField
          label="Time zone"
          options={zones}
          value={timezone}
          onChange={setTimezone}
          placeholder="Search by city or UTC offset"
          error={fieldError(error, 'timezone')}
        />
        <SeriesPicker
          series={series}
          value={picked}
          onChange={setPicked}
          limit={FREE_SERIES_LIMIT}
          error={fieldError(error, 'series')}
          className="pt-1"
        />
        <Checkbox
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          error={fieldError(error, 'consent')}
          className="pt-1"
        >
          I agree to the{' '}
          <Link to="/terms" target="_blank" className="text-fg underline">
            Terms of Service
          </Link>{' '}
          and{' '}
          <Link to="/privacy" target="_blank" className="text-fg underline">
            Privacy Policy
          </Link>
          .
        </Checkbox>
        {error && error.code !== 'invalid' && <p className="type-caption text-accent-text">{formError(error)}</p>}
        <Button type="submit" variant="accent" size="xl" block disabled={pending} className="mt-1 h-13 lg:h-12">
          Create account
        </Button>
      </form>
    </AuthLayout>
  )
}
