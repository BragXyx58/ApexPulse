import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { sortSeries } from '../lib/series'
import type { Series } from '../types/api'

let cache: Promise<Series[]> | null = null

function loadSeries() {
  cache ??= api
    .get<Series[]>('/series/')
    .then(({ data }) => sortSeries(data))
    .catch((error) => {
      cache = null
      throw error
    })
  return cache
}

export function useSeries() {
  const [series, setSeries] = useState<Series[]>([])
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    loadSeries()
      .then((data) => active && setSeries(data))
      .catch(() => active && setFailed(true))
    return () => {
      active = false
    }
  }, [])

  return { series, failed }
}
