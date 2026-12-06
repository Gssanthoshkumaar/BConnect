import { useT } from '../lib/i18n.js'

export default function Toast({ message, type = 'info', onDismiss }) {
  const t = useT()
  if (!message) return null

  const styles = {
    info: 'border-slate-200 bg-white text-slate-800',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    error: 'border-red-200 bg-red-50 text-red-800',
    warning: 'border-amber-200 bg-amber-50 text-amber-900',
  }
  const isUrgent = type === 'error' || type === 'warning'

  return (
    <div
      role={isUrgent ? 'alert' : 'status'}
      aria-live={isUrgent ? 'assertive' : 'polite'}
      className={`fixed inset-x-4 top-4 z-[70] mx-auto max-w-sm rounded-2xl border px-4 py-3 shadow-lg backdrop-blur sm:left-auto sm:right-4 sm:mx-0 ${styles[type] || styles.info}`}
    >
      <div className="flex items-start gap-3">
        <p className="flex-1 text-sm font-medium">{message}</p>
        {onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={t('Dismiss message')}
            className="-my-2.5 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-lg font-semibold leading-none opacity-70 transition hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
          >
            ×
          </button>
        ) : null}
      </div>
    </div>
  )
}
