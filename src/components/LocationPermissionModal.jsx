import { AlertCircle, MapPin, ShieldCheck, X, Ambulance } from 'lucide-react'

export default function LocationPermissionModal({ open, onAllow, onDecline, onClose, loading, status, error }) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 px-4 py-6 backdrop-blur-sm animate-[fadeIn_200ms_ease-out]">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-600 text-white shadow-sm">
              <MapPin size={22} />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.28em] text-red-600">Location Permission</p>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">Allow Location Access</h2>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-full border border-slate-200 p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition">
            <X size={18} />
          </button>
        </div>

        <p className="mt-4 text-xs sm:text-sm leading-relaxed text-slate-600">
          B Connect uses your location to connect you with nearby blood donors during emergencies.
        </p>

        <div className="mt-5 space-y-2.5 text-xs sm:text-sm">
          <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-100 text-red-600 shrink-0">
              <MapPin size={16} />
            </div>
            <div>
              <p className="font-bold text-slate-900">📍 Find nearby donors</p>
              <p className="text-slate-500 text-[11px] sm:text-xs">Locate verified donors within your immediate vicinity.</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-100 text-red-600 shrink-0">
              <Ambulance size={16} />
            </div>
            <div>
              <p className="font-bold text-slate-900">🚑 Emergency matching</p>
              <p className="text-slate-500 text-[11px] sm:text-xs">Prioritize urgent blood requests based on real GPS proximity.</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-100 text-red-600 shrink-0">
              <ShieldCheck size={16} />
            </div>
            <div>
              <p className="font-bold text-slate-900">🔒 Your exact location remains private</p>
              <p className="text-slate-500 text-[11px] sm:text-xs">Coordinates are used solely for distance math and are never published.</p>
            </div>
          </div>
        </div>

        {status && (
          <div className={`mt-4 rounded-2xl border px-4 py-2.5 text-xs font-semibold ${status.type === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
            {status.message}
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
            {error}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onAllow}
            disabled={loading}
            className="flex-1 rounded-2xl bg-red-600 px-4 py-3 text-xs sm:text-sm font-bold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-60"
          >
            {loading ? 'Finding your location...' : '📍 Allow Location Access'}
          </button>
          <button
            type="button"
            onClick={onDecline}
            className="rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs sm:text-sm font-bold text-slate-700 transition hover:bg-slate-50"
          >
            Not Now
          </button>
        </div>
      </div>
    </div>
  )
}

