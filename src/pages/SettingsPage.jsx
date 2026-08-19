export default function SettingsPage() {
  return (
    <div className="space-y-8">
      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <div>
          <p className="text-sm uppercase tracking-[0.3em] text-red-600">Settings</p>
          <h1 className="mt-3 text-3xl font-semibold text-slate-900">Pilot preferences</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">Manage browser notification preferences while the verified-partner pilot is active.</p>
        </div>
        <div className="mt-8 space-y-6">
          <div className="rounded-3xl bg-slate-50 p-6">
            <p className="text-sm font-semibold text-slate-700">Notification preferences</p>
            <p className="mt-3 text-sm text-slate-500">Browser and in-app alerts are limited to your reviewed request updates. Donor contact details are never included in notifications.</p>
          </div>
        </div>
      </section>
    </div>
  )
}
