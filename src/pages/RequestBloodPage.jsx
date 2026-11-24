import { Fragment, useContext, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../lib/auth'
import { CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react'
import { buildRequiredAt, validateEmergencyRequest } from '../lib/validation.js'
import { createPilotRequest, newIdempotencyKey } from '../lib/pilotApi.js'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient.js'
import { BLOOD_GROUPS, formatDateTime, friendlyError, todayInIndia } from '../lib/utils.js'
import { CITIES_AND_HOSPITALS } from '../data/hospitals.js'
import { useT } from '../lib/i18n.js'

const OTHER = 'Other'

const initialState = {
  blood_group: 'O+',
  units: '1',
  hospital_name: '',
  city: '',
  custom_hospital_name: '',
  required_date: '',
  required_time_hour: '12',
  required_time_minute: '00',
  required_time_period: 'PM',
  emergency_level: 'HIGH',
  patient_name: '',
  additional_info: '',
}

const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:border-red-500 focus:ring-2 focus:ring-red-100 aria-[invalid=true]:border-red-600'

// Messages are kept in English with their values and translated when shown,
// so switching language also changes a message already on screen.
function translateMessage(t, text, vars) {
  if (!vars) return t(text)
  return t(text, Object.fromEntries(Object.entries(vars).map(([key, value]) => [key, typeof value === 'string' ? t(value) : value])))
}

// Puts elements (links) into the {slots} of a translated sentence, so each
// language can place them where its word order needs them.
function fillSlots(text, slots) {
  return text.split(/\{(\w+)\}/).map((part, index) => (index % 2 ? <Fragment key={index}>{slots[part]}</Fragment> : part))
}


export default function RequestBloodPage() {
  const { user, refreshRequests } = useContext(AuthContext)
  const t = useT()
  const [form, setForm] = useState(initialState)
  const [status, setStatus] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [loading, setLoading] = useState(false)
  const [organizations, setOrganizations] = useState([])
  const [orgState, setOrgState] = useState({ loading: isSupabaseConfigured, error: '' })
  const [organizationId, setOrganizationId] = useState('')
  const [consentAccepted, setConsentAccepted] = useState(false)
  const idempotencyKeyRef = useRef(newIdempotencyKey())
  const statusRef = useRef(null)

  const loadOrganizations = () => {
    if (!isSupabaseConfigured) return
    setOrgState({ loading: true, error: '' })
    supabase.from('pilot_organizations').select('id, display_name, city').eq('verification_status', 'VERIFIED').order('display_name')
      .then(({ data, error }) => {
        if (error) {
          setOrgState({ loading: false, error: 'Verified partners could not be loaded. Check your connection and retry.' })
          return
        }
        setOrganizations(data || [])
        if (data?.length === 1) setOrganizationId(data[0].id)
        setOrgState({ loading: false, error: '' })
      })
  }

  useEffect(loadOrganizations, [])

  useEffect(() => {
    if (status && status.type !== 'loading' && !status.focusField) statusRef.current?.focus()
  }, [status])

  const handleChange = (event) => {
    const { name, value } = event.target
    // Editing the form after a failed attempt starts a new logical request.
    idempotencyKeyRef.current = newIdempotencyKey()
    setFieldErrors((current) => ({ ...current, [name]: undefined }))
    if (name === 'city') {
      const firstHospital = CITIES_AND_HOSPITALS[value]?.[0] || OTHER
      setForm((current) => ({ ...current, city: value, hospital_name: firstHospital, custom_hospital_name: '' }))
    } else {
      setForm((current) => ({ ...current, [name]: value }))
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (loading) return
    const requiredAt = buildRequiredAt(form)
    const hospitalName = (form.hospital_name === OTHER ? form.custom_hospital_name : form.hospital_name).trim()
    const validation = validateEmergencyRequest({
      patientName: form.patient_name,
      bloodGroup: form.blood_group,
      units: Number(form.units),
      hospitalName,
      city: form.city,
      notes: form.additional_info,
      requiredAt,
    })
    if (!validation.valid) {
      const errors = validation.errors
      const nextErrors = {
        blood_group: errors.bloodGroup,
        units: errors.units,
        city: errors.city,
        hospital_name: errors.hospitalName,
        required_date: errors.requiredAt,
        patient_name: errors.patientName,
        additional_info: errors.notes,
      }
      setFieldErrors(nextErrors)
      const count = Object.values(nextErrors).filter(Boolean).length
      setStatus(count > 1
        ? { type: 'error', message: 'Please fix the {count} highlighted fields.', vars: { count }, focusField: true }
        : { type: 'error', message: 'Please fix the highlighted field: {error}', vars: { error: Object.values(errors)[0] }, focusField: true })
      // Move focus to the first invalid field (in form order) so it is visible and announced.
      const firstInvalid = Object.keys(nextErrors).find((key) => nextErrors[key])
      const target = firstInvalid === 'hospital_name' && form.hospital_name === OTHER ? 'custom_hospital_name' : firstInvalid
      requestAnimationFrame(() => event.target.elements?.namedItem?.(target)?.focus?.())
      return
    }
    if (!consentAccepted) {
      setStatus({ type: 'error', message: 'Confirm the pilot consent before submitting this request.' })
      return
    }
    if (!isSupabaseConfigured || !user) {
      setStatus({ type: 'error', message: 'The verified pilot is not connected in this environment. Contact the treating hospital directly for urgent help.' })
      return
    }
    if (!organizationId) {
      setStatus({ type: 'error', message: 'Choose the verified partner that should review this request.' })
      return
    }

    setLoading(true)
    setStatus({ type: 'loading', message: 'Submitting your request for verified coordinator review…' })

    try {
      const created = await createPilotRequest({
        organizationId,
        idempotencyKey: idempotencyKeyRef.current,
        request: {
          patient_name: form.patient_name.trim(),
          blood_group: form.blood_group,
          units: Number(form.units),
          hospital_name: hospitalName,
          city: form.city,
          required_by: requiredAt,
          emergency_level: form.emergency_level,
          additional_notes: form.additional_info.trim() || null,
        },
        userAgent: navigator.userAgent,
      })
      setStatus({
        type: 'success',
        message: 'Request submitted for verified coordinator review. Required by {when}.',
        vars: { when: formatDateTime(created?.required_by || requiredAt) },
        requestId: created?.id,
      })
      setForm(initialState)
      setFieldErrors({})
      setConsentAccepted(false)
      idempotencyKeyRef.current = newIdempotencyKey()
      refreshRequests?.()
    } catch (err) {
      console.error('Request submission failed:', err)
      setStatus({ type: 'error', message: 'Request could not be submitted. {reason}', vars: { reason: friendlyError(err, 'Please try again, or contact the hospital directly.') } })
    } finally {
      setLoading(false)
    }
  }

  const describedBy = (name) => (fieldErrors[name] ? `${name}-error` : undefined)
  // aria-hidden keeps the message out of the label's accessible name; it is
  // still announced as the field's description through aria-describedby.
  const fieldError = (name) => (fieldErrors[name] ? <span id={`${name}-error`} aria-hidden="true" className="block text-xs font-semibold text-red-700">{t(fieldErrors[name])}</span> : null)
  const hospitals = CITIES_AND_HOSPITALS[form.city] || []
  const noPartner = isSupabaseConfigured && !orgState.loading && !orgState.error && organizations.length === 0

  const label = 'block text-sm font-semibold text-slate-800'
  const select = 'w-full rounded-lg border border-slate-300 bg-white px-2 py-3 text-sm text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100'

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-slate-600">{t('Reviewed by a verified hospital')}</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{t('Request blood')}</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">{t('Share only what the hospital needs. Only you and the partner coordinator can see this request.')}</p>
      </section>

      {noPartner ? (
        <section role="alert" className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
          <AlertTriangle size={20} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold">{t('No verified partner is available yet')}</h2>
            <p className="mt-1">{t('Requests can only be reviewed by a verified hospital or blood-bank partner. For urgent help, contact the hospital directly or call 112.')}</p>
          </div>
        </section>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-8">
          <form onSubmit={handleSubmit} noValidate className="space-y-8" aria-describedby="request-form-status">
            <fieldset className="space-y-4">
              <legend className="mb-4"><SectionTitle number="1" title={t('Patient')} /></legend>
              <div className="grid gap-4 text-sm sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className={label}>{t('Blood group required')}</span>
                  <select name="blood_group" value={form.blood_group} onChange={handleChange} aria-invalid={Boolean(fieldErrors.blood_group)} aria-describedby={describedBy('blood_group')} className={inputClass}>
                    {BLOOD_GROUPS.map((grp) => <option key={grp} value={grp}>{grp}</option>)}
                  </select>
                  {fieldError('blood_group')}
                </label>

                <label className="space-y-1.5">
                  <span className={label}>{t('Units / bags required (1–10)')}</span>
                  <input type="number" name="units" inputMode="numeric" value={form.units} min="1" max="10" step="1" onChange={handleChange} required aria-invalid={Boolean(fieldErrors.units)} aria-describedby={describedBy('units')} className={inputClass} />
                  {fieldError('units')}
                </label>

                <label className="space-y-1.5">
                  <span className={label}>{t('Urgency level')}</span>
                  <select name="emergency_level" value={form.emergency_level} onChange={handleChange} className={inputClass}>
                    <option value="CRITICAL">{t('Critical: life-threatening, now')}</option>
                    <option value="HIGH">{t('High: urgent surgery')}</option>
                    <option value="MEDIUM">{t('Medium: within 24 hours')}</option>
                    <option value="LOW">{t('Low: scheduled transfusion')}</option>
                  </select>
                </label>

                <label className="space-y-1.5">
                  <span className={label}>{t('Patient reference')}</span>
                  <input name="patient_name" value={form.patient_name} onChange={handleChange} maxLength={80} placeholder={t('Initials, e.g. R.K.')} required aria-invalid={Boolean(fieldErrors.patient_name)} aria-describedby={describedBy('patient_name')} className={inputClass} />
                  {fieldError('patient_name')}
                </label>
              </div>
            </fieldset>

            <fieldset className="space-y-4">
              <legend className="mb-4"><SectionTitle number="2" title={t('Hospital')} /></legend>
              <div className="grid gap-4 text-sm sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className={label}>{t('City')}</span>
                  <select name="city" value={form.city} onChange={handleChange} required aria-invalid={Boolean(fieldErrors.city)} aria-describedby={describedBy('city')} className={inputClass}>
                    <option value="" disabled>{t('Select the city')}</option>
                    {Object.keys(CITIES_AND_HOSPITALS).sort().map((city) => <option key={city} value={city}>{city}</option>)}
                  </select>
                  {fieldError('city')}
                </label>

                <label className="space-y-1.5">
                  <span className={label}>{t('Hospital / blood bank')}</span>
                  <select name="hospital_name" value={form.hospital_name} onChange={handleChange} disabled={!form.city} aria-invalid={Boolean(fieldErrors.hospital_name) && form.hospital_name !== OTHER} aria-describedby={describedBy('hospital_name')} className={`${inputClass} disabled:bg-slate-50 disabled:text-slate-500`}>
                    <option value="" disabled>{form.city ? t('Select a hospital or blood bank') : t('Choose a city first')}</option>
                    {hospitals.map((hosp) => <option key={hosp} value={hosp}>{hosp}</option>)}
                    <option value={OTHER}>{t('Other / type manually')}</option>
                  </select>
                  {form.hospital_name !== OTHER ? fieldError('hospital_name') : null}
                </label>

                {form.hospital_name === OTHER && (
                  <label className="space-y-1.5 sm:col-span-2">
                    <span className={label}>{t('Hospital name')}</span>
                    <input name="custom_hospital_name" value={form.custom_hospital_name} onChange={handleChange} maxLength={160} placeholder={t('Enter the hospital or blood-bank name')} required aria-invalid={Boolean(fieldErrors.hospital_name)} aria-describedby={describedBy('hospital_name')} className={inputClass} />
                    {fieldError('hospital_name')}
                  </label>
                )}
              </div>
            </fieldset>

            <fieldset className="space-y-4">
              <legend className="mb-4"><SectionTitle number="3" title={t('Needed by')} /></legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-sm">
                  <span className={label}>{t('Date')}</span>
                  <input name="required_date" type="date" min={todayInIndia()} value={form.required_date} onChange={handleChange} required aria-invalid={Boolean(fieldErrors.required_date)} aria-describedby={describedBy('required_date')} className={inputClass} />
                  {fieldError('required_date')}
                </label>

                <div className="space-y-1.5">
                  <span className={label} id="time-label">{t('Time')}</span>
                  {/* Fixed grid so hour and minute never collapse; AM/PM is a two-button toggle. */}
                  <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2" role="group" aria-labelledby="time-label">
                    <select name="required_time_hour" aria-label={t('Hour')} value={form.required_time_hour} onChange={handleChange} className={`${select} text-center font-semibold`}>
                      {['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map((hr) => <option key={hr} value={hr}>{hr}</option>)}
                    </select>
                    <span className="font-bold text-slate-500" aria-hidden="true">:</span>
                    <select name="required_time_minute" aria-label={t('Minute')} value={form.required_time_minute} onChange={handleChange} className={`${select} text-center font-semibold`}>
                      {['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'].map((min) => <option key={min} value={min}>{min}</option>)}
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
            </fieldset>

            <fieldset className="space-y-4">
              <legend className="mb-4"><SectionTitle number="4" title={t('Partner and consent')} /></legend>
              <label className="block space-y-1.5 text-sm">
                <span className={label}>{t('Verified hospital or blood bank to review it')}</span>
                <select value={organizationId} onChange={(event) => setOrganizationId(event.target.value)} required={isSupabaseConfigured} disabled={orgState.loading || noPartner} className={`${inputClass} disabled:bg-slate-50`}>
                  <option value="">{orgState.loading ? t('Loading verified partners…') : noPartner ? t('No verified partner yet') : t('Select the verified partner')}</option>
                  {organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.display_name}{organization.city ? ` — ${organization.city}` : ''}</option>)}
                </select>
                {orgState.error ? (
                  <span role="alert" className="block text-xs font-semibold text-red-700">
                    {t(orgState.error)} <button type="button" onClick={loadOrganizations} className="underline">{t('Retry')}</button>
                  </span>
                ) : null}
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className={label}>{t('Notes for the coordinator (optional)')}</span>
                <textarea name="additional_info" value={form.additional_info} onChange={handleChange} rows="3" maxLength={500} aria-invalid={Boolean(fieldErrors.additional_info)} aria-describedby={`notes-count${fieldErrors.additional_info ? ' additional_info-error' : ''}`} placeholder={t('Non-medical details only, e.g. best time to reach the family. No phone numbers or medical records.')} className={inputClass} />
                <span id="notes-count" className="block text-right text-xs text-slate-600">{form.additional_info.length}/500</span>
                {fieldError('additional_info')}
              </label>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-700">
                <input type="checkbox" checked={consentAccepted} onChange={(event) => setConsentAccepted(event.target.checked)} className="mt-1 h-5 w-5 shrink-0 rounded border-slate-300 text-red-600 focus:ring-red-500" />
                <span>{t('I am authorised to make this request and agree that the selected hospital may review these details. I understand B Connect is not an emergency service.')} <Link to="/privacy" className="font-semibold text-red-700 underline">{t('Privacy notice')}</Link></span>
              </label>
            </fieldset>

            <div id="request-form-status" aria-live="polite">
              {status && (
                <div
                  ref={statusRef}
                  tabIndex={-1}
                  role={status.type === 'error' ? 'alert' : 'status'}
                  className={`flex items-start gap-2 rounded-xl p-4 text-sm focus:outline-none ${
                    status.type === 'success' ? 'border border-emerald-200 bg-emerald-50 text-emerald-900'
                      : status.type === 'error' ? 'border border-red-200 bg-red-50 text-red-900' : 'bg-slate-50 text-slate-700'
                  }`}
                >
                  {status.type === 'success' ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
                    : status.type === 'loading' ? <Loader2 size={18} className="mt-0.5 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
                      : <AlertTriangle size={18} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />}
                  <span>
                    {translateMessage(t, status.message, status.vars)}
                    {status.type === 'success' ? <> <Link to={status.requestId ? `/request/${status.requestId}` : '/dashboard'} className="font-semibold underline">{t('Track this request')}</Link></> : null}
                  </span>
                </div>
              )}
            </div>

            <button type="submit" disabled={loading || noPartner} className="w-full rounded-lg bg-red-600 px-6 py-4 text-base font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-700 disabled:shadow-none">
              {loading ? t('Submitting…') : t('Submit for coordinator review')}
            </button>
            {noPartner ? (
              <p className="-mt-4 text-center text-sm text-slate-600">{t('You can submit once a verified hospital or blood bank has joined. Until then, contact the hospital directly.')}</p>
            ) : null}
          </form>
        </section>

        <aside className="space-y-4 lg:sticky lg:top-32">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="text-base font-bold text-slate-900">{t('What happens next')}</h2>
            <ol className="mt-3 space-y-3 text-sm text-slate-700">
              {[t('The hospital coordinator reviews your request.'), t('They check donors and confirm a safe match.'), t('Follow each step on your dashboard.')].map((text, index) => (
                <li key={text} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-50 text-xs font-bold text-red-700" aria-hidden="true">{index + 1}</span>
                  <span>{text}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="rounded-2xl bg-strip p-5 text-white">
            <h2 className="text-base font-bold">{t('Life-threatening emergency?')}</h2>
            <p className="mt-1 text-sm leading-6 text-slate-200">
              {fillSlots(t("Don't wait for this request. Call {emergency} or the ambulance on {ambulance}."), {
                emergency: <a href="tel:112" className="font-semibold text-white underline">112</a>,
                ambulance: <a href="tel:108" className="font-semibold text-white underline">108</a>,
              })}
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}

function SectionTitle({ number, title }) {
  return (
    <span className="flex items-center gap-2.5 text-base font-bold text-slate-900">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white" aria-hidden="true">{number}</span>
      {title}
    </span>
  )
}
