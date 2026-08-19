import { useContext, useEffect, useState } from 'react'
import { AuthContext } from '../lib/auth.js'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient.js'
import { nextCoordinatorStatus, statusLabel } from '../lib/pilotWorkflow.js'
import { updatePilotRequestStatus } from '../lib/pilotApi.js'
import RequestTimeline from '../components/RequestTimeline.jsx'

export default function CoordinatorPage() {
  const { user } = useContext(AuthContext)
  const [membership, setMembership] = useState(null)
  const [requests, setRequests] = useState([])
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)

  const load = async () => {
    if (!user || !isSupabaseConfigured) {
      setLoading(false)
      return
    }
    setLoading(true)
    const { data: member, error: memberError } = await supabase
      .from('coordinator_memberships')
      .select('organization_id, role, status, pilot_organizations(display_name, city)')
      .eq('user_id', user.id)
      .eq('status', 'ACTIVE')
      .maybeSingle()
    if (memberError || !member) {
      setMembership(null)
      setLoading(false)
      return
    }
    setMembership(member)
    const { data, error } = await supabase
      .from('blood_requests')
      .select('id, blood_group, units, hospital_name, city, emergency_level, status, created_at, assigned_donor_id')
      .eq('partner_organization_id', member.organization_id)
      .order('created_at', { ascending: true })
    if (!error) setRequests(data || [])
    setLoading(false)
  }

  // Reload when the signed-in account changes; the queue loader is intentionally local to this page.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [user?.id])

  const advance = async (request) => {
    const next = nextCoordinatorStatus(request.status)
    if (!next) return
    if (next === 'MATCHED' && !request.assigned_donor_id) {
      setMessage('Assign a verified donor through the protected partner workflow before marking a request as matched.')
      return
    }
    try {
      await updatePilotRequestStatus(request, next)
      setMessage(`Request moved to ${statusLabel(next)}.`)
      await load()
    } catch {
      setMessage('The request could not be updated. Confirm your active coordinator membership and try again.')
    }
  }

  if (loading) return <div role="status" className="rounded-3xl bg-white p-8 text-sm text-slate-600">Loading pilot workspace…</div>
  if (!membership) return <div className="rounded-3xl border border-amber-200 bg-amber-50 p-8"><h1 className="text-2xl font-bold text-amber-950">Coordinator access required</h1><p className="mt-3 text-sm leading-6 text-amber-900">Ask the verified hospital or blood-bank partner to provision your coordinator membership through the protected operational workflow.</p></div>

  const organization = membership.pilot_organizations
  return <div className="space-y-6">
    <section className="rounded-3xl bg-slate-950 p-8 text-white shadow-sm"><p className="text-xs font-bold uppercase tracking-[0.28em] text-red-300">Verified partner workspace</p><h1 className="mt-3 text-3xl font-bold">{organization?.display_name || 'Pilot coordinator queue'}</h1><p className="mt-2 text-sm text-slate-300">Review minimum-necessary request details. Contact release and clinical eligibility remain outside this browser workflow.</p></section>
    {message ? <p role="status" className="rounded-2xl bg-slate-100 p-4 text-sm font-medium text-slate-700">{message}</p> : null}
    <section className="space-y-4">
      <h2 className="text-xl font-bold text-slate-900">Request review queue</h2>
      {requests.length ? requests.map((request) => <article key={request.id} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"><div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.24em] text-red-600">{request.emergency_level}</p><h3 className="mt-2 text-xl font-bold text-slate-900">{request.blood_group} · {request.units} unit{request.units === 1 ? '' : 's'}</h3><p className="mt-1 text-sm text-slate-600">{request.hospital_name} · {request.city}</p></div><button type="button" onClick={() => advance(request)} disabled={!nextCoordinatorStatus(request.status)} className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{nextCoordinatorStatus(request.status) ? `Mark ${nextCoordinatorStatus(request.status).toLowerCase()}` : 'Final state'}</button></div><div className="mt-5"><RequestTimeline status={request.status} /></div></article>) : <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-8 text-sm text-slate-600">No requests are awaiting this partner. New verified requests will appear here.</div>}
    </section>
  </div>
}
