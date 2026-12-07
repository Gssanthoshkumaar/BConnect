import { useRef, useState } from 'react'
import { Droplet } from 'lucide-react'
import { useT } from '../../lib/i18n.js'
import { friendlyError } from '../../lib/utils.js'
import { errorClass, linkButton, noteClass, primaryButton, secondaryButton } from './styles.js'

// The one card before anything is sent: what the donors will see, how many
// will be asked, and Send / Cancel. No phone number or case note is included;
// contact details are shared only after a donor accepts.
export default function ConfirmCard({ m, active, onSend, onCancel, onChooseMyself }) {
  const t = useT()
  const [sending, setSending] = useState(false)
  // An English message, translated when shown.
  const [error, setError] = useState('')
  const busyRef = useRef(false)
  const { form } = m
  const open = m.status === 'open' && active

  const send = async () => {
    if (busyRef.current) return
    busyRef.current = true
    setSending(true)
    setError('')
    try {
      await onSend(m.id, form)
    } catch (err) {
      setError(friendlyError(err, 'Please try again later.'))
    } finally {
      busyRef.current = false
      setSending(false)
    }
  }

  const rows = [
    [t('Blood group'), form.bloodGroup],
    [t('City'), form.city],
    [t('Hospital'), form.hospitalName],
    [t('Units'), form.units],
    [t('Needed'), t(form.urgency)],
  ]

  return (
    <div role="group" aria-label={t('Check your request')} className="max-w-[92%] space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <Droplet size={16} className="text-red-600" fill="currentColor" aria-hidden="true" />
        {t('Check your request')}
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-slate-600">{label}</dt>
            <dd className="min-w-0 font-medium text-slate-900 [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      {open ? (
        <>
          <p className={noteClass}>{t('I’ll send it to the {count} best-matching donors. Your phone number stays private until a donor accepts.', { count: m.count })}</p>
          {error && <p role="alert" className={errorClass}>{t(error)}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={send} disabled={sending} className={primaryButton}>{sending ? t('Sending…') : t('Send request')}</button>
            <button type="button" onClick={() => onCancel(m.id)} disabled={sending} className={secondaryButton}>{t('Cancel')}</button>
          </div>
          <button type="button" onClick={onChooseMyself} className={linkButton}>{t('Choose donors myself')}</button>
        </>
      ) : (
        <p className={noteClass}>{m.status === 'sent' ? t('Sent.') : m.status === 'cancelled' ? t('Not sent.') : t('This request was not sent.')}</p>
      )}
    </div>
  )
}
