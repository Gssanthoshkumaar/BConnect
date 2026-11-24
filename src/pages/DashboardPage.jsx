import { useContext } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Bell, Droplet, HeartPulse, Search, ShieldCheck, User } from 'lucide-react'
import { AuthContext } from '../lib/auth'
import { useT } from '../lib/i18n.js'
import RequestTimeline from '../components/RequestTimeline.jsx'
import { formatDateTime, requestDeadline } from '../lib/utils'

export default function DashboardPage() {
  const { profile, requests, notifications, dataStatus, refreshData } = useContext(AuthContext)
  const t = useT()
  const status = dataStatus.requests
  const unread = notifications.filter((n) => n.status === 'unread').length
  const openRequests = requests.filter((r) => !['FULFILLED', 'CANCELLED'].includes(r.status)).length
  const firstName = profile?.full_name?.split(' ')[0]
  const isAvailable = profile?.availability === 'Available'

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-slate-600">{t('Welcome back')}</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{firstName ? t('Hello, {name}', { name: firstName }) : t('Hello')}</h1>
        </div>
        <Link to="/request-blood" className="hidden items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 sm:inline-flex">
          <Droplet size={16} aria-hidden="true" /> {t('New blood request')}
        </Link>
      </section>

      <section aria-label={t('Quick actions')} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile to="/request-blood" icon={Droplet} label={t('Request blood')} detail={t('Send to a verified hospital')} accent />
        <Tile to="/find-blood" icon={Search} label={t('Find donors')} detail={t('Search by blood group')} />
        <Tile to="/notifications" icon={Bell} label={t('Alerts')} detail={unread ? t('{count} unread', { count: unread }) : t('All caught up')} badge={unread} />
        <Tile to="/profile" icon={User} label={t('Profile')} detail={isAvailable ? t('Listed as donor') : t('Not listed as donor')} />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section id="requests" className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-slate-900">{t('My requests')}</h2>
            {requests.length > 0 ? <span className="text-sm text-slate-600">{t('{open} in progress · {total} total', { open: openRequests, total: requests.length })}</span> : null}
          </div>

          {status.loading ? <p role="status" className="py-8 text-sm text-slate-600">{t('Loading your requests…')}</p> : null}
          {status.error ? (
            <div role="alert" className="mt-4 flex flex-col gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex gap-2"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />{t(status.error)} {t('Check your connection and try again.')}</p>
              <button type="button" onClick={() => refreshData()} className="self-start rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700">{t('Retry')}</button>
            </div>
          ) : null}
          {!status.loading && !status.error && requests.length === 0 ? (
            <div className="py-10 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-50 text-slate-500" aria-hidden="true"><HeartPulse size={24} /></span>
              <p className="mt-3 font-semibold text-slate-900">{t('No requests yet')}</p>
              <p className="mt-1 text-sm text-slate-600">{t('When you request blood, you can follow every step here.')}</p>
              <Link to="/request-blood" className="mt-4 inline-flex rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">{t('Create a request')}</Link>
            </div>
          ) : null}
          {!status.error && requests.length ? (
            <ul className="mt-4 space-y-3">
              {requests.map((request) => (
                <li key={request.id}>
                  <Link to={`/request/${request.id}`} className="block rounded-xl border border-slate-200 p-4 transition hover:border-red-200 hover:bg-red-50/30">
                    <div className="flex flex-col justify-between gap-2 sm:flex-row">
                      <div>
                        <h3 className="font-semibold text-slate-900">{request.blood_group} · {request.units === 1 ? t('{count} unit', { count: request.units }) : t('{count} units', { count: request.units })}</h3>
                        <p className="mt-0.5 text-sm text-slate-600">{request.hospital_name}, {request.city}</p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {t('Submitted {date}', { date: formatDateTime(request.created_at) })}{requestDeadline(request) ? ` · ${t('Required by {date}', { date: requestDeadline(request) })}` : ''}
                        </p>
                      </div>
                      <span className="self-start rounded-md bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-800">{t(request.emergency_level)}</span>
                    </div>
                    <div className="mt-3"><RequestTimeline status={request.status} /></div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <aside className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <h2 className="text-base font-bold text-slate-900">{t('Donor status')}</h2>
            <div className="mt-3 flex items-center gap-3">
              <span className={`flex h-12 w-12 items-center justify-center rounded-xl text-base font-bold ${profile?.blood_group ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600'}`} aria-hidden="true">
                {profile?.blood_group || '?'}
              </span>
              <div className="text-sm">
                <p className="font-semibold text-slate-900">{isAvailable ? t('Listed as available') : t('Not listed')}</p>
                <p className="text-slate-600">{isAvailable ? t('Hospitals can find you in the directory.') : t('You are hidden from the directory.')}</p>
              </div>
            </div>
            <Link to="/profile" className="mt-4 inline-flex w-full items-center justify-center rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">
              {isAvailable ? t('Manage availability') : t('List me as a donor')}
            </Link>
          </section>

          <section className="rounded-2xl bg-strip p-5 text-white">
            <h2 className="flex items-center gap-2 text-base font-bold"><ShieldCheck size={18} aria-hidden="true" /> {t('Urgent medical help?')}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-200">{t('B Connect is not an emergency service.')} {t('Call')} <a href="tel:112" className="font-semibold text-white underline">112</a> {t('or')} <a href="tel:108" className="font-semibold text-white underline">108</a>{t(', or go to the nearest hospital.')}</p>
          </section>
        </aside>
      </div>
    </div>
  )
}

function Tile(props) {
  const { to, label, detail, accent, badge } = props
  const Icon = props.icon
  return (
    <Link to={to} className={`relative flex min-w-0 flex-col gap-3 rounded-2xl border p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift sm:p-5 ${accent ? 'border-red-200 bg-red-50/60' : 'border-slate-200 bg-white'}`}>
      <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${accent ? 'bg-red-600 text-white' : 'bg-red-50 text-red-700'}`} aria-hidden="true">
        <Icon size={20} />
      </span>
      {/* Long Tamil words may break inside the card instead of spilling out. */}
      <span className="min-w-0 [overflow-wrap:anywhere]">
        <span className="block text-sm font-semibold leading-snug text-slate-900 sm:text-base">{label}</span>
        <span className="mt-0.5 block text-xs text-slate-600 sm:text-sm">{detail}</span>
      </span>
      {badge ? <span aria-hidden="true" className="absolute right-3 top-3 min-w-[22px] rounded-full bg-red-600 px-1.5 text-center text-xs font-bold leading-[22px] text-white">{badge}</span> : null}
    </Link>
  )
}
