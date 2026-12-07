import { Fragment, useContext, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { AuthContext } from '../lib/auth'
import { useT } from '../lib/i18n.js'
import { BLOOD_GROUPS, compatibleDonorGroups } from '../lib/utils.js'
import { MAX_WAITING_REQUESTS, OPEN_STATUSES } from '../lib/p2pApi.js'
import RequestDonorDialog from '../components/RequestDonorDialog.jsx'

const PAGE_SIZE = 20

// Puts elements (links) into the {slots} of a translated sentence, so each
// language can place them where its word order needs them.
function fillSlots(text, slots) {
  return text.split(/\{(\w+)\}/).map((part, index) => (index % 2 ? <Fragment key={index}>{slots[part]}</Fragment> : part))
}

export default function RequestBloodPage() {
  const { donors, requests = [], user, profile, dataStatus, refreshData } = useContext(AuthContext)
  const t = useT()
  const [group, setGroup] = useState('')
  // Follows the profile city until the member types their own.
  const [cityInput, setCityInput] = useState(null)
  const city = cityInput ?? profile?.city ?? ''
  const [selectedIds, setSelectedIds] = useState([])
  // A snapshot, so clearing the choice after sending does not change the open dialog.
  const [dialogDonors, setDialogDonors] = useState(null)
  const [shown, setShown] = useState(PAGE_SIZE)
  const status = dataStatus.donors

  const askedDonorIds = useMemo(() => new Set(requests
    .filter((request) => request.requester_id === user?.id && OPEN_STATUSES.includes(request.status))
    .map((request) => request.donor_id)), [requests, user])

  const candidates = useMemo(() => {
    if (!group) return []
    const allowed = compatibleDonorGroups(group)
    const here = city.trim().toLowerCase()
    return donors
      .filter((donor) => donor.id !== user?.id && donor.availability === 'Available' && allowed.includes(donor.blood_group))
      .sort((a, b) => {
        // Same city first, then the exact group (keeps O- for those who need it), then reviewed.
        if (here) {
          const local = Number(b.city.toLowerCase() === here) - Number(a.city.toLowerCase() === here)
          if (local) return local
        }
        const exact = Number(b.blood_group === group) - Number(a.blood_group === group)
        if (exact) return exact
        return 0
      })
  }, [donors, group, city, user])

  // The database lets 30 requests wait for an answer at once, so the choice
  // stops at what is left of that, not at a fixed few.
  const waiting = requests.filter((request) => request.requester_id === user?.id && request.status === 'PENDING').length
  const room = Math.max(0, MAX_WAITING_REQUESTS - waiting)
  const selectedDonors = candidates.filter((donor) => selectedIds.includes(donor.id))
  const atLimit = selectedIds.length >= room
  // "Choose all" takes the donors on screen, so nobody is asked unseen.
  const choosable = candidates.slice(0, shown).filter((donor) => !askedDonorIds.has(donor.id))
  const allChosen = choosable.length > 0 && choosable.slice(0, room).every((donor) => selectedIds.includes(donor.id))

  const chooseGroup = (value) => {
    setGroup(value)
    setSelectedIds([])
    setShown(PAGE_SIZE)
  }
  const toggle = (id) => setSelectedIds((current) => (current.includes(id)
    ? current.filter((item) => item !== id)
    : current.length >= room ? current : [...current, id]))
  const chooseAll = () => setSelectedIds(allChosen ? [] : choosable.slice(0, room).map((donor) => donor.id))

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{t('Request blood')}</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">{t('Choose the blood group, then ask as many compatible donors as you need. Each donor decides whether to accept.')}</p>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <section aria-labelledby="step-1" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
            <h2 id="step-1"><StepTitle number="1" title={t('Who needs blood')} /></h2>
            <fieldset className="mt-4">
              <legend className="text-sm font-semibold text-slate-800">{t("Patient's blood group")}</legend>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {BLOOD_GROUPS.map((value) => (
                  <label key={value} className="relative">
                    <input type="radio" name="patient_group" value={value} checked={group === value} onChange={() => chooseGroup(value)} className="peer sr-only" />
                    <span className="flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white text-base font-bold text-slate-800 transition hover:border-red-400 peer-checked:border-red-600 peer-checked:bg-red-600 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-red-400 peer-focus-visible:ring-offset-2">
                      {value}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-4 space-y-1.5">
              <label htmlFor="need-city" className="block text-sm font-semibold text-slate-800">{t('City where blood is needed')}</label>
              <input
                id="need-city"
                type="text"
                value={city}
                maxLength={80}
                onChange={(event) => { setCityInput(event.target.value); setShown(PAGE_SIZE) }}
                aria-describedby="city-hint"
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
              />
              <span id="city-hint" className="block text-xs text-slate-600">{t('Donors in this city are listed first.')}</span>
            </div>
          </section>

          <section aria-labelledby="step-2" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="step-2"><StepTitle number="2" title={t('Choose donors')} /></h2>
              {group && choosable.length > 1 && room > 0 ? (
                <button type="button" onClick={chooseAll} className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400">
                  {allChosen ? t('Clear choice') : t('Choose all ({count})', { count: Math.min(choosable.length, room) })}
                </button>
              ) : null}
            </div>
            {status.error ? (
              <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                <p className="font-semibold">{t(status.error)}</p>
                <button type="button" onClick={() => refreshData()} className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">
                  <RefreshCw size={14} aria-hidden="true" /> {t('Retry')}
                </button>
              </div>
            ) : status.loading ? (
              <p role="status" className="mt-4 text-sm text-slate-600">{t('Loading the donor directory…')}</p>
            ) : !group ? (
              <p className="mt-4 text-sm text-slate-600">{t('Choose the blood group first.')}</p>
            ) : candidates.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-5 text-sm">
                <p className="font-semibold text-slate-900">{t('No available donors can give to this blood group right now.')}</p>
                <p className="mt-1 text-slate-600">{t('Contact a nearby blood bank directly. They keep their own stock and donor lists.')}</p>
              </div>
            ) : (
              <>
                <p className="mt-2 text-sm text-slate-600">{t('Compatible donors who are available. Contact details stay private until a donor accepts.')}</p>
                <fieldset className="mt-4">
                  <legend className="sr-only">{t('Donors to ask')}</legend>
                  <ul className="space-y-2">
                    {candidates.slice(0, shown).map((donor) => {
                      const asked = askedDonorIds.has(donor.id)
                      const checked = selectedIds.includes(donor.id)
                      const disabled = asked || (!checked && atLimit)
                      return (
                        <li key={donor.id}>
                          <label className={`flex min-h-[56px] items-center gap-3 rounded-xl border p-3 transition ${checked ? 'border-red-300 bg-red-50/60' : 'border-slate-200 bg-white'} ${disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer hover:border-red-200'}`}>
                            <input type="checkbox" checked={checked} disabled={disabled} onChange={() => toggle(donor.id)} aria-describedby={asked ? `asked-${donor.id}` : undefined} className="h-5 w-5 shrink-0 rounded border-slate-300 text-red-600 focus:ring-red-500" />
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-sm font-bold text-red-700" aria-hidden="true">{donor.blood_group}</span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5">
                                <span className="truncate font-semibold text-slate-900">{donor.name}</span>
                              </span>
                              <span className="block text-sm text-slate-600">{donor.blood_group} · {donor.city || t('City not shared')}</span>
                              {asked ? <span id={`asked-${donor.id}`} className="block text-xs font-semibold text-slate-700">{t('Already asked')}</span> : null}
                            </span>
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                </fieldset>
                {candidates.length > shown ? (
                  <button type="button" onClick={() => setShown(shown + PAGE_SIZE)} className="mt-3 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                    {t('Show more ({count} left)', { count: candidates.length - shown })}
                  </button>
                ) : null}
              </>
            )}
          </section>

          <section aria-labelledby="step-3" className="sticky bottom-[4.75rem] z-10 rounded-2xl border border-slate-200 bg-white p-4 shadow-lift md:bottom-4 sm:p-5">
            <h2 id="step-3" className="sr-only">{t('Send the request')}</h2>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p role="status" className="text-sm text-slate-700">
                {atLimit ? t('{count} chosen. Up to {max} requests can wait for an answer at once.', { count: selectedIds.length, max: MAX_WAITING_REQUESTS }) : t('{count} chosen', { count: selectedIds.length })}
              </p>
              <button type="button" disabled={!selectedDonors.length} onClick={() => setDialogDonors(selectedDonors)} className="min-h-[44px] rounded-lg bg-red-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-700 disabled:shadow-none">
                {t('Request selected donors')}
              </button>
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-32">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="text-base font-bold text-slate-900">{t('What happens next')}</h2>
            <ol className="mt-3 space-y-3 text-sm text-slate-700">
              {[
                t('Each donor you choose gets an alert.'),
                t('If a donor accepts, you both see contact details and can chat.'),
                t('Donate only at a licensed blood bank or hospital. Never pay or accept money for blood.'),
              ].map((text, index) => (
                <li key={text} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-50 text-xs font-bold text-red-700" aria-hidden="true">{index + 1}</span>
                  <span>{text}</span>
                </li>
              ))}
            </ol>
            <Link to="/dashboard#requests" className="mt-4 inline-flex min-h-[44px] items-center text-sm font-semibold text-red-700 underline">{t('See requests you sent')}</Link>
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

      <RequestDonorDialog
        open={Boolean(dialogDonors)}
        onClose={() => setDialogDonors(null)}
        donors={dialogDonors || []}
        initialBloodGroup={group}
        initialCity={city}
        onSent={(sentIds) => setSelectedIds((current) => current.filter((id) => !sentIds.includes(id)))}
      />
    </div>
  )
}

function StepTitle({ number, title }) {
  return (
    <span className="flex items-center gap-2.5 text-base font-bold text-slate-900">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white" aria-hidden="true">{number}</span>
      {title}
    </span>
  )
}
