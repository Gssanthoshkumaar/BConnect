import { useContext } from 'react'
import { AuthContext } from '../lib/auth.js'

export default function DonationHistoryPage() {
  const { history } = useContext(AuthContext)

  return (
    <div className="space-y-8">
      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm uppercase tracking-[0.3em] text-red-600">Donation history</p>
        <h1 className="mt-3 text-3xl font-semibold text-slate-900">Your completed donations</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Track verified donations, points awarded, and the progress of your volunteer impact.</p>
      </section>
      
      <section className="grid gap-4">
        {history.length === 0 ? (
          <div className="rounded-[2rem] border border-slate-200 bg-white p-12 text-center shadow-sm">
            <p className="text-lg font-semibold text-slate-900">No donations recorded yet</p>
            <p className="mt-2 text-sm text-slate-500">Your contribution record is empty. Start helping out to build your history!</p>
          </div>
        ) : (
          history.map((item) => (
            <div key={item.id} className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm text-slate-500">{item.donor_name || item.recipient_name || 'Volunteer'}</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">{item.blood_group}</p>
                </div>
                <div className="text-sm text-slate-500">
                  {item.donation_date ? new Date(item.donation_date).toLocaleDateString() : (item.date || 'Recent')}
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between gap-4 text-sm text-slate-600">
                <span>{item.status || 'COMPLETED'}</span>
                <span>{item.points || 0} pts</span>
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  )
}
