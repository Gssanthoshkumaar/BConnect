import { useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'
import { useT } from '../lib/i18n.js'
import { formatDateTime, formatRelativeTime, friendlyError } from '../lib/utils.js'
import { RefreshCw } from 'lucide-react'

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

export default function NotificationsPage() {
  const { notifications, dataStatus, refreshData, markRead, realtimeStatus } = useContext(AuthContext)
  const t = useT()
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)
  const status = dataStatus.notifications
  const unread = notifications.filter((note) => note.status === 'unread')

  const handleMarkRead = async (ids) => {
    setBusy(true)
    setMessage(null)
    try {
      await markRead(ids)
    } catch (error) {
      // Kept in English and translated at render, so a language switch updates it.
      setMessage({ type: 'error', detail: friendlyError(error, 'Please try again.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{t('Notifications')}</h1>
            <p className="mt-1 text-sm text-slate-600">{t('Updates about your requests.')} {unread.length ? t('{count} unread.', { count: unread.length }) : t('You’re all caught up.')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => refreshData()} disabled={status.loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60">
              <RefreshCw size={14} aria-hidden="true" className={status.loading ? 'motion-safe:animate-spin' : ''} /> {t('Refresh')}
            </button>
            {unread.length ? (
              <button type="button" onClick={() => handleMarkRead()} disabled={busy} className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-700">
                {t('Mark all as read ({count})', { count: unread.length })}
              </button>
            ) : null}
          </div>
        </div>
        {realtimeStatus === 'error' ? (
          <p role="status" className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">{t('Live updates are unavailable right now. Use Refresh to check for new alerts.')}</p>
        ) : null}
        {message ? <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{t('Could not update notifications.')} {t(message.detail)}</p> : null}
      </section>

      <section className="grid gap-4" aria-busy={status.loading}>
        {status.error ? (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center text-sm text-red-800">
            <p className="font-semibold">{t(status.error)}</p>
            <button type="button" onClick={() => refreshData()} className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700">{t('Retry')}</button>
          </div>
        ) : status.loading && notifications.length === 0 ? (
          <p role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">{t('Loading notifications…')}</p>
        ) : notifications.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
            <p className="text-lg font-semibold text-slate-900">{t('All caught up')}</p>
            <p className="mt-2 text-sm text-slate-600">{t('You have no notifications right now.')}</p>
          </div>
        ) : (
          <ul className="grid gap-4">
            {notifications.map((note) => {
              const isUnread = note.status === 'unread'
              return (
                <li key={note.id} className={`rounded-2xl border p-6 shadow-sm ${isUnread ? 'border-red-200 bg-red-50' : 'border-slate-200 bg-white'}`}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {isUnread ? <><span className="mr-2 inline-block h-2 w-2 rounded-full bg-red-600 align-middle" aria-hidden="true" /><span className="sr-only">{t('Unread:')} </span></> : null}
                        {note.title}
                      </p>
                      <p className="mt-2 text-sm text-slate-700">{note.body}</p>
                      {note.request_id ? <Link to={`/request/${note.request_id}`} className="mt-2 inline-block text-xs font-bold text-red-700 underline">{t('View request')}</Link> : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end">
                      <time dateTime={note.created_at} title={formatDateTime(note.created_at)} className="text-xs text-slate-600">{relativeTime(t, note.created_at)}</time>
                      {isUnread ? (
                        <button type="button" onClick={() => handleMarkRead([note.id])} disabled={busy} className="rounded-full border border-red-200 bg-white px-3 py-1 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-60">
                          {t('Mark as read')}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
