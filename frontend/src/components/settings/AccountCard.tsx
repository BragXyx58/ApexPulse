import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, apiError } from '../../api/client'
import { useAuth } from '../../auth/useAuth'
import { displayName } from '../../lib/user'
import type { User } from '../../types/api'
import Avatar from '../ui/Avatar'
import Button from '../ui/Button'
import Card from '../ui/Card'
import TextField from '../ui/TextField'

const joinedFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

function NameForm({ user, onDone }: { user: User; onDone: () => void }) {
  const { setUser } = useAuth()
  const [name, setName] = useState(user.name)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      const response = await api.patch<User>('/me/', { name })
      setUser(response.data)
      onDone()
    } catch (err) {
      const problem = apiError(err)
      setError(problem.fields?.name?.[0] ?? problem.detail)
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <TextField
        label="Name"
        aside={<span className="type-caption text-muted">Shown on your dashboard</span>}
        value={name}
        maxLength={40}
        autoComplete="off"
        data-1p-ignore
        placeholder={displayName({ name: '', email: user.email })}
        onChange={(event) => setName(event.target.value)}
        error={error}
        autoFocus
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="accent" disabled={pending}>
          {pending ? 'Saving…' : 'Save'}
        </Button>
        <Button variant="secondary" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

export default function AccountCard() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)

  if (!user) {
    return null
  }

  const leave = async () => {
    await navigate('/', { replace: true })
    await signOut()
  }

  return (
    <Card title="Account">
      <div className="flex items-center gap-3">
        <Avatar name={displayName(user)} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate type-body-semibold text-fg">{displayName(user)}</span>
          <span className="truncate type-caption text-muted">
            {user.email} · {user.is_premium ? 'Premium' : 'Free'} · joined{' '}
            {joinedFormat.format(new Date(user.date_joined))}
          </span>
        </div>
        <Button variant="secondary" onClick={leave}>
          Sign out
        </Button>
      </div>
      {editing ? (
        <NameForm user={user} onDone={() => setEditing(false)} />
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="self-start type-caption-semibold text-accent-text transition hover:opacity-80"
        >
          {user.name ? 'Change name' : 'Add your name'}
        </button>
      )}
    </Card>
  )
}
