import { useContext, useState } from 'react'
import { AuthContext } from '../lib/auth.js'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient.js'

export default function PartnerApplicationPage() {
  const { user } = useContext(AuthContext)
  const [form, setForm] = useState({ legalName: '', publicName: '', city: '', registrationReference: '', attestation: false })
  const [message, setMessage] = useState('')

  const submit = async (event) => {
    event.preventDefault()
    if (!form.attestation) { setMessage('Confirm the attestation before submitting.'); return }
    if (!isSupabaseConfigured || !user) { setMessage('Sign in with a configured pilot account before submitting an application.'); return }
    const { error } = await supabase.from('organization_applications').insert({
      applicant_id: user.id,
      legal_name: form.legalName.trim(),
      public_name: form.publicName.trim(),
      city: form.city.trim(),
      registration_reference: form.registrationReference.trim(),
      attestation: 'Applicant confirms it is authorised to represent this organization and will provide documents through the protected partner review channel.',
    })
    setMessage(error ? 'Application could not be submitted. Check the required fields and try again.' : 'Application submitted for protected partner review. Do not email patient or donor information.')
  }

  return <div className="mx-auto max-w-2xl space-y-6"><section className="rounded-3xl bg-slate-950 p-8 text-white"><p className="text-xs font-bold uppercase tracking-[0.28em] text-red-300">Partner onboarding</p><h1 className="mt-3 text-3xl font-bold">Apply as a verified hospital or blood-bank partner</h1><p className="mt-3 text-sm leading-6 text-slate-300">Verification documents are reviewed through the protected operational channel. Do not upload or paste patient, donor, or clinical information here.</p></section><form onSubmit={submit} className="space-y-5 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm"><Field label="Legal organization name" value={form.legalName} onChange={(legalName) => setForm({ ...form, legalName })} /><Field label="Public name" value={form.publicName} onChange={(publicName) => setForm({ ...form, publicName })} /><Field label="City" value={form.city} onChange={(city) => setForm({ ...form, city })} /><Field label="Registration or licence reference" value={form.registrationReference} onChange={(registrationReference) => setForm({ ...form, registrationReference })} /><label className="flex gap-3 text-sm leading-6 text-slate-700"><input type="checkbox" checked={form.attestation} onChange={(event) => setForm({ ...form, attestation: event.target.checked })} className="mt-1 h-4 w-4" />I am authorised to represent this organization and understand that approval, coordinator roles, and document review are performed outside the browser by the pilot operator.</label><button type="submit" className="rounded-full bg-red-600 px-5 py-3 text-sm font-semibold text-white">Submit partner application</button>{message ? <p role="status" className="text-sm font-medium text-slate-700">{message}</p> : null}</form></div>
}

function Field({ label, value, onChange }) {
  const id = label.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')
  return <label htmlFor={id} className="block text-sm font-semibold text-slate-700">{label}<input id={id} required value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100" /></label>
}
