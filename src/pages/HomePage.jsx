import { useContext, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthContext } from '../lib/auth'
import { useT } from '../lib/i18n.js'
import { BLOOD_GROUPS, compatibleDonorGroups } from '../lib/utils'
import { ArrowRight, Droplet, MapPin, Search, ShieldCheck, UserPlus } from 'lucide-react'
import QuoteCarousel from '../components/QuoteCarousel.jsx'

// English keys; translated at render so a language switch updates them.
const steps = [
  ['Find a donor', 'Search by blood group and city.'],
  ['Send a request', 'The donor gets an alert and can accept or decline.'],
  ['Connect', 'After they accept, you can call or chat and meet at a blood bank.'],
]

export default function HomePage() {
  const { locationInfo, profile, user, openLocationModal } = useContext(AuthContext)
  const navigate = useNavigate()
  const t = useT()
  const [bloodGroup, setBloodGroup] = useState('')
  const [city, setCity] = useState(locationInfo?.city || '')
  const [error, setError] = useState('')
  const groupRef = useRef(null)
  const signedIn = Boolean(user || profile)

  const search = (event) => {
    event.preventDefault()
    if (!bloodGroup) {
      setError('Choose the patient’s blood group.')
      // Take the user to the choice that is missing, not just show a message.
      groupRef.current?.querySelector('[role="radio"]')?.focus()
      return
    }
    const params = new URLSearchParams({ group: bloodGroup })
    const place = city.trim() || locationInfo?.city
    if (place) params.set('city', place)
    navigate(`/find-blood?${params}`)
  }

  return (
    <div className="space-y-10 sm:space-y-12">
      <section className="mx-auto max-w-3xl pt-2 text-center sm:pt-6">
        {/* This badge stays in English in every language, by the owner's choice. */}
        <p lang="en" className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-700 shadow-card">
          <ShieldCheck size={14} className="text-red-400" aria-hidden="true" /> Free · Direct · Private
        </p>
        <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-5xl">
          {t('Find blood donors,')} <span className="text-red-600">{t('fast')}</span>
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-base text-slate-600">
          {t("Choose the patient's blood group to find compatible donors and ask them directly.")}
        </p>

        <form onSubmit={search} noValidate className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-card sm:p-6">
          <fieldset>
            <legend className="text-sm font-semibold text-slate-900">{t("Patient's blood group")}</legend>
            <div ref={groupRef} className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-8" role="radiogroup" aria-label={t("Patient's blood group")} aria-required="true" aria-invalid={Boolean(error)} aria-describedby={error ? 'home-group-error' : undefined}>
              {BLOOD_GROUPS.map((group) => {
                const selected = bloodGroup === group
                return (
                  <button
                    key={group}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => { setBloodGroup(group); setError('') }}
                    className={`h-12 rounded-lg border text-base font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 ${selected
                      ? 'border-red-600 bg-red-600 text-white'
                      : 'border-slate-300 bg-white text-slate-800 hover:border-red-400'}`}
                  >
                    {group}
                  </button>
                )
              })}
            </div>
            <p className="mt-2 min-h-[1.25rem] text-xs text-slate-600" aria-live="polite">
              {bloodGroup ? <>{t('Can receive from')} <strong className="text-slate-800">{compatibleDonorGroups(bloodGroup).join(', ')}</strong></> : null}
            </p>
          </fieldset>

          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <label className="relative flex-1">
              <span className="sr-only">{t('City')}</span>
              <MapPin size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder={t('City (optional)')}
                maxLength={80}
                autoComplete="address-level2"
                className="h-12 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-base text-slate-900 outline-none placeholder:text-slate-500 focus:border-red-500 focus:ring-2 focus:ring-red-100"
              />
            </label>
            <button type="submit" className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-red-600 px-6 text-base font-semibold text-white transition hover:bg-red-700">
              <Search size={18} aria-hidden="true" /> {t('Find donors')}
            </button>
          </div>
          {error ? <p id="home-group-error" role="alert" className="mt-2 text-sm font-medium text-red-700">{t(error)}</p> : null}
          {!locationInfo?.city ? (
            <button type="button" onClick={openLocationModal} className="mt-1 inline-flex min-h-[44px] items-center text-sm font-medium text-red-700 underline-offset-4 hover:underline">
              {t('Use my current city')}
            </button>
          ) : null}
        </form>
      </section>

      <QuoteCarousel />

      <section aria-label={t('Get started')} className="mx-auto grid max-w-3xl gap-3 sm:grid-cols-2">
        <ActionCard to={signedIn ? '/request-blood' : '/login'} icon={Droplet} title={t('Request blood')} text={t('Ask a compatible donor directly.')} primary />
        <ActionCard to={signedIn ? '/profile' : '/register'} icon={UserPlus} title={signedIn ? t('Donor availability') : t('Become a donor')} text={signedIn ? t('Choose whether people can send you requests.') : t('Register in a few minutes.')} />
      </section>

      <section aria-labelledby="how-heading" className="mx-auto max-w-3xl">
        <h2 id="how-heading" className="text-center text-lg font-bold text-slate-900">{t('How it works')}</h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-3">
          {steps.map(([title, text], index) => (
            <li key={title} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:block sm:text-center">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-sm font-bold text-red-700 sm:mx-auto" aria-hidden="true">{index + 1}</span>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 sm:mt-2">{t(title)}</h3>
                <p className="mt-0.5 text-sm text-slate-600">{t(text)}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-center text-sm">
          <Link to="/safety" className="font-semibold text-red-700 hover:underline">{t('Who can donate, and blood compatibility')}</Link>
        </p>
      </section>
    </div>
  )
}

function ActionCard(props) {
  const { to, title, text, primary } = props
  const Icon = props.icon
  return (
    <Link to={to} className={`group flex items-center gap-4 rounded-2xl border p-4 shadow-card transition hover:shadow-lift sm:p-5 ${primary ? 'border-red-200 bg-red-50/60' : 'border-slate-200 bg-white'}`}>
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${primary ? 'bg-red-600 text-white' : 'bg-red-50 text-red-700'}`} aria-hidden="true">
        <Icon size={22} />
      </span>
      <span className="flex-1">
        <span className="block text-base font-bold text-slate-900">{title}</span>
        <span className="block text-sm text-slate-600">{text}</span>
      </span>
      <ArrowRight size={18} className="shrink-0 text-red-700 transition group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  )
}
