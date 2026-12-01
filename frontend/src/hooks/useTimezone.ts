import { useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { detectTimezone } from '../lib/timezones'

export function useTimezone() {
  const { user } = useAuth()
  const [detected] = useState(detectTimezone)
  return user?.timezone ?? detected
}
