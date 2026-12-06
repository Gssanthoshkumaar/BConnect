import { useContext } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Bell, Droplet, MessageCircle, Search, ShieldCheck, User } from 'lucide-react'
import { AuthContext } from '../lib/auth'
import { useT } from '../lib/i18n.js'
import { counterpart } from '../lib/p2pApi.js'
import { formatDateTime } from '../lib/utils'

const STATUS_CHIPS = {
  PENDING: { label: 'Waiting', className: 'bg-amber-50 text-amber-900' },
  ACCEPTED: { label: 'Accepted', className: 'bg-emerald-50 text-emerald-800' },
  DECLINED: { label: 'Declined', className: 'bg-slate-100 text-slate-700' },
  CANCELLED: { label: 'Closed', className: 'bg-slate-100 text-slate-700' },
}

export default function DashboardPage() {
  const { user, profile, requests, notifications, dataStatus, refreshData } = useContext(AuthContext)
  const t = useT()
  const status = dataStatus.requests
  const unread = notifications.filter((n) => n.status === 'unread').length
  const sent = requests.filter((request) => request.requester_id === user?.id)
  const received = requests.filter((request) => request.donor_id === user?.id && request.requester_id !== user?.id)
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
        <Tile to="/request-blood" icon={Droplet} label={t('Request blood')} detail={t('Ask donors directly')} accent />
        <Tile to="/find-blood" icon={Search} label={t('Find donors')} detail={t('Search by blood group')} />
        <Tile to="/notifications" icon={Bell} label={t('Alerts')} detail={unread ? t('{count} unread', { count: unread }) : t('All caught up')} badge={unread} />
        <Tile to="/profile" icon={User} label={t('Profile')} detail={isAvailable ? t('Listed as donor') : t('Not listed as donor')} />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section id="requests" aria-labelledby="requests-heading" className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
          <h2 id="requests-heading" className="sr-only">{t('Requests')}</h2>
          {status.loading ? <p role="status" className="py-8 text-sm text-slate-600">{t('Loading your requests…')}</p> : null}
          {status.error ? (
            <div role="alert" className="flex flex-col gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex gap-2"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />{t(status.error)} {t('Check your connection and try again.')}</p>
              <button type="button" onClick={() => refreshData()} className="min-h-[44px] self-start rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700">{t('Retry')}</button>
            </div>
          ) : null}
          {!status.loading && !status.error ? (
            <div className="space-y-8">
              <RequestList
                title={t('Requests I sent')}
                items={sent}
                userId={user?.id}
                empty={(
                  <>
                    <p>{t('You have not asked anyone yet.')}</p>
                    <Link to="/request-blood" className="mt-3 inline-flex min-h-[44px] items-center rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">{t('Request blood')}</Link>
                  </>
                )}
              />
              <RequestList
                title={t('Requests for me')}
                items={received}
                userId={user?.id}
                incoming
                empty={<p>{t('No one has asked you yet. Requests from people who need your blood group appear here.')}</p>}
              />
            </div>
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
                <p className="text-slate-600">{isAvailable ? t('People who need blood can find you in the directory.') : t('You are hidden from the directory.')}</p>
              </div>
            </div>
            <Link to="/profile" className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">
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

function RequestList({ title, items, userId, incoming, empty }) {
  const t = useT()
  const waiting = items.filter((request) => request.status === 'PENDING').length
  return (
    <section aria-label={title}>
      <div className="flex items-baseline justify-between gap-4 border-b border-slate-100 pb-3">
        <h3 className="text-lg font-bold text-slate-900">{title}</h3>
        {items.length ? <span className="text-sm text-slate-600">{t('{waiting} waiting · {total} total', { waiting, total: items.length })}</span> : null}
      </div>
      {items.length === 0 ? (
        <div className="py-6 text-sm text-slate-600">{empty}</div>
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((request) => {
            const other = counterpart(request, userId)
            const name = t(other.name)
            const chip = STATUS_CHIPS[request.status] || STATUS_CHIPS.CANCELLED
            return (
              <li key={request.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="font-semibold text-slate-900 [overflow-wrap:anywhere]">{name}</h4>
                    <p className="mt-0.5 text-sm text-slate-700">{request.blood_group} · {request.units === 1 ? t('{count} unit', { count: request.units }) : t('{count} units', { count: request.units })}</p>
                    <p className="mt-0.5 text-sm text-slate-600 [overflow-wrap:anywhere]">{[request.hospital_name, request.city].filter(Boolean).join(', ')}</p>
                    {request.needed_by ? <p className="mt-0.5 text-xs text-slate-600">{t('Needed by {date}', { date: formatDateTime(request.needed_by) })}</p> : null}
                  </div>
                  <span className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold ${chip.className}`}>{t(chip.label)}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {incoming && request.status === 'PENDING' ? (
                    <Link to={`/messages/${other.id}`} aria-label={t('Answer {name}', { name })} className="inline-flex min-h-[44px] items-center rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">{t('Answer')}</Link>
                  ) : null}
                  <Link to={`/messages/${other.id}`} aria-label={t('Open conversation with {name}', { name })} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                    <MessageCircle size={16} aria-hidden="true" /> {t('Open conversation')}
                  </Link>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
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
