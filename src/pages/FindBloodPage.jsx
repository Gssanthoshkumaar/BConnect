import { useContext, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'
import { useT } from '../lib/i18n.js'
import { BLOOD_GROUPS, compatibleDonorGroups, isValidBloodGroup } from '../lib/utils'
import { OPEN_STATUSES } from '../lib/p2pApi.js'
import RequestDonorDialog from '../components/RequestDonorDialog.jsx'
import { MapPin, RefreshCw, ShieldCheck } from 'lucide-react'

// One page for the donor directory: a single row of patient blood groups.
// Each button shows how many listed donors could give to that patient, and
// choosing one lists exactly those compatible donors.
const PAGE_SIZE = 60

export default function FindBloodPage() {
  const { donors, requests = [], user, dataStatus, refreshData, locationInfo } = useContext(AuthContext)
  const [searchParams, setSearchParams] = useSearchParams()
  const [dialogDonor, setDialogDonor] = useState(null)
  const t = useT()

  // Donors this member already asked and who have not declined: the server
  // refuses a second open request, so the button says so up front.
  const askedDonorIds = useMemo(() => new Set(requests
    .filter((request) => request.requester_id === user?.id && OPEN_STATUSES.includes(request.status))
    .map((request) => request.donor_id)), [requests, user])

  const groupParam = searchParams.get('group')
  const patientGroup = isValidBloodGroup(groupParam) ? groupParam : ''
  const cityFilter = searchParams.get('city') || ''
  const verifiedOnly = searchParams.get('verified') === '1'

  const setParams = (changes) => {
    const next = new URLSearchParams(searchParams)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setSearchParams(next, { replace: true })
  }
  const resetFilters = () => setSearchParams({}, { replace: true })

  const status = dataStatus.donors
  const compatibleGroups = useMemo(() => (patientGroup ? compatibleDonorGroups(patientGroup) : null), [patientGroup])

  // Donors matching the place filters, before any blood-group filter. Your
  // own entry is left out: you cannot ask yourself, and it inflated counts.
  const myId = user?.id
  const inScope = useMemo(() => {
    const city = cityFilter.trim().toLowerCase()
    return donors.filter((donor) => {
      if (myId && donor.id === myId) return false
      if (city && !donor.city.toLowerCase().includes(city)) return false
      if (verifiedOnly && !donor.verified) return false
      return true
    })
  }, [donors, cityFilter, verifiedOnly, myId])

  // How many listed donors could give to a patient of each blood group.
  const canHelpCount = useMemo(() => Object.fromEntries(BLOOD_GROUPS.map((group) => {
    const allowed = compatibleDonorGroups(group)
    return [group, inScope.filter((d) => allowed.includes(d.blood_group)).length]
  })), [inScope])

  const results = useMemo(() => {
    const myCity = !cityFilter && locationInfo?.city ? locationInfo.city.toLowerCase() : ''
    return inScope
      .filter((donor) => !compatibleGroups || compatibleGroups.includes(donor.blood_group))
      .sort((a, b) => {
        // Exact group first (preserves universal-donor stock), then local, then reviewed.
        if (patientGroup) {
          const exact = Number(b.blood_group === patientGroup) - Number(a.blood_group === patientGroup)
          if (exact) return exact
        }
        if (myCity) {
          const local = Number(b.city.toLowerCase() === myCity) - Number(a.city.toLowerCase() === myCity)
          if (local) return local
        }
        return Number(b.verified) - Number(a.verified)
      })
  }, [inScope, compatibleGroups, patientGroup, cityFilter, locationInfo])

  const hasFilters = Boolean(patientGroup || cityFilter || verifiedOnly)

  // Render the list in pages so a large directory stays fast on low-end
  // phones. Changing any filter starts again from the first page.
  const filterKey = `${patientGroup}|${cityFilter}|${verifiedOnly}`
  const [shown, setShown] = useState({ key: filterKey, count: PAGE_SIZE })
  const visibleCount = shown.key === filterKey ? shown.count : PAGE_SIZE
  const visible = results.slice(0, visibleCount)

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{t('Find blood')}</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          {t("Choose the patient's blood group to see compatible donors. Donors are listed only if they chose to be, and their contact details stay private until they accept your request.")}
        </p>
      </section>

      <section aria-label={t('Search')} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-6">
        <fieldset>
          <legend className="text-sm font-semibold text-slate-900">{t("Patient's blood group")}</legend>
          <div className="mt-2 grid grid-cols-5 gap-2 sm:grid-cols-9" role="radiogroup" aria-label={t("Patient's blood group")}>
            {['', ...BLOOD_GROUPS].map((group) => {
              const selected = patientGroup === group
              const count = group ? canHelpCount[group] : inScope.length
              return (
                <button
                  key={group || 'any'}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setParams({ group, donor: '' })}
                  className={`flex min-h-[3.5rem] flex-col items-center justify-center rounded-lg border px-1 py-1.5 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 ${selected
                    ? 'border-red-600 bg-red-600 text-white'
                    : 'border-slate-300 bg-white text-slate-800 hover:border-red-400'}`}
                >
                  <span className="text-sm font-bold sm:text-base">{group || (t('Any') === 'Any' ? 'Any' : <><span lang="en" className="sm:hidden">Any</span><span className="hidden sm:inline">{t('Any')}</span></>)}</span>
                  {!status.loading && !status.error ? (
                    <span className={`text-[11px] leading-tight ${selected ? 'text-white' : 'text-slate-600'}`}>
                      {count}
                      <span className="sr-only sm:not-sr-only">{' '}{group ? t('can help') : count === 1 ? t('donor') : t('donors')}</span>
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>
          <p className="mt-2 min-h-[1.25rem] text-xs text-slate-600" aria-live="polite">
            {compatibleGroups ? <>{/^[AO]/.test(patientGroup) ? t('An {group} patient can receive from', { group: patientGroup }) : t('A {group} patient can receive from', { group: patientGroup })} <strong className="text-slate-800">{compatibleGroups.join(', ')}</strong></> : null}
          </p>
        </fieldset>

        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="sr-only">{t('City')}</span>
            <MapPin size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input
              type="text"
              value={cityFilter}
              maxLength={80}
              onChange={(e) => setParams({ city: e.target.value })}
              placeholder={t('Any city')}
              className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:border-red-500 focus:ring-2 focus:ring-red-100"
            />
          </label>
          <label className="flex h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setParams({ verified: e.target.checked ? '1' : '' })}
              className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
            />
            {t('Reviewed donors only')}
          </label>
        </div>
        {(locationInfo?.city && cityFilter.toLowerCase() !== locationInfo.city.toLowerCase()) || hasFilters ? (
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {locationInfo?.city && cityFilter.toLowerCase() !== locationInfo.city.toLowerCase() ? (
              <button type="button" onClick={() => setParams({ city: locationInfo.city })} className="font-medium text-red-700 hover:underline">{t('Use my city ({city})', { city: locationInfo.city })}</button>
            ) : null}
            {hasFilters ? <button type="button" onClick={resetFilters} className="font-medium text-slate-700 hover:underline">{t('Clear all filters')}</button> : null}
          </div>
        ) : null}
      </section>

      {status.error ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          <p className="font-semibold">{t(status.error)}</p>
          <p className="mt-1">{t('This does not mean there are no donors. Check your connection and retry.')}</p>
          <button type="button" onClick={() => refreshData()} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">
            <RefreshCw size={14} aria-hidden="true" /> {t('Retry')}
          </button>
        </div>
      ) : status.loading ? (
        <p role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">{t('Loading the donor directory…')}</p>
      ) : (
        <>

          <section aria-labelledby="results-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="results-heading" className="text-base font-bold text-slate-900" aria-live="polite">
                {patientGroup
                  ? (/^[AO]/.test(patientGroup)
                    ? t('Donors who can give to an {group} patient', { group: patientGroup })
                    : t('Donors who can give to a {group} patient', { group: patientGroup }))
                  : t('All available donors')}
                <span className="ml-2 font-normal text-slate-600">({results.length})</span>
              </h2>
            </div>

            {results.length > 0 ? (
              <ul className="grid gap-3 md:grid-cols-2">
                {visible.map((donor) => (
                  <li key={donor.id} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
                    <div className="flex items-center gap-3">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-red-50 text-base font-bold text-red-700" aria-hidden="true">
                        {donor.blood_group}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <h3 className="truncate text-base font-semibold text-slate-900">{donor.name}</h3>
                          {donor.verified ? <ShieldCheck size={16} className="shrink-0 text-emerald-700" aria-label={t('Reviewed')} /> : null}
                        </div>
                        <p className="text-sm text-slate-600">{donor.blood_group} · {donor.city || t('City not shared')}</p>
                      </div>
                      <span className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-800">{t('Available')}</span>
                    </div>
                    <div className="flex gap-2">
                      <Link to={`/donor/${donor.id}`} className="flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-slate-300 px-3 py-2.5 text-center text-sm font-semibold text-slate-800 transition hover:bg-slate-50">
                        {t('View entry')}
                      </Link>
                      {askedDonorIds.has(donor.id) ? (
                        // aria-disabled keeps it focusable, so the reason is still announced.
                        <button type="button" aria-disabled="true" aria-describedby={`asked-${donor.id}`} className="min-h-[44px] flex-1 cursor-not-allowed rounded-lg bg-slate-100 px-3 py-2.5 text-sm font-semibold text-slate-600">
                          {t('Requested')}
                        </button>
                      ) : (
                        <button type="button" onClick={() => setDialogDonor(donor)} aria-label={t('Request {name}', { name: donor.name })} className="min-h-[44px] flex-1 rounded-lg bg-red-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2">
                          {t('Request')}
                        </button>
                      )}
                    </div>
                    {askedDonorIds.has(donor.id) ? (
                      <p id={`asked-${donor.id}`} className="-mt-1 text-xs text-slate-600">
                        {t('You already have an open request with this donor.')} <Link to={`/messages/${donor.id}`} className="font-semibold text-red-700 underline">{t('Open conversation')}</Link>
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {results.length > visibleCount ? (
              <div className="flex justify-center">
                <button type="button" onClick={() => setShown({ key: filterKey, count: visibleCount + PAGE_SIZE })} className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                  {t('Show more ({count} left)', { count: results.length - visibleCount })}
                </button>
              </div>
            ) : null}
            {results.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <p className="text-sm font-semibold text-slate-900">{t('No available donors match these filters.')}</p>
                <p className="mt-1 text-sm text-slate-600">{t('Try another city or clear the filters. For urgent needs, contact a nearby blood bank directly.')}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {hasFilters ? (
                    <button type="button" onClick={resetFilters} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">{t('Clear filters')}</button>
                  ) : null}
                </div>
              </div>
            ) : null}
            <p className="text-xs text-slate-600">{t('Donation suitability is always confirmed by the hospital or blood bank, not by this directory.')}</p>
          </section>
        </>
      )}

      <RequestDonorDialog
        open={Boolean(dialogDonor)}
        onClose={() => setDialogDonor(null)}
        donors={dialogDonor ? [dialogDonor] : []}
        initialBloodGroup={patientGroup}
        initialCity={dialogDonor?.city}
      />
    </div>
  )
}
