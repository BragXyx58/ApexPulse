import type { ComboboxOption } from '../components/ui/ComboboxField'

const renamed: Record<string, string> = {
  'Europe/Kiev': 'Kyiv',
  'Europe/Kyiv': 'Kiev',
  'Asia/Calcutta': 'Kolkata',
  'Asia/Kolkata': 'Calcutta',
  'Asia/Saigon': 'Ho Chi Minh',
  'Asia/Ho_Chi_Minh': 'Saigon',
  'Asia/Rangoon': 'Yangon',
  'Asia/Yangon': 'Rangoon',
  'Asia/Katmandu': 'Kathmandu',
  'Asia/Kathmandu': 'Katmandu',
}

export function detectTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

function offset(zone: string, now: Date) {
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'shortOffset' })
      .formatToParts(now)
      .find((item) => item.type === 'timeZoneName')
    return part?.value.replace('GMT', 'UTC') ?? ''
  } catch {
    return ''
  }
}

export function timezoneOptions(detected: string, ...extra: string[]): ComboboxOption[] {
  const zones = new Set(Intl.supportedValuesOf('timeZone'))
  zones.add('UTC')
  zones.add(detected)
  extra.forEach((zone) => zones.add(zone))
  const now = new Date()
  return [...zones].sort().map((zone) => {
    const hint = offset(zone, now)
    return {
      value: zone,
      label: zone === detected ? `${zone} (detected)` : zone,
      hint,
      keywords: [renamed[zone], hint === 'UTC' ? 'UTC+0 GMT' : hint.replace('UTC', 'GMT')].filter(Boolean).join(' '),
    }
  })
}
