import { REQUEST_STATUS_LABELS } from '../../data/chatbotContent.js'
import { useT } from '../../lib/i18n.js'
import CardShell from './CardShell.jsx'
import { primaryButton } from './styles.js'

const STATUS_CLASS = {
  PENDING: 'bg-amber-100 text-amber-900',
  ACCEPTED: 'bg-emerald-100 text-emerald-800',
}

// The signed-in user's own sent requests, straight from AuthContext's
// `requests` (reloaded whenever an alert about a request arrives).
export default function StatusCard({ user, requests, onNavigate, onClose }) {
  const t = useT()
  const sent = user ? requests.filter((r) => r.requester_id === user.id).slice(0, 5) : []
  const label = (status) => (REQUEST_STATUS_LABELS[status] ? t(REQUEST_STATUS_LABELS[status]) : status)

  return (
    <CardShell title={t('Your requests')} closeLabel={t('Close request status')} onClose={onClose}>
      {!user ? (
        <p className="text-sm text-slate-700">{t('Please sign in to see your requests.')}</p>
      ) : sent.length === 0 ? (
        <p className="text-sm text-slate-700">{t('You haven’t sent any requests yet.')}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {sent.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span className="min-w-0 truncate text-slate-800">
                {r.blood_group} · {r.donor_name || t('Donor')} · {r.hospital_name}
              </span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[r.status] || 'bg-slate-100 text-slate-700'}`}>
                {label(r.status)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => onNavigate(user ? '/dashboard' : '/login')} className={primaryButton}>
        {user ? t('Open Dashboard') : t('Sign in')}
      </button>
    </CardShell>
  )
}
