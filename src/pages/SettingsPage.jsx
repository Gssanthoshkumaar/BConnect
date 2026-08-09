import { useState } from 'react'

export default function SettingsPage() {
  const [hideLeaderboard, setHideLeaderboard] = useState(false)
  return (
    <div className="space-y-8">
      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <div>
          <p className="text-sm uppercase tracking-[0.3em] text-red-600">Settings</p>
          <h1 className="mt-3 text-3xl font-semibold text-slate-900">Privacy and notification controls</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">Manage your public visibility, notification preferences, and account safety settings.</p>
        </div>
        <div className="mt-8 space-y-6">
          <div className="rounded-3xl bg-slate-50 p-6">
            <label className="flex items-center justify-between gap-4 text-sm font-medium text-slate-700">
              <span>Hide profile on leaderboard</span>
              <input type="checkbox" checked={hideLeaderboard} onChange={(event) => setHideLeaderboard(event.target.checked)} className="h-5 w-5 rounded border-slate-300 text-red-600 focus:ring-red-500" />
            </label>
            <p className="mt-3 text-sm text-slate-500">Choose whether your achievements appear in the public donor leaderboard.</p>
          </div>
          <div className="rounded-3xl bg-slate-50 p-6">
            <p className="text-sm font-semibold text-slate-700">Notification preferences</p>
            <p className="mt-3 text-sm text-slate-500">Browser and in-app alerts for urgent requests, accepted donations, and status updates.</p>
          </div>
        </div>
      </section>
    </div>
  )
}
