import { Phone, Siren, Stethoscope } from 'lucide-react'
import { useT } from '../../lib/i18n.js'
import { SAFETY_TEXT } from '../../data/chatbotContent.js'

const callLink =
  'inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2'

// Health and danger, said plainly with the numbers to call. Shown under any
// answer the assistant (or the server) marks as a health risk.
export default function SafetyCard({ level }) {
  const t = useT()
  const emergency = level === 'emergency'
  const Icon = emergency ? Siren : Stethoscope
  return (
    <div
      role="note"
      aria-label={emergency ? t('Emergency') : t('Talk to a doctor')}
      className={`max-w-[92%] rounded-xl border p-3 text-sm ${emergency ? 'border-red-200 bg-red-50 text-red-950' : 'border-amber-200 bg-amber-50 text-amber-950'}`}
    >
      <p className="flex gap-2">
        <Icon size={18} className={`mt-0.5 shrink-0 ${emergency ? 'text-red-700' : 'text-amber-700'}`} aria-hidden="true" />
        <span>{t(emergency ? SAFETY_TEXT.emergency : SAFETY_TEXT.doctor)}</span>
      </p>
      <div className="mt-2.5 flex gap-2">
        <a href="tel:108" className={`${callLink} ${emergency ? 'bg-red-600 text-white hover:bg-red-700' : 'border border-amber-300 bg-white text-amber-950 hover:bg-amber-100'}`}>
          <Phone size={15} aria-hidden="true" /> {t('Call 108')}
        </a>
        <a href="tel:112" className={`${callLink} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`}>
          <Phone size={15} aria-hidden="true" /> {t('Call 112')}
        </a>
      </div>
    </div>
  )
}
