import { useContext, useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'
import { matchRequestToDonors, requestDeadline, formatDateTime } from '../lib/utils'
import { statusLabel } from '../lib/pilotWorkflow.js'
import RequestTimeline from '../components/RequestTimeline.jsx'

export default function RequestDetailPage() {
  const { id } = useParams()
  const { requests, donors, dataStatus } = useContext(AuthContext)
  const request = requests.find((item) => item.id === id)
  const matchedDonors = useMemo(() => (request ? matchRequestToDonors(request, donors).slice(0, 4) : []), [request, donors])

  if (!request) {
    const loading = dataStatus.requests.loading
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm" role={loading ? 'status' : undefined}>
        <h1 className="text-lg font-semibold text-slate-900">{loading ? 'Loading request…' : 'Request not found'}</h1>
        {!loading ? (
          <>
            <p className="mt-3 text-sm text-slate-600">
              {dataStatus.requests.error ? dataStatus.requests.error : 'This request may have been removed, or only its requester and the partner coordinator can view it.'}
            </p>
            <Link to="/dashboard" className="mt-6 inline-flex rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Back to dashboard</Link>
          </>
        ) : null}
      </div>
    )
  }

  const deadline = requestDeadline(request)

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm uppercase tracking-wider text-red-700">Protected emergency request</p>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold text-slate-900">{request.blood_group} blood needed at {request.hospital_name}</h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              {request.patient_name || 'Patient reference'} requires {request.units} unit{request.units === 1 ? '' : 's'}{deadline ? ` by ${deadline}` : ' urgently'}.
            </p>
          </div>
          <span className="self-start rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-800">{statusLabel(request.status)}</span>
        </div>
        <div className="mt-6"><RequestTimeline status={request.status} /></div>
        <dl className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-3xl bg-slate-50 p-5"><dt className="text-sm text-slate-600">City</dt><dd className="mt-2 font-semibold text-slate-900">{request.city}</dd></div>
          <div className="rounded-3xl bg-slate-50 p-5"><dt className="text-sm text-slate-600">Urgency</dt><dd className="mt-2 font-semibold text-slate-900">{request.emergency_level}</dd></div>
          <div className="rounded-3xl bg-slate-50 p-5"><dt className="text-sm text-slate-600">Submitted</dt><dd className="mt-2 font-semibold text-slate-900">{formatDateTime(request.created_at) || '—'}</dd></div>
        </dl>
        {request.additional_notes ? <p className="mt-6 rounded-3xl bg-slate-50 p-5 text-sm text-slate-700">{request.additional_notes}</p> : null}
      </section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 shadow-sm sm:p-8">
        <h2 className="text-xl font-bold text-amber-950">Coordinator confirmation required</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-amber-900">
          Direct acceptance, contact disclosure, donations, and medical-history updates are disabled in the browser. A verified hospital or blood-bank coordinator assesses compatibility, consent, and contact sharing during the pilot. Your request is visible only to you and that coordinator.
        </p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h2 className="text-sm uppercase tracking-wider text-red-700">Potential directory matches</h2>
        <p className="mt-2 text-sm text-slate-600">Available donors whose blood group is compatible with {request.blood_group}. Entries are pseudonymous and carry no contact details.</p>
        <ul className="mt-6 space-y-4">
          {matchedDonors.length ? matchedDonors.map((donor) => (
            <li key={donor.id} className="rounded-3xl border border-slate-100 bg-slate-50 p-5">
              <p className="text-lg font-semibold text-slate-900">{donor.name}</p>
              <p className="mt-1 text-sm text-slate-600">{donor.blood_group} · {donor.city || 'City not shared'} · {donor.verified ? 'Partner reviewed' : 'Not yet reviewed'}</p>
            </li>
          )) : <li className="rounded-3xl bg-slate-50 p-5 text-sm text-slate-600">No compatible directory entries are currently available. The partner can still search its own registry.</li>}
        </ul>
      </section>
    </div>
  )
}
