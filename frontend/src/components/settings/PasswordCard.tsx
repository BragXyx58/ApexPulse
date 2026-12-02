import { useState, type FormEvent } from 'react'
import { api, apiError } from '../../api/client'
import { setTokens } from '../../api/tokens'
import { fieldError, formError, mismatchError } from '../../lib/errors'
import type { ApiError, Tokens } from '../../types/api'
import Button from '../ui/Button'
import Card from '../ui/Card'
import TextField from '../ui/TextField'

export default function PasswordCard() {
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newPasswordConfirm, setNewPasswordConfirm] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [pending, setPending] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (newPassword !== newPasswordConfirm) {
      setError(mismatchError('new_password_confirm'))
      setDone(false)
      return
    }
    setPending(true)
    setError(null)
    setDone(false)
    try {
      const { data } = await api.post<Tokens>('/auth/password/change/', {
        old_password: oldPassword,
        new_password: newPassword,
        new_password_confirm: newPasswordConfirm,
      })
      setTokens(data)
      setOldPassword('')
      setNewPassword('')
      setNewPasswordConfirm('')
      setDone(true)
    } catch (err) {
      setError(apiError(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <Card title="Password" description="After the change you stay signed in here, other devices are signed out.">
      <form onSubmit={submit} noValidate className="flex flex-col gap-3.5">
        <TextField
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={oldPassword}
          onChange={(event) => setOldPassword(event.target.value)}
          error={fieldError(error, 'old_password')}
          required
        />
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          error={fieldError(error, 'new_password') ?? (error?.code === 'invalid' ? undefined : formError(error))}
          required
        />
        <TextField
          label="Repeat new password"
          type="password"
          autoComplete="new-password"
          value={newPasswordConfirm}
          onChange={(event) => setNewPasswordConfirm(event.target.value)}
          error={fieldError(error, 'new_password_confirm')}
          required
        />
        <div className="flex items-center gap-3">
          <Button type="submit" size="l" disabled={pending || !oldPassword || !newPassword || !newPasswordConfirm}>
            Change password
          </Button>
          {done && <span className="type-caption text-muted">Password changed</span>}
        </div>
      </form>
    </Card>
  )
}
