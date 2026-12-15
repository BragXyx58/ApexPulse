const KEY = 'apexpulse-team'
const DARK_TEXT = '#14100e'

function luminance(hex: string) {
  const value = parseInt(hex.slice(1), 16)
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((channel) => {
    const c = channel / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

export function textOn(hex: string) {
  const light = luminance(hex)
  const withWhite = 1.05 / (light + 0.05)
  const withDark = (light + 0.05) / (luminance(DARK_TEXT) + 0.05)
  return withWhite >= withDark ? '#ffffff' : DARK_TEXT
}

function save(value: string | null) {
  try {
    if (value) {
      localStorage.setItem(KEY, value)
    } else {
      localStorage.removeItem(KEY)
    }
  } catch {
    return
  }
}

export function applyTeam(id: string | null, color: string | null) {
  const root = document.documentElement
  if (!id || !color || !/^#[0-9a-f]{6}$/i.test(color)) {
    root.style.removeProperty('--team')
    root.style.removeProperty('--team-auto-on')
    delete root.dataset.team
    save(null)
    return
  }
  const on = textOn(color)
  root.style.setProperty('--team', color)
  root.style.setProperty('--team-auto-on', on)
  root.dataset.team = id
  save(`${id} ${color} ${on}`)
}
