import { useInstall } from '../../hooks/useInstall'
import { isAppleMobile } from '../../lib/install'
import Button from '../ui/Button'
import Card from '../ui/Card'

export default function InstallAppCard() {
  const { canInstall, installed, standalone, install } = useInstall()

  if (standalone) {
    return null
  }

  return (
    <Card
      title="App"
      description="Put ApexPulse on your home screen. It opens full screen like an app and shows a clear message when you are offline."
    >
      {canInstall ? (
        <Button variant="accent" size="l" icon="download" onClick={install} className="self-start">
          Install app
        </Button>
      ) : installed ? (
        <p className="type-body-s text-fg">
          ApexPulse is installed on this device. Open it from your home screen or app list.
        </p>
      ) : isAppleMobile() ? (
        <p className="type-body-s text-fg">
          In Safari, tap Share, then Add to Home Screen. Already added it? Open ApexPulse from your home screen.
        </p>
      ) : 'onbeforeinstallprompt' in window ? (
        <p className="type-body-s text-fg">
          The browser is not offering to install ApexPulse right now. If it is already installed, open it from your app
          list.
        </p>
      ) : (
        <p className="type-body-s text-fg">
          This browser cannot install sites. Installation works in Chrome and Edge, and in Safari on iPhone and iPad.
        </p>
      )}
    </Card>
  )
}
