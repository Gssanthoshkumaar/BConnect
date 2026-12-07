import { useContext, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, ShieldAlert, X } from 'lucide-react'
import { AuthContext } from '../lib/auth.js'
import { useT } from '../lib/i18n.js'
import { buildRequiredAt } from '../lib/validation.js'
import { newIdempotencyKey } from '../lib/pilotApi.js'
import { NOTE_LIMIT, sendDonationRequest } from '../lib/p2pApi.js'
import { BLOOD_GROUPS, friendlyError, todayInIndia } from '../lib/utils.js'
import { CITIES_AND_HOSPITALS } from '../data/hospitals.js'

const OTHER = 'Other'
// The database accepts a city of 2 to 80 characters.
const CITY_LIMIT = 80
const CITY_NAMES = Object.keys(CITIES_AND_HOSPITALS).sort()
const MAX_AHEAD_MS = 30 * 86400000
// Past this many donors, names and results are summed up instead of listed.
const LIST_NAMES = 4
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:border-red-500 focus:ring-2 focus:ring-red-100 aria-[invalid=true]:border-red-600 disabled:bg-slate-50 disabled:text-slate-500'
const selectClass = 'w-full rounded-lg border border-slate-300 bg-white px-2 py-3 text-center text-sm font-semibold text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100'
const labelClass = 'block text-sm font-semibold text-slate-800'

/**
 * Ask one donor, or many at once, for blood. Each donor gets their own
 * request, sent one after another, and each keeps one idempotency key for as
 * long as the dialog is open, so pressing "Try again" never sends twice.
 */
export default function RequestDonorDialog({ open, onClose, donors = [], initialBloodGroup = '', initialCity = '', onSent }) {
  if (!open || !donors.length) return null
  return <DialogPanel onClose={onClose} donors={donors} initialBloodGroup={initialBloodGroup} initialCity={initialCity} onSent={onSent} />
}

function startingForm(bloodGroup, city) {
  // Donor and profile cities are free text. A city we list hospitals for is
  // preselected; any other city in India goes into the "Other city" field so
  // it is never silently dropped.
  const typed = String(city || '').trim()
  const knownCity = CITY_NAMES.find((name) => name.toLowerCase() === typed.toLowerCase()) || ''
  const otherCity = !knownCity && typed.length > 0
  return {
    blood_group: BLOOD_GROUPS.includes(bloodGroup) ? bloodGroup : '',
    units: '1',
    city: otherCity ? OTHER : knownCity,
    custom_city: otherCity ? typed.slice(0, CITY_LIMIT) : '',
    hospital_name: otherCity ? OTHER : '',
    custom_hospital_name: '',
    required_date: '',
    required_time_hour: '12',
    required_time_minute: '00',
    required_time_period: 'PM',
    message: '',
  }
}

function validate(form, now = Date.now()) {
  const errors = {}
  const units = Number(form.units)
  const hospital = (form.hospital_name === OTHER ? form.custom_hospital_name : form.hospital_name).trim()
  const city = (form.city === OTHER ? form.custom_city : form.city).trim()
  if (!BLOOD_GROUPS.includes(form.blood_group)) errors.blood_group = 'Choose the blood group needed.'
  if (!Number.isInteger(units) || units < 1 || units > 10) errors.units = 'Choose 1 to 10 units.'
  if (!form.city) errors.city = 'Choose the city of the hospital.'
  else if (city.length < 2 || city.length > CITY_LIMIT) errors.city = 'Enter the city of the hospital (2 to 80 characters).'
  if (hospital.length < 2 || hospital.length > 160) errors.hospital_name = 'Enter the hospital or blood bank where the donation will happen'
  const neededBy = buildRequiredAt(form)
  if (!form.required_date) errors.required_date = 'Choose the date.'
  // Today with the default 12:00 PM, chosen in the afternoon, is already past.
  else if (neededBy && new Date(neededBy).getTime() <= now) errors.required_date = 'That time has already passed. Choose a later time.'
  else if (!neededBy || new Date(neededBy).getTime() > now + MAX_AHEAD_MS) errors.required_date = 'Choose a time in the next 30 days'
  if (form.message.length > NOTE_LIMIT) errors.message = 'Keep the message under 500 characters'
  return { errors, hospital, city, neededBy }
}

function DialogPanel({ onClose, donors, initialBloodGroup, initialCity, onSent }) {
  const t = useT()
  const { refreshRequests } = useContext(AuthContext)
  const id = useId()
  const titleId = `${id}-title`
  const panelRef = useRef(null)
  const firstFieldRef = useRef(null)
  const statusRef = useRef(null)
  const onCloseRef = useRef(onClose)
  const keysRef = useRef({})
  const mountedRef = useRef(true)
  const [form, setForm] = useState(() => startingForm(initialBloodGroup, initialCity))
  const [errors, setErrors] = useState({})
  const [summary, setSummary] = useState(null)
  const [results, setResults] = useState({})
  const [sending, setSending] = useState(false)
  const [progress, setProgress] = useState(0)
  const [dateRange] = useState(() => ({ min: todayInIndia(), max: todayInIndia(new Date(Date.now() + MAX_AHEAD_MS)) }))

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    mountedRef.current = true
    const opener = document.activeElement
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    firstFieldRef.current?.focus()
    const handleKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current?.()
        return
      }
      if (event.key !== 'Tab' || !panelRef.current) return
      const focusable = [...panelRef.current.querySelectorAll(FOCUSABLE)]
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const inside = panelRef.current.contains(document.activeElement)
      if (event.shiftKey && (document.activeElement === first || !inside)) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && (document.activeElement === last || !inside)) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', handleKey)
    return () => {
      mountedRef.current = false
      document.removeEventListener('keydown', handleKey)
      document.body.style.overflow = overflow
      if (opener && opener !== document.body && opener.isConnected) opener.focus?.()
    }
  }, [])

  const allSent = donors.every((donor) => results[donor.id]?.ok)
  const anyResult = Object.keys(results).length > 0

  useEffect(() => {
    if (anyResult && !sending) statusRef.current?.focus()
  }, [anyResult, sending, allSent])

  const handleChange = (event) => {
    const { name, value } = event.target
    const field = name === 'custom_hospital_name' ? 'hospital_name' : name === 'custom_city' ? 'city' : name
    setErrors((current) => ({ ...current, [field]: undefined }))
    // A city outside the list has no hospitals to pick from, so the hospital
    // is typed too.
    if (name === 'city') setForm((current) => ({ ...current, city: value, hospital_name: value === OTHER ? OTHER : '', custom_hospital_name: '' }))
    else setForm((current) => ({ ...current, [name]: value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (sending) return
    const { errors: found, hospital, city, neededBy } = validate(form)
    const invalid = Object.keys(found)
    if (invalid.length) {
      setErrors(found)
      setSummary(invalid.length > 1
        ? { text: 'Please fix the {count} highlighted fields.', vars: { count: invalid.length } }
        : { text: 'Please fix the highlighted field: {error}', vars: { error: found[invalid[0]] } })
      const target = invalid[0] === 'hospital_name' && form.hospital_name === OTHER ? 'custom_hospital_name'
        : invalid[0] === 'city' && form.city === OTHER ? 'custom_city'
          : invalid[0]
      event.currentTarget.elements.namedItem(target)?.focus?.()
      return
    }
    setErrors({})
    setSummary(null)
    setSending(true)
    setProgress(0)
    const next = { ...results }
    const sentIds = []
    let done = 0
    for (const donor of donors) {
      if (mountedRef.current) setProgress(++done)
      if (next[donor.id]?.ok) continue
      keysRef.current[donor.id] ||= newIdempotencyKey()
      try {
        await sendDonationRequest({
          donorId: donor.id,
          bloodGroup: form.blood_group,
          units: Number(form.units),
          hospitalName: hospital,
          city,
          neededBy,
          message: form.message.trim(),
          idempotencyKey: keysRef.current[donor.id],
        })
        next[donor.id] = { ok: true }
        sentIds.push(donor.id)
      } catch (err) {
        next[donor.id] = { ok: false, error: friendlyError(err, 'The request could not be sent. Try again.') }
      }
      if (mountedRef.current) setResults({ ...next })
    }
    if (sentIds.length) {
      refreshRequests?.()
      onSent?.(sentIds)
    }
    if (mountedRef.current) setSending(false)
  }

  const describedBy = (name, extra) => [extra, errors[name] ? `${id}-${name}-error` : null].filter(Boolean).join(' ') || undefined
  // aria-hidden keeps the message out of the label's name; aria-describedby still announces it.
  const fieldError = (name) => (errors[name] ? <span id={`${id}-${name}-error`} aria-hidden="true" className="block text-xs font-semibold text-red-700">{t(errors[name])}</span> : null)
  const hospitals = CITIES_AND_HOSPITALS[form.city] || []
  const single = donors.length === 1
  const many = donors.length > LIST_NAMES
  const names = donors.slice(0, LIST_NAMES).map((donor) => donor.name).join(', ')
  const pendingCount = donors.filter((donor) => !results[donor.id]?.ok).length

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/70 sm:items-center sm:px-4 sm:py-6" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.() }}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[100dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-h-[92vh] sm:max-w-xl sm:rounded-3xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={titleId} className="text-xl font-bold text-slate-900 [overflow-wrap:anywhere]">
              {single ? t('Ask {name} for blood', { name: donors[0].name }) : t('Ask {count} donors for blood', { count: donors.length })}
            </h2>
            {!single ? <p className="mt-1 text-sm text-slate-600">{many ? t('To: {names} and {count} more', { names, count: donors.length - LIST_NAMES }) : t('To: {names}', { names })}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label={t('Close')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <p className="mt-4 flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <ShieldAlert size={18} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{t('Donate only at a licensed blood bank or hospital. Never pay or accept money for blood.')}</span>
        </p>

        {allSent ? (
          <div className="mt-5 space-y-4">
            <div ref={statusRef} tabIndex={-1} role="status" className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 focus:outline-none">
              {many ? (
                <p className="flex gap-2">
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>{t('Requests sent to {count} donors. You will get an alert as each one answers.', { count: donors.length })}</span>
                </p>
              ) : donors.map((donor) => (
                <p key={donor.id} className="flex gap-2">
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>{t('Request sent to {name}. You will get an alert when they answer.', { name: donor.name })}</span>
                </p>
              ))}
            </div>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Link to="/notifications" className="flex min-h-[44px] flex-1 items-center justify-center rounded-lg bg-red-600 px-4 py-3 text-sm font-semibold text-white hover:bg-red-700">{t('Open alerts')}</Link>
              <button type="button" onClick={onClose} className="min-h-[44px] rounded-lg border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50">{t('Done')}</button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor={`${id}-blood_group`} className={labelClass}>{t('Blood group needed')}</label>
                <select ref={firstFieldRef} id={`${id}-blood_group`} name="blood_group" value={form.blood_group} onChange={handleChange} required aria-invalid={Boolean(errors.blood_group)} aria-describedby={describedBy('blood_group')} className={inputClass}>
                  <option value="">{t('Choose')}</option>
                  {BLOOD_GROUPS.map((group) => <option key={group} value={group}>{group}</option>)}
                </select>
                {fieldError('blood_group')}
              </div>
              <div className="space-y-1.5">
                <label htmlFor={`${id}-units`} className={labelClass}>{t('Units (1–10)')}</label>
                <input type="number" id={`${id}-units`} name="units" inputMode="numeric" min="1" max="10" step="1" value={form.units} onChange={handleChange} required aria-invalid={Boolean(errors.units)} aria-describedby={describedBy('units')} className={inputClass} />
                {fieldError('units')}
              </div>

              <div className="space-y-1.5">
                <label htmlFor={`${id}-city`} className={labelClass}>{t('City')}</label>
                <select id={`${id}-city`} name="city" value={form.city} onChange={handleChange} required aria-invalid={Boolean(errors.city) && form.city !== OTHER} aria-describedby={form.city !== OTHER ? describedBy('city') : undefined} className={inputClass}>
                  <option value="">{t('Select the city')}</option>
                  {CITY_NAMES.map((city) => <option key={city} value={city}>{city}</option>)}
                  <option value={OTHER}>{t('Other city / type manually')}</option>
                </select>
                {form.city !== OTHER ? fieldError('city') : null}
              </div>
              {form.city === OTHER ? (
                <div className="space-y-1.5">
                  <label htmlFor={`${id}-custom_city`} className={labelClass}>{t('City name')}</label>
                  <input id={`${id}-custom_city`} name="custom_city" value={form.custom_city} onChange={handleChange} maxLength={CITY_LIMIT} autoComplete="address-level2" required aria-invalid={Boolean(errors.city)} aria-describedby={describedBy('city')} className={inputClass} />
                  {fieldError('city')}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label htmlFor={`${id}-hospital_name`} className={labelClass}>{t('Hospital / blood bank')}</label>
                  <select id={`${id}-hospital_name`} name="hospital_name" value={form.hospital_name} onChange={handleChange} disabled={!form.city} required aria-invalid={Boolean(errors.hospital_name) && form.hospital_name !== OTHER} aria-describedby={form.hospital_name !== OTHER ? describedBy('hospital_name') : undefined} className={inputClass}>
                    <option value="">{form.city ? t('Select a hospital or blood bank') : t('Choose a city first')}</option>
                    {hospitals.map((hospital) => <option key={hospital} value={hospital}>{hospital}</option>)}
                    <option value={OTHER}>{t('Other / type manually')}</option>
                  </select>
                  {form.hospital_name !== OTHER ? fieldError('hospital_name') : null}
                </div>
              )}
              {form.hospital_name === OTHER ? (
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor={`${id}-custom_hospital_name`} className={labelClass}>{t('Hospital or blood bank name')}</label>
                  <input id={`${id}-custom_hospital_name`} name="custom_hospital_name" value={form.custom_hospital_name} onChange={handleChange} maxLength={160} required aria-invalid={Boolean(errors.hospital_name)} aria-describedby={describedBy('hospital_name')} className={inputClass} />
                  {fieldError('hospital_name')}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label htmlFor={`${id}-required_date`} className={labelClass}>{t('Date needed')}</label>
                <input type="date" id={`${id}-required_date`} name="required_date" min={dateRange.min} max={dateRange.max} value={form.required_date} onChange={handleChange} required aria-invalid={Boolean(errors.required_date)} aria-describedby={describedBy('required_date')} className={inputClass} />
                {fieldError('required_date')}
              </div>
              <div className="space-y-1.5">
                <span className={labelClass} id={`${id}-time`}>{t('Time (India)')}</span>
                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2" role="group" aria-labelledby={`${id}-time`}>
                  <select name="required_time_hour" aria-label={t('Hour')} value={form.required_time_hour} onChange={handleChange} className={selectClass}>
                    {['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map((hour) => <option key={hour} value={hour}>{hour}</option>)}
                  </select>
                  <span className="font-bold text-slate-500" aria-hidden="true">:</span>
                  <select name="required_time_minute" aria-label={t('Minute')} value={form.required_time_minute} onChange={handleChange} className={selectClass}>
                    {['00', '15', '30', '45'].map((minute) => <option key={minute} value={minute}>{minute}</option>)}
                  </select>
                  <div className="flex h-[46px] overflow-hidden rounded-lg border border-slate-300" role="radiogroup" aria-label={t('AM or PM')}>
                    {['AM', 'PM'].map((period) => {
                      const selected = form.required_time_period === period
                      return (
                        <button
                          key={period}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => handleChange({ target: { name: 'required_time_period', value: period } })}
                          className={`w-12 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-400 ${selected ? 'bg-red-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                        >
                          {period}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="block space-y-1.5">
              <label htmlFor={`${id}-message`} className={labelClass}>{t('Message (optional)')}</label>
              <textarea id={`${id}-message`} name="message" rows="3" maxLength={NOTE_LIMIT} value={form.message} onChange={handleChange} aria-invalid={Boolean(errors.message)} aria-describedby={describedBy('message', `${id}-count`)} placeholder={t('For example, the patient’s ward or the best time to reach you. No medical records.')} className={inputClass} />
              <span id={`${id}-count`} className="block text-right text-xs text-slate-600">{t('{count} of {limit} characters', { count: form.message.length, limit: NOTE_LIMIT })}</span>
              {fieldError('message')}
            </div>

            {summary ? (
              <p role="alert" className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                <AlertTriangle size={18} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
                <span>{t(summary.text, summary.vars.error ? { error: t(summary.vars.error) } : summary.vars)}</span>
              </p>
            ) : null}

            {anyResult ? (
              <div ref={statusRef} tabIndex={-1} role={sending ? 'status' : 'alert'} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm focus:outline-none">
                {many && donors.some((donor) => results[donor.id]?.ok) ? (
                  <p className="flex gap-2 text-emerald-900">
                    <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
                    <span>{t('Requests sent to {count} donors. You will get an alert as each one answers.', { count: donors.filter((donor) => results[donor.id]?.ok).length })}</span>
                  </p>
                ) : null}
                {donors.filter((donor) => results[donor.id] && !(many && results[donor.id].ok)).map((donor) => (
                  results[donor.id].ok ? (
                    <p key={donor.id} className="flex gap-2 text-emerald-900">
                      <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
                      <span>{t('Request sent to {name}. You will get an alert when they answer.', { name: donor.name })}</span>
                    </p>
                  ) : (
                    <p key={donor.id} className="flex gap-2 text-red-900">
                      <AlertTriangle size={18} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
                      <span>{t('Not sent to {name}: {reason}', { name: donor.name, reason: t(results[donor.id].error) })}</span>
                    </p>
                  )
                ))}
              </div>
            ) : null}

            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button type="button" onClick={onClose} className="min-h-[44px] rounded-lg border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50">{t('Cancel')}</button>
              <button type="submit" disabled={sending} className="min-h-[44px] rounded-lg bg-red-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-700">
                {sending ? (single ? t('Sending…') : t('Sending {done} of {total}…', { done: progress, total: donors.length })) : anyResult ? t('Try again') : pendingCount === 1 ? t('Send request') : t('Send {count} requests', { count: pendingCount })}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
