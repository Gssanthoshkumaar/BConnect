import { useContext } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'

export default function DonorDetailPage() {
  const { id } = useParams()
  const { donors } = useContext(AuthContext)
  const donor = donors.find((item) => item.id === id)

  if (!donor) {
    return (
      <div className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-lg font-semibold text-slate-900">Donor not found</p>
        <p className="mt-3 text-sm text-slate-600">This donor profile may no longer be available.</p>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-3xl bg-red-50 text-3xl font-semibold text-red-600 shrink-0" aria-hidden="true">
            {donor.name?.charAt(0) || 'D'}
          </div>
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-red-600">Donor directory entry</p>
            <h1 className="mt-3 text-3xl font-semibold text-slate-900">{donor.name}</h1>
            <p className="mt-3 text-sm text-slate-600">{donor.blood_group} · {donor.city || 'City not shared'}</p>
          </div>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <Info label="Availability" value={donor.availability || 'Not shared'} />
          <Info label="Partner review" value={donor.verified ? 'Directory eligibility reviewed' : 'Pending partner review'} />
        </div>
      </section>

      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">Request coordinator review</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          B Connect does not show phone numbers, addresses, email addresses, or health information in the donor directory. A verified coordinator should confirm any match before contact details are shared.
        </p>
        <Link to="/request-blood" className="mt-6 inline-flex rounded-full bg-red-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700">Create a protected request</Link>
      </section>
    </div>
  )
}

function Info({ label, value }) {
  return (
    <div className="rounded-3xl bg-slate-50 p-5">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-lg font-semibold text-slate-900">{value}</p>
    </div>
  )
}
