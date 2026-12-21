import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { apiError } from '../api/client'
import { useAuth } from '../auth/useAuth'
import AuthLayout from '../components/auth/AuthLayout'
import Button from '../components/ui/Button'
import TextField from '../components/ui/TextField'
import { usePageTitle } from '../hooks/usePageTitle'
import { fieldError, formError } from '../lib/errors'
import type { ApiError } from '../types/api'

export default function SignInPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<ApiError | null>(null)
  const [pending, setPending] = useState(false)
  usePageTitle('Sign in')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      await signIn(email.trim(), password)
    } catch (err) {
      setError(apiError(err))
      setPending(false)
    }
  }

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Results, standings and your favourites are waiting."
      mobileTitle="Welcome back"
      tabs
      footer={
        <>
          No account yet?
          <Link to="/sign-up" className="type-body-s-semibold text-accent-text">
            Create one
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4 pt-5 lg:pt-7">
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
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldError(error, 'password') ?? formError(error)}
          aside={
            <Link to="/forgot-password" className="type-caption-semibold text-accent-text">
              Forgot password?
            </Link>
          }
          required
        />
        <Button type="submit" variant="accent" size="xl" block disabled={pending} className="mt-1.5 h-13 lg:h-12">
          Sign in
        </Button>
      </form>
    </AuthLayout>
  )
}
