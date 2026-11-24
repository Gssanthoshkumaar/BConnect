import { useContext, useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'
import { matchRequestToDonors, requestDeadline, formatDateTime } from '../lib/utils'
import { statusLabel } from '../lib/pilotWorkflow.js'
import RequestTimeline from '../components/RequestTimeline.jsx'
import { useT } from '../lib/i18n.js'

export default function RequestDetailPage() {
  const { id } = useParams()
  const { requests, donors, dataStatus } = useContext(AuthContext)
  const t = useT()
  const request = requests.find((item) => item.id === id)
  const matchedDonors = useMemo(() => (request ? matchRequestToDonors(request, donors).slice(0, 4) : []), [request, donors])

  if (!request) {
    const loading = dataStatus.requests.loading
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm" role={loading ? 'status' : undefined}>
        <h1 className="text-lg font-semibold text-slate-900">{loading ? t('Loading request…') : t('Request not found')}</h1>
        {!loading ? (
          <>
            <p className="mt-3 text-sm text-slate-600">
              {dataStatus.requests.error ? t(dataStatus.requests.error) : t('This request may have been removed, or only its requester and the partner coordinator can view it.')}
            </p>
            <Link to="/dashboard" className="mt-6 inline-flex rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">{t('Back to dashboard')}</Link>
          </>
        ) : null}
      </div>
    )
  }

  const deadline = requestDeadline(request)
  const needVars = { patient: request.patient_name || t('Patient reference'), units: request.units, deadline }
  const one = request.units === 1
  const needLine = deadline
    ? (one ? t('{patient} requires {units} unit by {deadline}.', needVars) : t('{patient} requires {units} units by {deadline}.', needVars))
    : (one ? t('{patient} requires {units} unit urgently.', needVars) : t('{patient} requires {units} units urgently.', needVars))

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm uppercase tracking-wider text-red-700">{t('Protected emergency request')}</p>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold text-slate-900">{t('{group} blood needed at {hospital}', { group: request.blood_group, hospital: request.hospital_name })}</h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              {needLine}
            </p>
          </div>
          <span className="self-start rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-800">{t(statusLabel(request.status))}</span>
        </div>
        <div className="mt-6"><RequestTimeline status={request.status} /></div>
        <dl className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-3xl bg-slate-50 p-5"><dt className="text-sm text-slate-600">{t('City')}</dt><dd className="mt-2 font-semibold text-slate-900">{request.city}</dd></div>
          <div className="rounded-3xl bg-slate-50 p-5"><dt className="text-sm text-slate-600">{t('Urgency')}</dt><dd className="mt-2 font-semibold text-slate-900">{t(request.emergency_level)}</dd></div>
          <div className="rounded-3xl bg-slate-50 p-5"><dt className="text-sm text-slate-600">{t('Submitted')}</dt><dd className="mt-2 font-semibold text-slate-900">{formatDateTime(request.created_at) || '—'}</dd></div>
        </dl>
        {request.additional_notes ? <p className="mt-6 rounded-3xl bg-slate-50 p-5 text-sm text-slate-700">{request.additional_notes}</p> : null}
      </section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 shadow-sm sm:p-8">
        <h2 className="text-xl font-bold text-amber-950">{t('Coordinator confirmation required')}</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-amber-900">
          {t('Direct acceptance, contact disclosure, donations, and medical-history updates are disabled in the browser. A verified hospital or blood-bank coordinator assesses compatibility, consent, and contact sharing during the pilot. Your request is visible only to you and that coordinator.')}
        </p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h2 className="text-sm uppercase tracking-wider text-red-700">{t('Potential directory matches')}</h2>
        <p className="mt-2 text-sm text-slate-600">{t('Available donors whose blood group is compatible with {group}. Entries are pseudonymous and carry no contact details.', { group: request.blood_group })}</p>
        <ul className="mt-6 space-y-4">
          {matchedDonors.length ? matchedDonors.map((donor) => (
            <li key={donor.id} className="rounded-3xl border border-slate-100 bg-slate-50 p-5">
              <p className="text-lg font-semibold text-slate-900">{donor.name}</p>
              <p className="mt-1 text-sm text-slate-600">{donor.blood_group} · {donor.city || t('City not shared')} · {donor.verified ? t('Partner reviewed') : t('Not yet reviewed')}</p>
            </li>
          )) : <li className="rounded-3xl bg-slate-50 p-5 text-sm text-slate-600">{t('No compatible directory entries are currently available. The partner can still search its own registry.')}</li>}
        </ul>
      </section>
    </div>
  )
}
