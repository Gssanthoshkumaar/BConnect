import { useContext } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'

export default function RequestsPage() {
  const { requests } = useContext(AuthContext)

  return (
    <div className="space-y-8">
      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-red-600">My requests</p>
            <h1 className="mt-3 text-3xl font-semibold text-slate-900">Manage blood requests</h1>
          </div>
          <Link to="/request-blood" className="rounded-full bg-red-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-red-700">Create new request</Link>
        </div>
      </section>
      
      <section className="grid gap-6">
        {requests.length === 0 ? (
          <div className="rounded-[2rem] border border-slate-200 bg-white p-12 text-center shadow-sm">
            <p className="text-lg font-semibold text-slate-900">No active blood requests</p>
            <p className="mt-2 text-sm text-slate-500">There are no active urgent blood requests at the moment.</p>
            <Link to="/request-blood" className="mt-6 inline-block rounded-full bg-red-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-red-700">
              Request Blood Support
            </Link>
          </div>
        ) : (
          requests.map((request) => (
            <Link key={request.id} to={`/request/${request.id}`} className="block rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm hover:border-red-200">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-lg font-semibold text-slate-900">{request.blood_group} • {request.units} units</p>
                  <p className="mt-2 text-sm text-slate-600">{request.hospital_name}, {request.city}</p>
                </div>
                <span className={`rounded-full px-4 py-2 text-sm font-semibold ${request.emergency_level === 'HIGH' ? 'bg-red-100 text-red-700' : request.emergency_level === 'MEDIUM' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-700'}`}>{request.emergency_level}</span>
              </div>
              <p className="mt-4 text-sm text-slate-600">{request.additional_info || request.additional_notes}</p>
            </Link>
          ))
        )}
      </section>
    </div>
  )
}
