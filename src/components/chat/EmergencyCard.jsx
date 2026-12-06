import { useEffect, useId, useRef, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { BLOOD_GROUPS, friendlyError } from '../../lib/utils.js'
import { useT } from '../../lib/i18n.js'
import { CITY_MAX, EMERGENCY_LIMITS, HOSPITAL_MAX, URGENCY_OPTIONS, checkEmergencyRequest } from '../../lib/chatbotApi.js'
import CardShell from './CardShell.jsx'
import { errorClass, fieldClass, labelClass, noteClass, primaryButton, secondaryButton } from './styles.js'

// No phone number or case note is asked for: donors see only the blood group,
// units, hospital, city and urgency until they accept, and contact details
// then come from get_donation_contacts.
export default function EmergencyCard({ initialCity = '', onSubmit, onClose, onLayout }) {
  const t = useT()
  const id = useId()
  // The city is filled in once, when the card opens; clearing it stays cleared.
  const [form, setForm] = useState(() => ({
    bloodGroup: '',
    city: initialCity,
    hospitalName: '',
    units: '1',
    urgency: URGENCY_OPTIONS[0],
  }))
  const [step, setStep] = useState('form')
  // English keys, translated when shown. `field` names the input in error.
  const [error, setError] = useState({ field: '', text: '' })
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const errorId = `${id}-error`
  const fieldIds = {
    bloodGroup: `${id}-group-${BLOOD_GROUPS[0]}`,
    city: `${id}-city`,
    hospitalName: `${id}-hospital`,
    units: `${id}-units`,
    urgency: `${id}-urgency`,
  }
  const invalid = (field) => (error.field === field ? { 'aria-invalid': true, 'aria-describedby': errorId } : {})

  useEffect(() => {
    onLayout?.()
  }, [step, error, onLayout])

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const review = (e) => {
    e.preventDefault()
    const problem = checkEmergencyRequest(form)
    if (problem) {
      setError({ field: problem.field, text: problem.message })
      document.getElementById(fieldIds[problem.field])?.focus()
      return
    }
    setError({ field: '', text: '' })
    setStep('confirm')
  }

  const confirm = async () => {
    if (submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    setError({ field: '', text: '' })
    try {
      await onSubmit(form)
    } catch (err) {
      setError({ field: '', text: friendlyError(err, 'Could not send the request. Please try again.') })
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  const errorMessage = error.text ? (
    <p id={errorId} role="alert" className={errorClass}>{t(error.text, EMERGENCY_LIMITS)}</p>
  ) : null

  return (
    <CardShell title={t('Emergency blood request')} closeLabel={t('Close emergency request')} onClose={onClose}>

      {step === 'form' ? (
        <form onSubmit={review} noValidate className="space-y-3">
          <fieldset aria-describedby={error.field === 'bloodGroup' ? errorId : undefined}>
            <legend className={labelClass}>{t('Patient blood group')}</legend>
            <div className="grid grid-cols-4 gap-1.5">
              {BLOOD_GROUPS.map((bg) => (
                <button
                  key={bg}
                  id={`${id}-group-${bg}`}
                  type="button"
                  aria-pressed={form.bloodGroup === bg}
                  onClick={() => setForm((f) => ({ ...f, bloodGroup: bg }))}
                  className={`min-h-11 rounded-lg border text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1 ${
                    form.bloodGroup === bg
                      ? 'border-red-600 bg-red-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-red-300'
                  }`}
                >
                  {bg}
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor={fieldIds.city} className={labelClass}>{t('City or district')}</label>
            <input id={fieldIds.city} type="text" maxLength={CITY_MAX} placeholder={t('City or district (e.g. Chennai)')} value={form.city} onChange={set('city')} {...invalid('city')} className={fieldClass} />
          </div>
          <div>
            <label htmlFor={fieldIds.hospitalName} className={labelClass}>{t('Hospital')}</label>
            <input id={fieldIds.hospitalName} type="text" maxLength={HOSPITAL_MAX} placeholder={t('Hospital name')} value={form.hospitalName} onChange={set('hospitalName')} {...invalid('hospitalName')} className={fieldClass} />
          </div>
          <div className="grid grid-cols-[5rem_1fr] gap-2.5">
            <div>
              <label htmlFor={fieldIds.units} className={labelClass}>{t('Units')}</label>
              <input id={fieldIds.units} type="number" inputMode="numeric" min="1" max="10" placeholder={t('Units (1-10)')} value={form.units} onChange={set('units')} {...invalid('units')} className={fieldClass} />
            </div>
            <div className="min-w-0">
              <label htmlFor={fieldIds.urgency} className={labelClass}>{t('Urgency')}</label>
              <select id={fieldIds.urgency} value={form.urgency} onChange={set('urgency')} {...invalid('urgency')} className={fieldClass}>
                {/* The value stays English: the donor's note and the deadline depend on it. */}
                {URGENCY_OPTIONS.map((u) => (
                  <option key={u} value={u}>{t(u)}</option>
                ))}
              </select>
            </div>
          </div>
          <p className={`flex items-start gap-1.5 ${noteClass}`}>
            <ShieldCheck size={14} className="mt-px shrink-0 text-emerald-700" aria-hidden="true" />
            {t('Donors see only these details. You and the donor see each other’s phone number after they accept.')}
          </p>
          {errorMessage}
          <button type="submit" className={primaryButton}>{t('Review request')}</button>
        </form>
      ) : (
        <div className="space-y-3 text-sm">
          <dl className="space-y-0.5 text-slate-700">
            {[
              ['group', t('Blood group:'), form.bloodGroup],
              ['city', t('City:'), form.city.trim()],
              ['hospital', t('Hospital:'), form.hospitalName.trim()],
              ['units', t('Units:'), form.units],
              ['urgency', t('Urgency:'), t(form.urgency)],
            ].map(([key, term, value]) => (
              <div key={key} className="flex gap-1">
                <dt className="font-medium text-slate-900">{term}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p className={`flex items-center gap-1.5 ${noteClass}`}>
            <ShieldCheck size={14} className="shrink-0 text-emerald-700" aria-hidden="true" />
            {t('Contact details stay private until a donor accepts.')}
          </p>
          {errorMessage}
          <div className="flex gap-2">
            <button type="button" onClick={() => setStep('form')} disabled={submitting} className={`${secondaryButton} flex-1`}>
              {t('Edit')}
            </button>
            <button type="button" disabled={submitting} onClick={confirm} className={`${primaryButton} flex-[2]`}>
              {submitting ? t('Sending…') : t('Send request')}
            </button>
          </div>
        </div>
      )}
    </CardShell>
  )
}
