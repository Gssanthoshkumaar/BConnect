import { Languages } from 'lucide-react'
import { useLanguage } from '../lib/i18n.js'

// One tap switches between English and Tamil. The button names the language
// it switches TO, written in that language, so a reader of either can find it.
export default function LanguageSwitch({ className = '', compact = false }) {
  const { language, setLanguage } = useLanguage()
  const next = language === 'ta' ? { code: 'en', label: 'English', short: 'EN' } : { code: 'ta', label: 'தமிழ்', short: 'த' }
  return (
    <button
      type="button"
      onClick={() => setLanguage(next.code)}
      className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 ${className}`}
    >
      <Languages size={17} aria-hidden="true" />
      {/* Phones get a short label so the header fits a 360px screen. */}
      <span lang={next.code} className={compact ? 'hidden sm:inline' : undefined}>{next.label}</span>
      {compact ? <span lang={next.code} aria-hidden="true" className="sm:hidden">{next.short}</span> : null}
      {compact ? <span lang={next.code} className="sr-only sm:hidden">{next.label}</span> : null}
      <span className="sr-only" lang="en"> (change language)</span>
    </button>
  )
}
