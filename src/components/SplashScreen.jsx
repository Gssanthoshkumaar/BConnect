import Preloader from './Preloader'
import { useT } from '../lib/i18n.js'

// Shown only while the stored session and profile are being restored.
export default function SplashScreen() {
  const t = useT()
  return <Preloader label={t('Getting B Connect ready…')} />
}
