import { useContext, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { AuthContext } from '../lib/auth.js'
import { useT } from '../lib/i18n.js'
import { formatDateTime, formatRelativeTime, friendlyError } from '../lib/utils.js'
import { CHIP_KINDS, groupByPerson, matchesChip } from '../lib/p2pApi.js'
import PersonAvatar from '../components/PersonAvatar.jsx'

// Labels are English keys translated at render (listed in chat.js INDIRECT).
const CHIPS = [
  { id: 'all', label: 'All', empty: '' },
  { id: 'requests', label: 'Requests', empty: 'No requests yet' },
  { id: 'accepted', label: 'Accepted', empty: 'No accepted requests yet' },
  { id: 'declined', label: 'Declined', empty: 'No declined requests' },
  { id: 'messages', label: 'Messages', empty: 'No messages yet' },
  { id: 'general', label: 'General', empty: 'No general updates' },
]

const KIND_TAGS = {
  REQUEST: { label: 'Request', className: 'bg-red-50 text-red-800' },
  ACCEPTED: { label: 'Accepted', className: 'bg-emerald-50 text-emerald-800' },
  DECLINED: { label: 'Declined', className: 'bg-slate-100 text-slate-700' },
  MESSAGE: { label: 'Message', className: 'bg-sky-50 text-sky-800' },
}

// Names the database fills in when a person has none; everything else is a real name.
const FALLBACK_NAMES = ['Donor', 'B Connect member']

// formatRelativeTime returns English with the number baked in ("5 min ago"),
// so match its patterns here and translate at render. Older dates come back
// as a formatted date and are shown as they are.
function relativeTime(t, value) {
  const text = formatRelativeTime(value)
  if (!text) return t('Recently')
  const match = /^(\d+) (min|h|d) ago$/.exec(text)
  if (!match) return t(text)
  const count = match[1]
  if (match[2] === 'min') return t('{count} min ago', { count })
  if (match[2] === 'h') return t('{count} h ago', { count })
  return t('{count} d ago', { count })
}

// The alert titles stored by the database are English sentences with names in
// them, so the preview line is rebuilt here from the alert kind instead.
function previewText(t, person, userId) {
  const note = person.last
  if (note) {
    const request = person.requests.find((r) => r.id === note.donation_request_id)
    if (note.kind === 'MESSAGE') return note.body
    if (note.kind === 'REQUEST' && request) return t('Asked you for {group} blood', { group: request.blood_group })
    if (note.kind === 'ACCEPTED') return t('Accepted your request. Open to see their contact details.')
    if (note.kind === 'DECLINED') return t('Cannot help right now. Try another donor.')
    return t(note.title)
  }
  const request = person.requests[0]
  if (!request) return ''
  return request.requester_id === userId
    ? t('You asked for {group} blood', { group: request.blood_group })
    : t('Asked you for {group} blood', { group: request.blood_group })
}

function unreadKinds(person) {
  return new Set(person.notes.filter((n) => n.status === 'unread').map((n) => n.kind || 'GENERAL'))
}

function chipCount(people, chip) {
  if (chip === 'all') return people.filter((p) => p.unread > 0).length
  const kinds = CHIP_KINDS[chip]
  return people.filter((p) => {
    const unread = unreadKinds(p)
    return kinds.some((kind) => unread.has(kind))
  }).length
}

export default function NotificationsPage() {
  const { user, notifications, requests, dataStatus, refreshData, markRead, realtimeStatus } = useContext(AuthContext)
  const t = useT()
  const [chip, setChip] = useState('all')
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)
  const status = dataStatus.notifications
  const userId = user?.id
  const unread = notifications.filter((note) => note.status === 'unread')

  const people = useMemo(() => groupByPerson(notifications, requests || [], userId), [notifications, requests, userId])
  const shown = people.filter((person) => matchesChip(person, chip))
  const activeChip = CHIPS.find((c) => c.id === chip)

  const handleMarkAll = async () => {
    setBusy(true)
    setMessage(null)
    try {
      await markRead()
    } catch (error) {
      // Kept in English and translated at render, so a language switch updates it.
      setMessage({ type: 'error', detail: friendlyError(error, 'Please try again.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{t('Notifications')}</h1>
            <p className="mt-1 text-sm text-slate-600">{unread.length ? t('{count} unread.', { count: unread.length }) : t('You’re all caught up.')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => refreshData()} disabled={status.loading} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:opacity-60">
              <RefreshCw size={14} aria-hidden="true" className={status.loading ? 'motion-safe:animate-spin' : ''} /> {t('Refresh')}
            </button>
            {unread.length ? (
              <button type="button" onClick={handleMarkAll} disabled={busy} className="min-h-[44px] rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-700">
                {t('Mark all as read')}
              </button>
            ) : null}
          </div>
        </div>
        {realtimeStatus === 'error' ? (
          <p role="status" className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">{t('Live updates are unavailable right now. Use Refresh to check for new alerts.')}</p>
        ) : null}
        {message ? <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{t('Could not update notifications.')} {t(message.detail)}</p> : null}
      </section>

      {/* Scrolls sideways on narrow phones instead of wrapping into two rows. */}
      <div role="group" aria-label={t('Filter notifications')} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {CHIPS.map((item) => {
          const count = chipCount(people, item.id)
          const active = chip === item.id
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setChip(item.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${active ? 'border-red-700 bg-red-700 text-white' : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'}`}
            >
              {t(item.label)}
              {count ? (
                <>
                  <span aria-hidden="true" className={`min-w-[1.25rem] rounded-full px-1.5 text-center text-xs font-bold leading-5 ${active ? 'bg-white text-red-800' : 'bg-red-600 text-white'}`}>{count}</span>
                  <span className="sr-only">{t('{count} unread', { count })}</span>
                </>
              ) : null}
            </button>
          )
        })}
      </div>

      <section aria-busy={status.loading} aria-label={t(activeChip.label)}>
        {status.error ? (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center text-sm text-red-800">
            <p className="font-semibold">{t(status.error)}</p>
            <button type="button" onClick={() => refreshData()} className="mt-4 min-h-[44px] rounded-lg bg-red-600 px-4 text-sm font-bold text-white hover:bg-red-700">{t('Retry')}</button>
          </div>
        ) : status.loading && people.length === 0 ? (
          <p role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">{t('Loading notifications…')}</p>
        ) : shown.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <p className="text-lg font-semibold text-slate-900">{chip === 'all' ? t('All caught up') : t(activeChip.empty)}</p>
            {chip === 'all' ? <p className="mt-2 text-sm text-slate-600">{t('You have no notifications right now.')}</p> : null}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {shown.map((person) => {
              const name = person.isSystem ? person.name : FALLBACK_NAMES.includes(person.name) ? t(person.name) : person.name
              const tag = person.last ? KIND_TAGS[person.last.kind] : null
              const isUnread = person.unread > 0
              return (
                <li key={person.id}>
                  <Link
                    to={`/messages/${person.id}`}
                    className={`flex min-h-[72px] items-center gap-3 px-4 py-3 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-red-600 ${isUnread ? 'bg-red-50/40' : ''}`}
                  >
                    <PersonAvatar id={person.id} name={name} isSystem={person.isSystem} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className={`truncate text-base text-slate-900 ${isUnread ? 'font-bold' : 'font-semibold'}`}>{name}</span>
                        <time dateTime={person.lastAt} title={formatDateTime(person.lastAt)} className={`shrink-0 text-xs ${isUnread ? 'font-semibold text-red-700' : 'text-slate-600'}`}>
                          {relativeTime(t, person.lastAt)}
                        </time>
                      </span>
                      <span className="mt-0.5 flex items-center gap-2">
                        {tag ? <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold ${tag.className}`}>{t(tag.label)}</span> : null}
                        <span className={`min-w-0 flex-1 truncate text-sm ${isUnread ? 'font-medium text-slate-900' : 'text-slate-600'}`}>{previewText(t, person, userId)}</span>
                        {isUnread ? (
                          <>
                            <span aria-hidden="true" className="min-w-[1.5rem] shrink-0 rounded-full bg-red-600 px-1.5 text-center text-xs font-bold leading-6 text-white">{person.unread}</span>
                            <span className="sr-only">{t('{count} unread', { count: person.unread })}</span>
                          </>
                        ) : null}
                      </span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
