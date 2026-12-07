import { ArrowRight, Bell, Droplet, Search, Settings, UserRound } from 'lucide-react'
import { useT } from '../../lib/i18n.js'
import { NAV_TARGETS } from '../../data/chatbotContent.js'

const PAGE_ICONS = {
  '/find-blood': Search,
  '/request-blood': Droplet,
  '/notifications': Bell,
  '/profile': UserRound,
  '/settings': Settings,
}

// A how-to for a page of the site, shown as a small picture of the steps with
// a button to that page: the chat stays text unless the person needs to go
// somewhere. Steps are the sentences of the (translated) answer.
export default function GuideCard({ text, go, onGo }) {
  const t = useT()
  const page = Object.values(NAV_TARGETS).find((target) => target.path === go)?.page || ''
  const Icon = PAGE_ICONS[go] || ArrowRight
  const steps = t(text).split(/(?<=[.!?।])\s+/u).filter(Boolean)
  return (
    <div className="max-w-[92%] overflow-hidden rounded-xl border border-slate-200 bg-white">
      <p className="flex items-center gap-2 bg-red-600 px-3 py-2 text-sm font-semibold text-white">
        <Icon size={16} aria-hidden="true" />
        {page ? t(page) : t('How it works')}
      </p>
      <ol className="space-y-2 px-3 py-2.5 text-sm text-slate-800">
        {steps.map((step, index) => (
          <li key={index} className="flex gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-50 text-xs font-bold text-red-700" aria-hidden="true">{index + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <div className="border-t border-slate-100 px-3 py-2">
        <button type="button" onClick={() => onGo(go)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-semibold text-red-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600">
          {t('Take me there')}
          <ArrowRight size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
