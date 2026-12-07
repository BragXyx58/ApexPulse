import type { DriverStanding, ResultsResponse, StandingsResponse } from '../types/api'
import { useApi } from './useApi'

export function useLatestRace(enabled: boolean) {
  const standings = useApi<StandingsResponse<DriverStanding>>(enabled ? '/f1/standings/drivers/' : null)
  const event = standings.data?.event
  const results = useApi<ResultsResponse>(event ? `/f1/events/${event.id}/results/` : null, { session: 'RACE' })
  return { standings: standings.data, race: results.data }
}
