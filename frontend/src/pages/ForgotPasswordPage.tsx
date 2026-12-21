import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api, apiError } from '../api/client'
import AuthLayout from '../components/auth/AuthLayout'
import Button, { ButtonLink } from '../components/ui/Button'
import TextField from '../components/ui/TextField'
import { usePageTitle } from '../hooks/usePageTitle'
import { fieldError, formError } from '../lib/errors'
import type { ApiError } from '../types/api'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [pending, setPending] = useState(false)
  usePageTitle('Forgot password')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      await api.post('/auth/password/reset/', { email: email.trim() })
      setSentTo(email.trim())
    } catch (err) {
      setError(apiError(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout
      title="Reset password"
      subtitle="Enter the email you signed up with and we will send you a link to set a new password."
      mobileTitle="Reset password"
      footer={
        <>
          Remembered it?
          <Link to="/sign-in" className="type-body-s-semibold text-accent-text">
            Sign in
          </Link>
        </>
      }
    >
      {sentTo ? (
        <div className="flex flex-col gap-4 pt-7">
          <p className="rounded-xl bg-surface-2 p-4 type-body-s text-fg">
            If an account exists for <span className="font-semibold">{sentTo}</span>, a link is on its way. It works
            for 3 days and only once. Check the spam folder if it does not arrive in a few minutes.
          </p>
          <ButtonLink to="/sign-in" variant="accent" size="xl" block className="h-13 lg:h-12">
            Back to sign in
          </ButtonLink>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-4 pt-7">
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={fieldError(error, 'email') ?? formError(error)}
            required
          />
          <Button type="submit" variant="accent" size="xl" block disabled={pending} className="mt-1.5 h-13 lg:h-12">
            Send link
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
