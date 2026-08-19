import { useContext, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'
import { matchRequestToDonors } from '../lib/utils'

export default function RequestDetailPage() {
  const { id } = useParams()
  const { requests, donors, profile } = useContext(AuthContext)
  const request = requests.find((item) => item.id === id)
  const matchedDonors = useMemo(() => (request ? matchRequestToDonors(request, donors).slice(0, 4) : []), [request, donors])

  if (!request) {
    return (
      <div className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-lg font-semibold text-slate-900">Request not found</p>
        <p className="mt-3 text-sm text-slate-600">This request may have expired or you may not be a permitted participant.</p>
      </div>
    )
  }

  const isCreator = profile?.id === request.requester_id

  return (
    <div className="space-y-8">
      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm uppercase tracking-[0.3em] text-red-600">Protected emergency request</p>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold text-slate-900">{request.blood_group} blood needed at {request.hospital_name}</h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              {request.patient_name || 'Patient reference'} requires {request.units} unit{request.units === 1 ? '' : 's'}{request.required_date ? ` by ${request.required_date}` : ' urgently'}.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700">{request.status}</span>
        </div>
        <dl className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-3xl bg-slate-50 p-5"><dt className="text-sm text-slate-500">City</dt><dd className="mt-2 font-semibold text-slate-900">{request.city}</dd></div>
          <div className="rounded-3xl bg-slate-50 p-5"><dt className="text-sm text-slate-500">Emergency level</dt><dd className="mt-2 font-semibold text-slate-900">{request.emergency_level}</dd></div>
        </dl>
      </section>

      <section className="rounded-[2rem] border border-amber-200 bg-amber-50 p-8 shadow-sm">
        <h2 className="text-xl font-bold text-amber-950">Coordinator confirmation required</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-amber-900">
          Direct acceptance, contact disclosure, donations, rewards, and medical-history updates are disabled in the browser. A verified hospital or blood-bank coordinator must assess compatibility, consent, and contact sharing during the pilot.
        </p>
        {isCreator ? <p className="mt-3 text-sm font-medium text-amber-950">Your request remains visible only to authorised participants.</p> : null}
      </section>

      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm uppercase tracking-[0.3em] text-red-600">Potential donor directory matches</p>
        <p className="mt-2 text-sm text-slate-600">Directory entries are pseudonymous and do not include direct contact details.</p>
        <div className="mt-6 space-y-4">
          {matchedDonors.length ? matchedDonors.map((donor) => (
            <div key={donor.id} className="rounded-3xl border border-slate-100 bg-slate-50 p-5">
              <p className="text-lg font-semibold text-slate-900">{donor.name}</p>
              <p className="mt-1 text-sm text-slate-600">{donor.blood_group} · {donor.city || 'City not shared'} · {donor.verified ? 'Verified' : 'Verification pending'}</p>
            </div>
          )) : <p className="rounded-3xl bg-slate-50 p-5 text-sm text-slate-600">No compatible directory entries are currently available.</p>}
        </div>
      </section>
    </div>
  )
}
