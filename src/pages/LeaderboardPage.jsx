import { useContext } from 'react'
import { AuthContext } from '../lib/auth.js'

export default function LeaderboardPage() {
  const { donors } = useContext(AuthContext)
  
  // Sort donors by points in descending order
  const sortedDonors = [...donors].sort((a, b) => (b.points || 0) - (a.points || 0))

  return (
    <div className="space-y-8">
      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm uppercase tracking-[0.3em] text-red-600">Leaderboard</p>
        <h1 className="mt-3 text-3xl font-semibold text-slate-900">Top donors</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">A public leaderboard for donors who opt in to share achievements while preserving privacy.</p>
      </section>
      
      {sortedDonors.length === 0 ? (
        <div className="rounded-[2rem] border border-slate-200 bg-white p-12 text-center shadow-sm">
          <p className="text-lg font-semibold text-slate-900">No leaderboard entries yet</p>
          <p className="mt-2 text-sm text-slate-500">As donors gain points from verified donations, they will appear here!</p>
        </div>
      ) : (
        <section className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm">
          <div className="grid grid-cols-[1fr_140px_140px_140px] gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4 text-sm uppercase tracking-[0.28em] text-slate-500">
            <span>Donor</span>
            <span>Donations</span>
            <span>Points</span>
            <span>Badges</span>
          </div>
          {sortedDonors.map((donor, index) => (
            <div key={donor.id} className="grid grid-cols-[1fr_140px_140px_140px] gap-4 px-6 py-5 text-sm text-slate-700 even:bg-slate-50">
              <div>
                <p className="font-semibold text-slate-900">#{index + 1} {donor.name}</p>
                <p className="text-xs text-slate-500">{donor.city} • {donor.blood_group}</p>
              </div>
              <div className="font-semibold">{donor.donation_count || 0}</div>
              <div className="font-semibold">{donor.points || 0}</div>
              <div className="text-xs text-slate-500">{(donor.badges || []).join(', ')}</div>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
