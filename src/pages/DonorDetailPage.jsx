import { useContext } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'
import { useT } from '../lib/i18n.js'
import { bloodCompatibility } from '../lib/utils.js'

export default function DonorDetailPage() {
  const { id } = useParams()
  const { donors, dataStatus, refreshData } = useContext(AuthContext)
  const t = useT()
  const donor = donors.find((item) => item.id === id)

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
          <Info label={t('Partner review')} value={donor.verified ? t('Reviewed by a partner') : t('Not yet reviewed')} />
          <Info label={t('Can donate red cells to')} value={(bloodCompatibility[donor.blood_group] || []).join(', ')} />
        </dl>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h2 className="text-xl font-bold text-slate-900">{t('Request coordinator review')}</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          {t('B Connect does not show phone numbers, addresses, email addresses, or health information in the donor directory. A verified coordinator confirms any match before contact details are shared.')}
        </p>
        <Link to="/request-blood" className="mt-6 inline-flex rounded-lg bg-red-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700">{t('Create a protected request')}</Link>
      </section>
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
