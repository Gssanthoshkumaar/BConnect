import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, HeartPulse } from 'lucide-react'
import { AuthContext } from '../lib/auth'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient'
import RequestTimeline from '../components/RequestTimeline.jsx'

export default function DashboardPage() {
  const { profile } = useContext(AuthContext)
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const loadRequests = async () => {
      if (!profile?.id || !isSupabaseConfigured) {
        setLoading(false)
        return
      }

      setLoading(true)
      setError('')
      const { data, error: queryError } = await supabase
        .from('blood_requests')
        .select('id, blood_group, units, hospital_name, city, emergency_level, status, created_at')
        .eq('requester_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(5)

      if (queryError) setError('Your pilot requests could not be loaded. Check your connection and try again.')
      else setRequests(data || [])
      setLoading(false)
    }

    loadRequests()
  }, [profile?.id])

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="rounded-3xl border border-red-100 bg-gradient-to-br from-red-600 to-rose-500 p-6 text-white shadow-sm sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.28em] text-red-100">Verified-partner pilot</p>
        <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">Hello, {profile?.full_name || 'there'}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-red-50">Requests are reviewed by the verified hospital or blood-bank partner. Direct donor contact remains private until the coordinator approves a match.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link to="/request-blood" className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-red-700 shadow-sm hover:bg-red-50">Create a request</Link>
          <Link to="/safety" className="rounded-full border border-white/60 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/10">Emergency guidance</Link>
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-red-600">Live request status</p>
            <h2 className="mt-1 text-xl font-bold text-slate-900">Your pilot requests</h2>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">{requests.length} visible</span>
        </div>

        {loading ? <p role="status" className="py-8 text-sm text-slate-600">Loading your requests…</p> : null}
        {error ? <p role="alert" className="mt-4 flex gap-2 rounded-2xl bg-red-50 p-4 text-sm text-red-800"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />{error}</p> : null}
        {!loading && !error && requests.length === 0 ? <div className="py-10 text-center"><HeartPulse className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-3 font-semibold text-slate-900">No pilot requests yet</p><p className="mt-1 text-sm text-slate-600">Create a consent-backed request for the verified partner to review.</p></div> : null}
        {!loading && !error && requests.length ? <div className="mt-5 space-y-4">{requests.map((request) => <article key={request.id} className="rounded-2xl bg-slate-50 p-5"><div className="flex flex-col justify-between gap-2 sm:flex-row"><div><h3 className="font-bold text-slate-900">{request.blood_group} · {request.units} unit{request.units === 1 ? '' : 's'}</h3><p className="mt-1 text-sm text-slate-600">{request.hospital_name}, {request.city}</p></div><span className="self-start rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">{request.emergency_level}</span></div><div className="mt-4"><RequestTimeline status={request.status} /></div></article>)}</div> : null}
      </section>

      <section className="rounded-3xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
        <h2 className="text-lg font-bold">Need urgent medical help?</h2>
        <p className="mt-2 text-sm leading-6">B Connect is not an emergency dispatch service. Contact the treating hospital or local emergency service immediately; the partner will use its named escalation path for submitted requests.</p>
      </section>
    </div>
  )
}
