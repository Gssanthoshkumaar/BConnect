import { useEffect, useRef } from 'react'
import { MapPin, ShieldCheck, X } from 'lucide-react'
import { useT } from '../lib/i18n.js'

// The location hook hands over finished English messages; the one carrying
// the city name is split back into its parts so it can be translated.
function translateStatus(t, message) {
  const set = /^Location set to (.+)\.$/.exec(message || '')
  return set ? t('Location set to {city}.', { city: set[1] }) : t(message)
}

export default function LocationPermissionModal({ open, onAllow, onDecline, onClose, loading, status }) {
  const dialogRef = useRef(null)
  const allowRef = useRef(null)
  const onCloseRef = useRef(onClose)
  const t = useT()

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return undefined
    const previouslyFocused = document.activeElement
    allowRef.current?.focus()
    const handleKey = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.()
      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll('button:not([disabled])')
        if (!focusable.length) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('keydown', handleKey)
      // The opener may have been a menu item that no longer exists.
      const usable = previouslyFocused && previouslyFocused !== document.body && previouslyFocused.isConnected
      const target = usable ? previouslyFocused : document.querySelector('[data-location-trigger]')
      target?.focus?.()
    }
  }, [open])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 px-4 py-6 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.() }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="location-dialog-title" aria-describedby="location-dialog-description" className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-600 text-white shadow-sm" aria-hidden="true">
              <MapPin size={22} />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-red-700">{t('Location')}</p>
              <h2 id="location-dialog-title" className="text-xl font-bold text-slate-900 sm:text-2xl">{t('Use your current city?')}</h2>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label={t('Close')} className="rounded-full border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50 hover:text-slate-700">
            <X size={18} />
          </button>
        </div>

        <p id="location-dialog-description" className="mt-4 text-sm leading-relaxed text-slate-600">
          {t('B Connect can look up your city once so the directory shows donors in your area first. Only the city name is kept, on this device.')}
        </p>

        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 text-sm">
          <ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
          <p className="text-slate-600">{t('Your coordinates are sent only to OpenStreetMap to find the city name. They are not stored or shared with other users.')}</p>
        </div>

        {status ? (
          <p role={status.type === 'error' ? 'alert' : 'status'} className={`mt-4 rounded-2xl border px-4 py-2.5 text-sm font-semibold ${status.type === 'error' ? 'border-red-200 bg-red-50 text-red-800' : status.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
            {translateStatus(t, status.message)}
          </p>
        ) : null}

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            ref={allowRef}
            type="button"
            onClick={onAllow}
            disabled={loading}
            className="flex-1 rounded-2xl bg-red-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-60"
          >
            {loading ? t('Finding your location…') : t('Use my location')}
          </button>
          <button
            type="button"
            onClick={onDecline}
            className="rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
          >
            {t('Not now')}
          </button>
        </div>
      </div>
    </div>
  )
}
