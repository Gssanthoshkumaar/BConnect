export default function AdminRequestsPage() {
  return (
    <div className="space-y-8">
      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm uppercase tracking-[0.3em] text-red-600">Admin requests</p>
        <h1 className="mt-3 text-3xl font-semibold text-slate-900">Review blood requests</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">Verify request details, remove fake submissions, and approve emergency alerts.</p>
      </section>
    </div>
  )
}
