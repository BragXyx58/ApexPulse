import type { User } from '../types/api'

export function displayName(user: Pick<User, 'name' | 'email'>) {
  if (user.name) {
    return user.name
  }
  const local = user.email.split('@')[0]
  return local.charAt(0).toUpperCase() + local.slice(1)
}
