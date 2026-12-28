import { useSyncExternalStore } from 'react'
import { forgetInstallPrompt, installedNow, installPrompt, isStandalone, subscribeInstall } from '../lib/install'

export function useInstall() {
  const prompt = useSyncExternalStore(subscribeInstall, installPrompt)
  const installed = useSyncExternalStore(subscribeInstall, installedNow)

  const install = async () => {
    if (!prompt) {
      return
    }
    await prompt.prompt()
    await prompt.userChoice
    forgetInstallPrompt()
  }

  return { canInstall: Boolean(prompt), installed, standalone: isStandalone(), install }
}
