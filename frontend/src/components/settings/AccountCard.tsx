import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/useAuth'
import Avatar from '../ui/Avatar'
import Button from '../ui/Button'
import Card from '../ui/Card'

const joinedFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

export default function AccountCard() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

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
        <Avatar email={user.email} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate type-body-semibold text-fg">{user.email}</span>
          <span className="type-caption text-muted">
            {user.is_premium ? 'Premium' : 'Free'} · since {joinedFormat.format(new Date(user.date_joined))}
          </span>
        </div>
        <Button variant="secondary" onClick={leave}>
          Sign out
        </Button>
      </div>
    </Card>
  )
}
