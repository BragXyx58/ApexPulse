import { useTheme } from '../../theme/useTheme'
import Card from '../ui/Card'
import SegmentedControl from '../ui/SegmentedControl'

export default function ThemeCard() {
  const { theme, setTheme } = useTheme()

  return (
    <Card title="Theme" description="Saved on this device.">
      <div>
        <SegmentedControl
          label="Theme"
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
          value={theme}
          onChange={setTheme}
        />
      </div>
    </Card>
  )
}
