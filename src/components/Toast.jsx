export default function Toast({ message, type = 'info', onDismiss }) {
  if (!message) return null

  const styles = {
    info: 'border-slate-200 bg-white text-slate-700',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    error: 'border-red-200 bg-red-50 text-red-700',
    warning: 'border-amber-200 bg-amber-50 text-amber-700',
  }

  return (
    <div className={`fixed right-4 top-4 z-50 max-w-sm rounded-2xl border px-4 py-3 shadow-lg backdrop-blur ${styles[type]}`}>
      <div className="flex items-start gap-3">
        <p className="flex-1 text-sm font-medium">{message}</p>
        {onDismiss ? (
          <button type="button" onClick={onDismiss} className="text-sm font-semibold opacity-70 transition hover:opacity-100">
            ×
          </button>
        ) : null}
      </div>
    </div>
  )
}