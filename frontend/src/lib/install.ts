export type InstallPrompt = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const KEY = 'apexpulse-installed'

let saved: InstallPrompt | null = null
let installed = readInstalled()
const listeners = new Set<() => void>()

function readInstalled() {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

function markInstalled(value: boolean) {
  installed = value
  try {
    if (value) {
      localStorage.setItem(KEY, '1')
    } else {
      localStorage.removeItem(KEY)
    }
  } catch {
    return
  }
}

function notify() {
  listeners.forEach((listener) => listener())
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  saved = event as InstallPrompt
  markInstalled(false)
  notify()
})

window.addEventListener('appinstalled', () => {
  saved = null
  markInstalled(true)
  notify()
})

if (isStandalone()) {
  markInstalled(true)
}

const related = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> }
related
  .getInstalledRelatedApps?.()
  .then((apps) => {
    if (apps.length > 0) {
      markInstalled(true)
      notify()
    }
  })
  .catch(() => undefined)

export function subscribeInstall(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function installPrompt() {
  return saved
}

export function installedNow() {
  return installed
}

export function forgetInstallPrompt() {
  saved = null
  notify()
}

export function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function isAppleMobile() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}
