import { useContext, useState } from 'react'
import { AuthContext } from '../lib/auth.js'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient.js'
import { friendlyError } from '../lib/utils.js'
import { partnerFieldLabels as labels, partnerFieldLimits as limits, validatePartnerApplication } from '../lib/validation.js'
import { useT } from '../lib/i18n.js'

const emptyForm = { legalName: '', publicName: '', city: '', registrationReference: '', attestation: false }

// validatePartnerApplication returns finished English sentences; the length
// rule is split back into its parts so it can be translated when shown.
function messageFor(problem) {
  const length = /^(.+) must be (\d+)–(\d+) characters\.$/.exec(problem)
  if (!length) return { type: 'error', text: problem }
  return { type: 'error', text: '{field} must be {min}–{max} characters.', vars: { field: length[1], min: length[2], max: length[3] } }
}

function translateMessage(t, text, vars) {
  if (!vars) return t(text)
  return t(text, Object.fromEntries(Object.entries(vars).map(([key, value]) => [key, typeof value === 'string' ? t(value) : value])))
}

export default function PartnerApplicationPage() {
  const { user } = useContext(AuthContext)
  const [form, setForm] = useState(emptyForm)
  const [message, setMessage] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const t = useT()

  const submit = async (event) => {
    event.preventDefault()
    if (submitting) return
    const problem = validatePartnerApplication(form)
    if (problem) { setMessage(messageFor(problem)); return }
    if (!isSupabaseConfigured || !user) { setMessage({ type: 'error', text: 'Sign in with a configured pilot account before submitting an application.' }); return }
    setSubmitting(true)
    const { error } = await supabase.from('organization_applications').insert({
      applicant_id: user.id,
      legal_name: form.legalName.trim(),
      public_name: form.publicName.trim(),
      city: form.city.trim(),
      registration_reference: form.registrationReference.trim(),
      attestation: 'Applicant confirms it is authorised to represent this organization and will provide documents through the protected partner review channel.',
    })
    setSubmitting(false)
    if (error) {
      setMessage({ type: 'error', text: 'Application could not be submitted. {reason}', vars: { reason: friendlyError(error, 'Check the fields and try again.') } })
      return
    }
    setForm(emptyForm)
    setMessage({ type: 'success', text: 'Application submitted for protected partner review. Do not email patient or donor information.' })
  }

  const update = (key) => (value) => setForm((current) => ({ ...current, [key]: value }))

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="rounded-3xl bg-slate-950 p-6 text-white sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wider text-red-300">{t('Partner onboarding')}</p>
        <h1 className="mt-3 text-3xl font-bold">{t('Apply as a verified hospital or blood-bank partner')}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-300">{t('Verification documents are reviewed through the protected operational channel. Do not upload or paste patient, donor, or clinical information here.')}</p>
      </section>
      <form onSubmit={submit} noValidate className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        {Object.keys(limits).map((key) => (
          <Field key={key} id={`partner-${key}`} label={t(labels[key])} maxLength={limits[key][1]} value={form[key]} onChange={update(key)} />
        ))}
        <label className="flex gap-3 text-sm leading-6 text-slate-700">
          <input type="checkbox" checked={form.attestation} onChange={(event) => setForm({ ...form, attestation: event.target.checked })} className="mt-1 h-4 w-4 shrink-0" />
          {t('I am authorised to represent this organization and understand that approval, coordinator roles, and document review are performed outside the browser by the pilot operator.')}
        </label>
        <button type="submit" disabled={submitting} className="rounded-lg bg-red-600 px-5 py-3 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">
          {submitting ? t('Submitting…') : t('Submit partner application')}
        </button>
        {message ? <p role={message.type === 'error' ? 'alert' : 'status'} className={`rounded-2xl px-4 py-3 text-sm font-medium ${message.type === 'error' ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-900'}`}>{translateMessage(t, message.text, message.vars)}</p> : null}
      </form>
    </div>
  )
}

function Field({ id, label, value, onChange, maxLength }) {
  return (
    <label htmlFor={id} className="block text-sm font-semibold text-slate-700">
      {label}
      <input id={id} required maxLength={maxLength} value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100" />
    </label>
  )
}
