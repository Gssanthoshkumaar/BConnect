export default function AdminPage() {
  return (
    <div className="space-y-8">
      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm uppercase tracking-[0.3em] text-red-600">Admin dashboard</p>
        <h1 className="mt-3 text-3xl font-semibold text-slate-900">B Connect administration</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Review users, verify requests, and manage reports to keep the platform safe during emergencies.</p>
      </section>
      <section className="grid gap-6 sm:grid-cols-3">
        {['Users', 'Requests', 'Reports'].map((label) => (
          <div key={label} className="rounded-[2rem] border border-slate-200 bg-slate-50 p-6 shadow-sm">
            <p className="text-sm font-semibold text-slate-900">{label}</p>
            <p className="mt-3 text-sm text-slate-600">Manage {label.toLowerCase()} and verify critical platform actions.</p>
          </div>
        ))}
      </section>
    </div>
  )
}
