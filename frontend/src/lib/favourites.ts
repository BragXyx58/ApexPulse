import { api } from '../api/client'

export type FavouriteKind = 'drivers' | 'constructors'

export function addFavourite(kind: FavouriteKind, id: string) {
  const body = JSON.stringify(kind === 'drivers' ? { driver: id } : { constructor: id })
  return api.post(`/me/favorites/${kind}/`, body, { headers: { 'Content-Type': 'application/json' } })
}

export function removeFavourite(kind: FavouriteKind, id: string) {
  return api.delete(`/me/favorites/${kind}/${id}/`)
}
