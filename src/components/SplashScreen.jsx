import BrandLogo from './BrandLogo'
import { useT } from '../lib/i18n.js'

// Shown only while the stored session and profile are being restored.
export default function SplashScreen() {
  const t = useT()
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(254,242,242,0.95),_rgba(248,250,252,1))] px-4 text-slate-900 grid place-items-center">
      <div role="status" className="flex flex-col items-center gap-6 rounded-2xl border border-slate-200 bg-white/90 px-8 py-10 text-center shadow-[0_30px_80px_-25px_rgba(0,0,0,0.25)] backdrop-blur-sm">
        <BrandLogo size={72} showText={false} decorative />
        <div className="space-y-2">
          <p className="text-3xl font-black uppercase tracking-wider text-slate-900">B CONNECT</p>
          <p className="text-sm font-semibold uppercase tracking-wider text-red-700">{t('Connect. Donate. Save Lives.')}</p>
        </div>
        <div className="flex items-center gap-2" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-red-600 motion-safe:animate-pulse" />
          <span className="h-2.5 w-2.5 rounded-full bg-red-400 motion-safe:animate-pulse [animation-delay:150ms]" />
          <span className="h-2.5 w-2.5 rounded-full bg-red-300 motion-safe:animate-pulse [animation-delay:300ms]" />
        </div>
        <p className="text-sm text-slate-600">{t('Preparing your emergency coordination dashboard…')}</p>
      </div>
    </div>
  )
}
