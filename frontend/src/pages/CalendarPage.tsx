import { useSearchParams } from 'react-router-dom'
import { pageWidth } from '../components/layout/page'
import CalendarView, { type CalendarMode } from '../components/schedule/CalendarView'
import { usePageTitle } from '../hooks/usePageTitle'
import { useTimezone } from '../hooks/useTimezone'
import { cx } from '../lib/cx'
import { dayKey, monthKey, monthOf, type Month } from '../lib/datetime'

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

export default function CalendarPage() {
  const timeZone = useTimezone()
  const [params, setParams] = useSearchParams()
  const value = params.get('month')
  const month = value && MONTH.test(value) ? monthOf(value) : monthOf(dayKey(new Date(), timeZone))
  const mode: CalendarMode = params.get('view') === 'month' ? 'month' : 'list'
  usePageTitle('Calendar')

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([key, item]) => (item ? next.set(key, item) : next.delete(key)))
    setParams(next, { replace: true })
  }

  return (
    <div className={cx(pageWidth, 'pt-5 pb-16 lg:pt-7')}>
      <CalendarView
        heading="h1"
        month={month}
        onMonthChange={(item: Month) => update({ month: monthKey(item) })}
        mode={mode}
        onModeChange={(item) => update({ view: item === 'month' ? 'month' : null })}
      />
    </div>
  )
}
