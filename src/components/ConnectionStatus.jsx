import { useEffect, useState } from 'react'
import { useT } from '../lib/i18n.js'

export default function ConnectionStatus() {
  const t = useT()
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine)
  const [lowData, setLowData] = useState(() => typeof navigator !== 'undefined' && Boolean(navigator.connection?.saveData))

  useEffect(() => {
    const update = () => {
      setOnline(navigator.onLine)
      setLowData(Boolean(navigator.connection?.saveData))
    }
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    navigator.connection?.addEventListener?.('change', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
      navigator.connection?.removeEventListener?.('change', update)
    }
  }, [])

  if (!online) return <div role="alert" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-950">{t('You are offline. Do not rely on B Connect for urgent coordination until your connection returns.')}</div>
  if (lowData) return <div role="status" className="border-b border-sky-200 bg-sky-50 px-4 py-2 text-center text-xs font-semibold text-sky-950">{t('Low-data mode detected. Images and non-essential activity are kept minimal.')}</div>
  return null
}
