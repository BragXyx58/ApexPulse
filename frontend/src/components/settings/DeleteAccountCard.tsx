import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, apiError } from '../../api/client'
import { clearTokens } from '../../api/tokens'
import { fieldError, formError } from '../../lib/errors'
import type { ApiError } from '../../types/api'
import Button from '../ui/Button'
import Card from '../ui/Card'
import TextField from '../ui/TextField'

export default function DeleteAccountCard() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<ApiError | null>(null)
  const [pending, setPending] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      await api.delete('/me/', { data: { password } })
      await navigate('/', { replace: true })
      clearTokens()
    } catch (err) {
      setError(apiError(err))
      setPending(false)
    }
  }

  return (
    <Card
      title="Delete account"
      description="Your email, time zone, favourites and calendar link are deleted for good. This cannot be undone."
    >
      {open ? (
        <form onSubmit={submit} noValidate className="flex flex-col gap-3.5">
          <TextField
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={fieldError(error, 'password') ?? (error?.code === 'invalid' ? undefined : formError(error))}
            required
          />
          <div className="flex gap-2">
            <Button type="submit" variant="accent" size="l" disabled={pending || !password}>
              Delete my account
            </Button>
            <Button variant="ghost" size="l" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div>
          <Button variant="secondary" size="l" onClick={() => setOpen(true)}>
            Delete account
          </Button>
        </div>
      )}
    </Card>
  )
}
