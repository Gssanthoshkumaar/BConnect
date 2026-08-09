import { useEffect, useState } from 'react'
import BrandLogo from './BrandLogo'

export default function IntroSplash({ onFinish }) {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (mediaQuery.matches) {
      setVisible(false)
      onFinish?.()
      return
    }

    const timer = window.setTimeout(() => {
      setVisible(false)
      onFinish?.()
    }, 5000)

    return () => window.clearTimeout(timer)
  }, [onFinish])

  if (!visible) return null

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-white px-4 text-center">
      <div className="flex w-full max-w-[720px] flex-col items-center gap-5 rounded-[2rem] border border-slate-200 bg-white/90 px-6 py-8 shadow-[0_30px_80px_-25px_rgba(0,0,0,0.25)] backdrop-blur-sm sm:px-8 sm:py-10">
        <div className="animate-[fadeIn_900ms_ease-out] w-full">
          <video
            src="/b-connect-intro.mp4"
            autoPlay
            muted
            playsInline
            loop={false}
            className="mx-auto h-[320px] w-full rounded-[1.5rem] object-cover shadow-sm sm:h-[420px]"
            onEnded={() => onFinish?.()}
          />
        </div>
        <div className="space-y-2">
          <div className="animate-[fadeInUp_1100ms_ease-out]">
            <p className="text-3xl font-black uppercase tracking-[0.36em] text-slate-900">B CONNECT</p>
          </div>
          <div className="animate-[fadeInUp_1300ms_ease-out]">
            <p className="text-sm font-semibold uppercase tracking-[0.28em] text-red-600">Connect. Donate. Save Lives.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
