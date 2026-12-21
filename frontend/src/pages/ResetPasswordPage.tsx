import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, apiError } from '../api/client'
import AuthLayout from '../components/auth/AuthLayout'
import Button, { ButtonLink } from '../components/ui/Button'
import TextField from '../components/ui/TextField'
import { usePageTitle } from '../hooks/usePageTitle'
import { fieldError, formError, mismatchError } from '../lib/errors'
import type { ApiError } from '../types/api'

export default function ResetPasswordPage() {
  const [params] = useSearchParams()
  const uid = params.get('uid') ?? ''
  const token = params.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [pending, setPending] = useState(false)
  usePageTitle('Reset password')
  const linkError = !uid || !token ? 'The link is invalid or has expired.' : fieldError(error, 'token', 'uid')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (password !== passwordConfirm) {
      setError(mismatchError('new_password_confirm'))
      return
    }
    setPending(true)
    setError(null)
    try {
      await api.post('/auth/password/reset/confirm/', {
        uid,
        token,
        new_password: password,
        new_password_confirm: passwordConfirm,
      })
      setDone(true)
    } catch (err) {
      setError(apiError(err))
    } finally {
      setPending(false)
    }
  }

  let content
  if (done) {
    content = (
      <div className="flex flex-col gap-4 pt-7">
        <p className="rounded-xl bg-surface-2 p-4 type-body-s text-fg">
          Your password has been changed. You were signed out on all devices.
        </p>
        <ButtonLink to="/sign-in" variant="accent" size="xl" block className="h-13 lg:h-12">
          Sign in
        </ButtonLink>
      </div>
    )
  } else if (linkError) {
    content = (
      <div className="flex flex-col gap-4 pt-7">
        <p className="rounded-xl bg-surface-2 p-4 type-body-s text-fg">{linkError} Request a new one.</p>
        <ButtonLink to="/forgot-password" variant="accent" size="xl" block className="h-13 lg:h-12">
          Send a new link
        </ButtonLink>
      </div>
    )
  } else {
    content = (
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 pt-7">
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldError(error, 'new_password') ?? (error?.code === 'invalid' ? undefined : formError(error))}
          required
        />
        <TextField
          label="Repeat new password"
          type="password"
          autoComplete="new-password"
          placeholder="Same password again"
          value={passwordConfirm}
          onChange={(event) => setPasswordConfirm(event.target.value)}
          error={fieldError(error, 'new_password_confirm')}
          required
        />
        <Button type="submit" variant="accent" size="xl" block disabled={pending} className="mt-1.5 h-13 lg:h-12">
          Set new password
        </Button>
      </form>
    )
  }

  return (
    <AuthLayout
      title="New password"
      subtitle="Choose a new password for your account."
      mobileTitle="New password"
      footer={
        <>
          Back to
          <Link to="/sign-in" className="type-body-s-semibold text-accent-text">
            Sign in
          </Link>
        </>
      }
    >
      {content}
    </AuthLayout>
  )
}
