import { useEffect } from 'react'

export function usePageTitle(title: string | null) {
  useEffect(() => {
    if (title !== null) {
      document.title = title ? `${title} · ApexPulse` : 'ApexPulse'
    }
  }, [title])
}
