import { useContext, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthContext } from '../lib/auth'

const howItWorks = [
  { title: 'Submit with consent', description: 'Share only the information needed for the verified partner to review your request.' },
  { title: 'Partner review', description: 'A named hospital or blood-bank coordinator validates the request and follows its escalation process.' },
  { title: 'Approved coordination', description: 'Donor suitability and the match are confirmed through the protected partner workflow.' },
  { title: 'Hospital fulfilment', description: 'The treating hospital confirms the outcome; B Connect is not an emergency dispatch service.' },
]

export default function HomePage() {
  const { locationInfo, locationPreference, profile } = useContext(AuthContext)
  const navigate = useNavigate()
  const [bloodGroup, setBloodGroup] = useState('O+')
  const [distance, setDistance] = useState('5')
  const [emergency, setEmergency] = useState('Any')

  const locationText = useMemo(() => {
    if (locationInfo?.city) return `Showing donors near ${locationInfo.city}`
    if (locationPreference === 'enabled') return 'Showing donors near your area'
    return 'Enable location to find donors near you.'
  }, [locationInfo, locationPreference])

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    navigate(`/find-blood?group=${encodeURIComponent(bloodGroup)}&distance=${distance}`)
  }

  return (
    <div className="space-y-6 sm:space-y-10">
      {/* Hero Banner */}
      <section className="rounded-3xl sm:rounded-[2rem] border border-slate-200 bg-white p-6 sm:p-8 lg:p-12 shadow-sm">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-4">
            <p className="inline-flex rounded-full bg-red-50 px-3.5 py-1 text-xs font-bold uppercase tracking-[0.28em] text-red-600">
              Emergency blood support
            </p>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl leading-tight">
              Find Blood. <span className="text-red-600">Save a Life.</span>
            </h1>
            <p className="text-xs sm:text-base leading-relaxed text-slate-600">
              Find verified donors through a protected directory. B Connect keeps direct contact information private until a verified coordinator confirms the match.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full border border-red-100 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700">
              <span className="inline-flex h-2 w-2 rounded-full bg-red-600 animate-pulse" />
              <span>{locationText}</span>
            </div>
            <div className="pt-2 flex flex-col sm:flex-row gap-3">
              <Link to={profile ? '/request-blood' : '/login'} className="w-full sm:w-auto text-center rounded-2xl bg-red-600 px-6 py-3.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-red-700 transition">
                {profile ? 'Create protected emergency request' : 'Sign in to create emergency request'}
              </Link>
              <Link to="/donors" className="w-full sm:w-auto text-center rounded-2xl border border-red-100 bg-white px-6 py-3.5 text-xs sm:text-sm font-semibold text-red-600 shadow-sm hover:bg-red-50 transition">
                Browse safe donor directory
              </Link>
            </div>
            <p className="text-xs leading-5 text-slate-500">For a life-threatening emergency, contact local emergency services or the hospital immediately; B Connect is not an emergency dispatch service.</p>
          </div>

          <aside className="max-w-sm rounded-3xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-amber-700">Pilot status</p>
            <h2 className="mt-2 text-xl font-bold">Operational metrics will be published only after partner verification.</h2>
            <p className="mt-3 text-sm leading-6">We do not show unsupported donor, donation, or lives-saved counts during the controlled pilot.</p>
          </aside>
        </div>
      </section>

      {/* Emergency Quick Search & How It Works */}
      <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="border-b border-slate-100 pb-3">
            <p className="text-xs font-bold uppercase tracking-[0.28em] text-red-600">Quick Match Search</p>
            <h2 className="text-lg font-bold text-slate-900 mt-1">Find Compatible Donors Nearby</h2>
          </div>

          <form onSubmit={handleSearchSubmit} className="space-y-4">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <label className="space-y-1.5">
                <span className="text-xs font-bold text-slate-700">Blood Group</span>
                <select
                  value={bloodGroup}
                  onChange={(event) => setBloodGroup(event.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                >
                  <option>O+</option>
                  <option>A+</option>
                  <option>B+</option>
                  <option>AB+</option>
                  <option>O-</option>
                  <option>A-</option>
                  <option>B-</option>
                  <option>AB-</option>
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-bold text-slate-700">Current City</span>
                <div className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs sm:text-sm text-slate-700 truncate">
                  📍 {locationInfo?.city || 'Chennai'}
                </div>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-bold text-slate-700">Max Search Distance</span>
                <select
                  value={distance}
                  onChange={(event) => setDistance(event.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                >
                  <option value="3">Within 3 km</option>
                  <option value="5">Within 5 km</option>
                  <option value="10">Within 10 km</option>
                  <option value="20">Within 20 km</option>
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-bold text-slate-700">Emergency Urgency</span>
                <select
                  value={emergency}
                  onChange={(event) => setEmergency(event.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                >
                  <option value="Any">Any Emergency Level</option>
                  <option value="HIGH">HIGH (Urgent Surgery)</option>
                  <option value="MEDIUM">MEDIUM (Scheduled)</option>
                </select>
              </label>
            </div>

            <button
              type="submit"
              className="w-full rounded-2xl bg-red-600 px-6 py-3.5 text-xs sm:text-sm font-bold text-white shadow-sm transition hover:bg-red-700 active:scale-[0.99]"
            >
              Search Compatible Donors
            </button>
          </form>
        </div>

        {/* How It Works */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-[0.28em] text-red-600">How It Works</p>
          <div className="mt-4 space-y-3.5">
            {howItWorks.map((step, index) => (
              <div key={step.title} className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5">
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-600 text-xs font-bold text-white shrink-0">
                    {index + 1}
                  </div>
                  <div>
                    <p className="text-xs sm:text-sm font-bold text-slate-900">{step.title}</p>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">{step.description}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA & Safety Note */}
      <section className="rounded-3xl border border-slate-200 bg-slate-900 p-6 sm:p-8 text-white shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-red-400">Join Community</p>
            <h2 className="mt-2 text-xl sm:text-2xl font-bold">Become a donor. Save someone&apos;s life.</h2>
            <p className="mt-2 text-xs sm:text-sm text-slate-300">Register in under 2 minutes to make a difference when nearby patients need urgent support.</p>
          </div>
          <Link to="/register" className="shrink-0 rounded-2xl bg-red-600 px-6 py-3 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-red-700 text-center">
            Register as Donor
          </Link>
        </div>
      </section>
    </div>
  )
}

