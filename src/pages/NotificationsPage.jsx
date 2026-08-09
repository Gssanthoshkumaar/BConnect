import { useContext } from 'react'
import { AuthContext } from '../lib/auth.js'

export default function NotificationsPage() {
  const { notifications } = useContext(AuthContext)

  return (
    <div className="space-y-8">
      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm uppercase tracking-[0.3em] text-red-600">Notifications</p>
        <h1 className="mt-3 text-3xl font-semibold text-slate-900">Emergency alerts and updates</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Stay informed about urgent requests and donation coordination items that need your attention.</p>
      </section>
      
      <section className="grid gap-4">
        {notifications.length === 0 ? (
          <div className="rounded-[2rem] border border-slate-200 bg-white p-12 text-center shadow-sm">
            <p className="text-lg font-semibold text-slate-900">All caught up!</p>
            <p className="mt-2 text-sm text-slate-500">You don't have any notifications or community alerts at this time.</p>
          </div>
        ) : (
          notifications.map((note) => (
            <article key={note.id} className={`rounded-[2rem] border p-6 shadow-sm ${note.status === 'unread' ? 'border-red-100 bg-red-50' : 'border-slate-200 bg-white'}`}>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{note.title}</p>
                  <p className="mt-2 text-sm text-slate-600">{note.body}</p>
                </div>
                <span className="text-sm text-slate-500">{note.time || 'Recent'}</span>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  )
}
