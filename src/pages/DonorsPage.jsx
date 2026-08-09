import { useContext } from 'react';
import { Link } from 'react-router-dom';
import { AuthContext } from '../lib/auth.js';

export default function DonorsPage() {
  const { donors } = useContext(AuthContext);

  return (
    <div className="space-y-8">
      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-red-600">Nearby donors</p>
            <h1 className="mt-3 text-3xl font-semibold text-slate-900">Find verified blood donors</h1>
          </div>
          <Link to="/find-blood" className="rounded-full bg-red-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-red-700">
            Search matches
          </Link>
        </div>
      </section>

      <section className={donors.length === 0 ? "" : "grid gap-6 lg:grid-cols-2"}>
        {donors.length === 0 ? (
          <div className="rounded-[2rem] border border-slate-200 bg-white p-12 text-center shadow-sm">
            <p className="text-lg font-semibold text-slate-900">No registered donors found</p>
            <p className="mt-2 text-sm text-slate-500">Be the first to register as a donor to save lives in your community!</p>
            <Link to="/register" className="mt-6 inline-block rounded-full bg-red-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-red-700">
              Register Now
            </Link>
          </div>
        ) : (
          donors.map((donor) => (
            <Link key={donor.id} to={`/donor/${donor.id}`} className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm transition hover:border-red-200 hover:shadow-md">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-lg font-semibold text-red-600">
                    {donor.name?.charAt(0) || 'D'}
                  </div>
                  <div>
                    <p className="text-lg font-semibold text-slate-900">{donor.name}</p>
                    <p className="mt-1 text-sm text-slate-600">{donor.blood_group} • {donor.city}</p>
                  </div>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${donor.availability === 'Available' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                  {donor.availability}
                </span>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl bg-slate-50 p-3">
                  <p className="text-xs uppercase tracking-[0.24em] text-slate-400">Distance</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">{donor.distance_km} km</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-3">
                  <p className="text-xs uppercase tracking-[0.24em] text-slate-400">Donations</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">{donor.donation_count}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-3">
                  <p className="text-xs uppercase tracking-[0.24em] text-slate-400">Verified</p>
                  <p className="mt-2 text-sm font-semibold text-slate-900">{donor.verified ? 'Yes' : 'Pending'}</p>
                </div>
              </div>
              <div className="mt-5 flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                <span className="text-sm font-medium text-slate-700">Request donation</span>
                <span className="text-sm font-semibold text-red-600">Open profile →</span>
              </div>
            </Link>
          ))
        )}
      </section>
    </div>
  );
}
