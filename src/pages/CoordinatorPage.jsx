import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient.js'
import { nextCoordinatorStatus, statusLabel } from '../lib/pilotWorkflow.js'
import { isMatchReady, updatePilotRequestStatus } from '../lib/pilotApi.js'
import { friendlyError, requestDeadline } from '../lib/utils.js'
import RequestTimeline from '../components/RequestTimeline.jsx'
import { useT } from '../lib/i18n.js'

const actionLabel = {
  REVIEWED: 'Mark reviewed',
  MATCHED: 'Mark matched',
  CONFIRMED: 'Mark confirmed',
  FULFILLED: 'Mark fulfilled',
}

// Messages are kept in English with their values and translated when shown,
// so switching language also changes a message already on screen.
function translateMessage(t, text, vars) {
  if (!vars) return t(text)
  return t(text, Object.fromEntries(Object.entries(vars).map(([key, value]) => [key, typeof value === 'string' ? t(value) : value])))
}

export default function CoordinatorPage() {
  const { user } = useContext(AuthContext)
  const [membership, setMembership] = useState(null)
  const [requests, setRequests] = useState([])
  const [matchReady, setMatchReady] = useState({})
  const [message, setMessage] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const loadedOnce = useRef(false)
  const [busyId, setBusyId] = useState(null)
  const [needsTwoStep, setNeedsTwoStep] = useState(false)
  const t = useT()

  const load = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setLoading(false)
      return
    }
    // First load shows the page placeholder; later refreshes keep the queue on
    // screen and only mark the Refresh button busy.
    if (loadedOnce.current) setRefreshing(true)
    else setLoading(true)
    setLoadError('')
    const done = () => { loadedOnce.current = true; setLoading(false); setRefreshing(false) }
    const { data: member, error: memberError } = await supabase
      .from('coordinator_memberships')
      .select('organization_id, role, status, pilot_organizations(display_name, city)')
      .eq('user_id', user.id)
      .eq('status', 'ACTIVE')
      .limit(1)
      .maybeSingle()
    if (memberError) {
      setLoadError('Your coordinator access could not be checked. Check your connection and retry.')
      done()
      return
    }
    if (!member) {
      setMembership(null)
      done()
      return
    }
    setMembership(member)
    // The database shows the queue only to a session that passed two-step
    // verification, so say what to do instead of showing an empty queue.
    const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (assurance?.currentLevel !== 'aal2') {
      setNeedsTwoStep(true)
      done()
      return
    }
    setNeedsTwoStep(false)
    const { data, error } = await supabase
      .from('blood_requests')
      .select('id, blood_group, units, hospital_name, city, emergency_level, status, created_at, required_by, assigned_donor_id')
      .eq('partner_organization_id', member.organization_id)
      .not('status', 'in', '(FULFILLED,CANCELLED)')
      .order('created_at', { ascending: true })
      .limit(200)
    if (error) {
      setLoadError('The request queue could not be loaded. Check your connection and retry.')
      done()
      return
    }
    const queue = data || []
    setRequests(queue)
    // Ask the database whether each REVIEWED request has its protected approvals.
    const reviewed = queue.filter((request) => request.status === 'REVIEWED')
    const readiness = await Promise.all(reviewed.map((request) => isMatchReady(request.id).then((ready) => [request.id, ready]).catch(() => [request.id, false])))
    setMatchReady(Object.fromEntries(readiness))
    done()
  }, [user])

  useEffect(() => { load() }, [load])

  const advance = async (request) => {
    const next = nextCoordinatorStatus(request.status)
    if (!next) return
    setBusyId(request.id)
    setMessage(null)
    try {
      await updatePilotRequestStatus(request, next)
      setMessage({ type: 'success', text: 'Request moved to “{status}”.', vars: { status: statusLabel(next) } })
      await load()
    } catch (error) {
      setMessage({ type: 'error', text: 'The request could not be updated. {reason}', vars: { reason: friendlyError(error, 'Confirm your coordinator membership and try again.') } })
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <div role="status" className="rounded-3xl bg-white p-8 text-sm text-slate-600">{t('Loading pilot workspace…')}</div>
  if (loadError) {
    return (
      <div role="alert" className="rounded-3xl border border-red-200 bg-red-50 p-8 text-sm text-red-800">
        <p className="font-semibold">{t(loadError)}</p>
        <button type="button" onClick={load} className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700">{t('Retry')}</button>
      </div>
    )
  }
  if (!membership) {
    return (
      <div className="rounded-3xl border border-amber-200 bg-amber-50 p-8">
        <h1 className="text-2xl font-bold text-amber-950">{t('Coordinator access required')}</h1>
        <p className="mt-3 text-sm leading-6 text-amber-900">{t('This workspace is for hospital and blood-bank coordinators. Ask your verified partner to provision your coordinator membership through the protected operational workflow.')}</p>
      </div>
    )
  }

  if (needsTwoStep) {
    return (
      <div className="rounded-3xl border border-amber-200 bg-amber-50 p-8">
        <h1 className="text-2xl font-bold text-amber-950">{t('Turn on two-step verification')}</h1>
        <p className="mt-3 text-sm leading-6 text-amber-900">
          {t('Coordinators see patient requests, so every coordinator log-in needs a code from an authenticator app. Set it up once in Settings, then come back here.')}
        </p>
        <Link to="/settings#two-step" className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700">{t('Set up two-step verification')}</Link>
      </div>
    )
  }

  const organization = membership.pilot_organizations
  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-slate-950 p-6 text-white shadow-sm sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wider text-red-300">{t('Verified partner workspace')}</p>
        <h1 className="mt-3 text-3xl font-bold">{organization?.display_name || t('Pilot coordinator queue')}</h1>
        <p className="mt-2 text-sm text-slate-300">{t('Review minimum-necessary request details. Donor eligibility, match approval, and contact release happen in the protected partner workflow.')}</p>
      </section>
      {message ? <p role={message.type === 'error' ? 'alert' : 'status'} className={`rounded-2xl p-4 text-sm font-medium ${message.type === 'error' ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-900'}`}>{translateMessage(t, message.text, message.vars)}</p> : null}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">{t('Request review queue')}</h2>
          <button type="button" onClick={load} disabled={refreshing} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60">{refreshing ? t('Refreshing…') : t('Refresh')}</button>
        </div>
        {requests.length ? (
          <ul className="space-y-4">
            {requests.map((request) => {
              const next = nextCoordinatorStatus(request.status)
              const needsApproval = next === 'MATCHED' && !matchReady[request.id]
              const deadline = requestDeadline(request)
              return (
                <li key={request.id} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-red-700">{t(request.emergency_level)}</p>
                      <h3 className="mt-2 text-xl font-bold text-slate-900">{request.blood_group} · {request.units === 1 ? t('{count} unit', { count: request.units }) : t('{count} units', { count: request.units })}</h3>
                      <p className="mt-1 text-sm text-slate-600">{request.hospital_name} · {request.city}</p>
                      {deadline ? <p className="mt-1 text-xs font-semibold text-slate-700">{t('Required by {when}', { when: deadline })}</p> : null}
                    </div>
                    <div className="flex flex-col items-start gap-2 sm:items-end">
                      <button
                        type="button"
                        onClick={() => advance(request)}
                        disabled={!next || needsApproval || busyId === request.id}
                        aria-describedby={needsApproval ? `needs-approval-${request.id}` : undefined}
                        className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busyId === request.id ? t('Updating…') : next ? t(actionLabel[next]) : t('Final state')}
                      </button>
                      {needsApproval ? (
                        <p id={`needs-approval-${request.id}`} className="max-w-xs text-xs text-slate-600 sm:text-right">
                          {t('Waiting for an approved donor eligibility review and match approval in the protected partner workflow.')}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-5"><RequestTimeline status={request.status} /></div>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-8 text-sm text-slate-600">{t('No open requests are awaiting this partner. New verified requests will appear here.')}</div>
        )}
      </section>
    </div>
  )
}
