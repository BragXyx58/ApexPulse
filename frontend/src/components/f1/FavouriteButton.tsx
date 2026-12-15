import { useState } from 'react'
import { addFavourite, removeFavourite } from '../../lib/favourites'
import Button from '../ui/Button'

type Props = { kind: 'drivers' | 'constructors'; id: string; initial: boolean }

export default function FavouriteButton({ kind, id, initial }: Props) {
  const [favourite, setFavourite] = useState(initial)
  const [pending, setPending] = useState(false)

  const toggle = () => {
    setPending(true)
    const request = favourite ? removeFavourite(kind, id) : addFavourite(kind, id)
    request
      .then(() => setFavourite(!favourite))
      .catch(() => undefined)
      .finally(() => setPending(false))
  }

  return (
    <Button
      variant={favourite ? 'glass' : 'on-dark'}
      size="l"
      icon={favourite ? 'check' : 'star'}
      onClick={toggle}
      disabled={pending}
      aria-pressed={favourite}
    >
      {favourite ? 'In favourites' : 'Add to favourites'}
    </Button>
  )
}
