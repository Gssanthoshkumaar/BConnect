import { useContext, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { AuthContext } from '../lib/auth.js'
import { useT } from '../lib/i18n.js'
import { bloodCompatibility } from '../lib/utils.js'
import { OPEN_STATUSES } from '../lib/p2pApi.js'
import RequestDonorDialog from '../components/RequestDonorDialog.jsx'

export default function DonorDetailPage() {
  const { id } = useParams()
  const { donors, requests = [], user, profile, dataStatus, refreshData } = useContext(AuthContext)
  const [dialogOpen, setDialogOpen] = useState(false)
  const t = useT()
  const donor = donors.find((item) => item.id === id)
  const isSelf = Boolean(donor && donor.id === user?.id)
  const alreadyAsked = Boolean(donor && requests.some((request) => request.requester_id === user?.id && request.donor_id === donor.id && OPEN_STATUSES.includes(request.status)))

  if (!donor && dataStatus.donors.error) {
    return (
      <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-8 text-sm text-red-800">
        <h1 className="text-lg font-semibold">{t('The donor directory could not be loaded')}</h1>
        <p className="mt-2">{t('This does not mean the donor is gone. Check your connection and retry.')}</p>
        <button type="button" onClick={() => refreshData()} className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">{t('Retry')}</button>
      </div>
    )
  }

  if (!donor) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm" role={dataStatus.donors.loading ? 'status' : undefined}>
        <h1 className="text-lg font-semibold text-slate-900">{dataStatus.donors.loading ? t('Loading donor entry…') : t('Donor not found')}</h1>
        {!dataStatus.donors.loading ? (
          <>
            <p className="mt-3 text-sm text-slate-600">{t('This donor may no longer be listed as available.')}</p>
            <Link to="/find-blood" className="mt-6 inline-flex rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">{t('Back to Find blood')}</Link>
          </>
        ) : null}
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-3xl bg-red-50 text-3xl font-bold text-red-700" aria-hidden="true">
            {donor.blood_group}
          </div>
          <div>
            <p className="text-sm uppercase tracking-wider text-red-700">{t('Donor directory entry')}</p>
            <h1 className="mt-3 text-3xl font-semibold text-slate-900">{donor.name}</h1>
            <p className="mt-3 text-sm text-slate-600">{donor.blood_group} · {donor.city || t('City not shared')}</p>
          </div>
        </div>
        <dl className="mt-8 grid gap-4 sm:grid-cols-3">
          <Info label={t('Availability')} value={t(donor.availability)} />
          <Info label={t('Review status')} value={donor.verified ? t('Reviewed') : t('Not yet reviewed')} />
          <Info label={t('Can donate red cells to')} value={(bloodCompatibility[donor.blood_group] || []).join(', ')} />
        </dl>
      </section>

      {isSelf ? null : (
        <section aria-labelledby="ask-donor-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h2 id="ask-donor-heading" className="text-xl font-bold text-slate-900">{t('Ask this donor for help')}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            {t('Send a short request. If the donor accepts, you both see each other’s contact details and can chat. Until then, no phone number, address or email is shared.')}
          </p>
          <p className="mt-4 flex max-w-2xl gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            <ShieldAlert size={18} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
            <span>{t('Donate only at a licensed blood bank or hospital. Never pay or accept money for blood.')}</span>
          </p>
          {alreadyAsked ? (
            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
              <button type="button" aria-disabled="true" aria-describedby="asked-note" className="min-h-[44px] cursor-not-allowed rounded-lg bg-slate-100 px-6 py-3 text-sm font-semibold text-slate-600">{t('Requested')}</button>
              <p id="asked-note" className="text-sm text-slate-600">
                {t('You already have an open request with this donor.')} <Link to={`/messages/${donor.id}`} className="font-semibold text-red-700 underline">{t('Open conversation')}</Link>
              </p>
            </div>
          ) : (
            <button type="button" onClick={() => setDialogOpen(true)} className="mt-6 min-h-[44px] rounded-lg bg-red-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2">{t('Request')}</button>
          )}
        </section>
      )}

      <RequestDonorDialog open={dialogOpen} onClose={() => setDialogOpen(false)} donors={[donor]} initialCity={donor.city || profile?.city} />
    </div>
  )
}

function Info({ label, value }) {
  return (
    <div className="rounded-3xl bg-slate-50 p-5">
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className="mt-2 text-lg font-semibold text-slate-900">{value || '—'}</dd>
    </div>
  )
}
