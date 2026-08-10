import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../lib/auth'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'
import { AlertCircle, HeartPulse, Bell, Award, ShieldCheck, Check, X } from 'lucide-react'

export default function DashboardPage() {
  const { profile, setProfile, setGlobalLoading } = useContext(AuthContext)
  
  const [dashboardRequests, setDashboardRequests] = useState([])
  const [dashboardNotifications, setDashboardNotifications] = useState([])
  const [incomingRequests, setIncomingRequests] = useState([])
  const [sentRequests, setSentRequests] = useState([])
  const [showNotificationPrompt, setShowNotificationPrompt] = useState(false)

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      setShowNotificationPrompt(true)
    }
  }, [])

  const handleRequestPermission = async () => {
    if (!('Notification' in window)) return
    try {
      const permission = await Notification.requestPermission()
      if (permission === 'granted') {
        new Notification('🔔 Notifications Enabled!', {
          body: 'You will now receive instant updates on your dashboard.',
          icon: '/favicon.png'
        })
      }
      setShowNotificationPrompt(false)
    } catch (err) {
      console.error('Failed to request notification permission:', err)
      setShowNotificationPrompt(false)
    }
  }
  
  const fetchDashboardData = async () => {
    if (!profile?.id) return
    setGlobalLoading?.({ isVisible: true, message: 'Loading your dashboard...' })
    
    try {
      if (!isSupabaseConfigured) {
        await new Promise(r => setTimeout(r, 600))
        setDashboardRequests([])
        setDashboardNotifications([])
        return
      }

      const [requestsRes, notificationsRes, incomingRes, sentRes] = await Promise.all([
        supabase.from('blood_requests').select('*').eq('status', 'OPEN').order('created_at', { ascending: false }).limit(2),
        supabase.from('notifications').select('*').eq('user_id', profile.id).order('created_at', { ascending: false }).limit(3),
        supabase.from('donation_requests').select('*').eq('donor_id', profile.id).order('created_at', { ascending: false }),
        supabase.from('donation_requests').select('*').eq('requester_id', profile.id).order('created_at', { ascending: false })
      ])

      if (requestsRes.data) setDashboardRequests(requestsRes.data)
      if (notificationsRes.data) setDashboardNotifications(notificationsRes.data)
      if (incomingRes.data) setIncomingRequests(incomingRes.data)
      if (sentRes.data) setSentRequests(sentRes.data)
      
    } catch (error) {
      console.error('Failed to load dashboard data:', error)
    } finally {
      setGlobalLoading?.({ isVisible: false, message: '' })
    }
  }

  useEffect(() => {
    fetchDashboardData()
  }, [profile])

  const handleAcceptRequest = async (req) => {
    setGlobalLoading?.({ isVisible: true, message: 'Accepting donation request...' })
    try {
      // 1. Update request status to 'Accepted'
      const { error: updateErr } = await supabase
        .from('donation_requests')
        .update({ status: 'Accepted' })
        .eq('id', req.id)
      if (updateErr) throw updateErr

      // 2. Award points and donation count to donor profile
      const newPoints = (profile?.points || 0) + 100
      const newDonations = (profile?.donation_count || 0) + 1
      const { error: profileErr } = await supabase
        .from('profiles')
        .update({ points: newPoints, donation_count: newDonations })
        .eq('id', profile.id)
      if (profileErr) throw profileErr
      setProfile((prev) => ({ ...prev, points: newPoints, donation_count: newDonations }))

      // 3. Create donation history record for donor
      await supabase.from('donation_history').insert({
        donor_id: profile.id,
        patient_name: req.requester_name || 'Requester',
        hospital_name: req.hospital_name || 'Emergency Location',
        blood_group: req.blood_group || 'O+',
        units: req.units || 1,
        status: 'Completed',
        reward_points: 100
      })

      // 4. Send notification back to the requester
      await supabase.from('notifications').insert({
        user_id: req.requester_id,
        title: '✅ Donation Request Accepted!',
        body: `${profile?.full_name || 'A donor'} has accepted your blood request for ${req.blood_group}! Contact them at ${profile?.phone_number || 'N/A'}.`,
        severity: 'HIGH',
        status: 'unread'
      })

      // 5. Send real SMS notification back to the requester
      if (req.contact_number) {
        await fetch('/api/send-sms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: req.contact_number,
            message: `B Connect: ${profile?.full_name || 'A donor'} has accepted your blood request! Contact: ${profile?.phone_number || 'N/A'}.`
          })
        }).catch(console.warn)
      }

      await fetchDashboardData()
    } catch (err) {
      console.error('Accept request failed:', err)
    } finally {
      setGlobalLoading?.({ isVisible: false, message: '' })
    }
  }

  const handleDeclineRequest = async (req) => {
    setGlobalLoading?.({ isVisible: true, message: 'Declining request...' })
    try {
      // 1. Update request status to 'Declined'
      const { error: updateErr } = await supabase
        .from('donation_requests')
        .update({ status: 'Declined' })
        .eq('id', req.id)
      if (updateErr) throw updateErr

      // 2. Send notification back to the requester
      await supabase.from('notifications').insert({
        user_id: req.requester_id,
        title: '❌ Donation Request Declined',
        body: `${profile?.full_name || 'A donor'} was unable to accept your request at this time.`,
        severity: 'MEDIUM',
        status: 'unread'
      })

      await fetchDashboardData()
    } catch (err) {
      console.error('Decline request failed:', err)
    } finally {
      setGlobalLoading?.({ isVisible: false, message: '' })
    }
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Notification Permission Banner */}
      {showNotificationPrompt && (
        <div className="rounded-3xl border border-rose-100 bg-rose-50/50 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="flex items-start gap-3.5">
            <div className="mt-1 rounded-2xl bg-red-100 p-2.5 text-red-600 shrink-0">
              <Bell className="h-5 w-5 animate-bounce" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">Enable Dashboard Notifications?</h3>
              <p className="text-xs text-slate-500 max-w-lg leading-relaxed">
                Allow notifications to receive instant alert popups on your phone and desktop as soon as a donor accepts your blood request.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              onClick={() => setShowNotificationPrompt(false)}
              className="rounded-full border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-slate-500 transition"
            >
              Later
            </button>
            <button
              onClick={handleRequestPermission}
              className="rounded-full bg-red-650 hover:bg-red-700 px-5 py-2 text-xs font-bold text-white shadow-sm transition"
            >
              🔔 Allow Alerts
            </button>
          </div>
        </div>
      )}

      {/* Welcome Banner */}
      <section className="rounded-3xl border border-slate-200 bg-gradient-to-br from-red-600 to-rose-500 p-6 sm:p-8 text-white shadow-sm">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-red-100">Welcome Back</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold">Hello, {profile?.full_name || 'Friend'} ❤️</h1>
            <p className="max-w-xl text-xs sm:text-sm text-red-50 leading-relaxed">
              Your donation readiness keeps your community prepared during emergency medical needs.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-white/15 p-3.5 sm:p-5 text-center backdrop-blur-sm">
              <p className="text-[11px] font-semibold text-red-100">Donations</p>
              <p className="mt-1 text-xl sm:text-3xl font-extrabold">{profile?.donation_count ?? 0}</p>
            </div>
            <div className="rounded-2xl bg-white/15 p-3.5 sm:p-5 text-center backdrop-blur-sm">
              <p className="text-[11px] font-semibold text-red-100">Points</p>
              <p className="mt-1 text-xl sm:text-3xl font-extrabold">{profile?.points ?? 0}</p>
            </div>
            <div className="rounded-2xl bg-white/15 p-3.5 sm:p-5 text-center backdrop-blur-sm">
              <p className="text-[11px] font-semibold text-red-100">Status</p>
              <p className="mt-1 text-xs sm:text-base font-bold truncate">{profile?.availability || 'Available'}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Grid */}
      <section className="grid gap-6 lg:grid-cols-2">
        {/* Nearby Emergency Requests */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.28em] text-red-600">Urgent Support</p>
              <h2 className="text-lg font-bold text-slate-900 mt-0.5">Nearby Blood Requests</h2>
            </div>
            <Link to="/requests" className="text-xs font-bold text-red-600 hover:underline">View All</Link>
          </div>

          <div className="space-y-3">
            {dashboardRequests.length === 0 ? (
              <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-6 text-center">
                <HeartPulse size={24} className="mx-auto text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-900">No active requests nearby</p>
                <p className="mt-1 text-xs text-slate-500">You're all caught up. We'll alert you if someone needs help.</p>
              </div>
            ) : (
              dashboardRequests.map((request) => (
                <div key={request.id} className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-sm font-bold text-slate-900">{request.blood_group} Blood Required</span>
                      <p className="text-xs text-slate-600 mt-0.5">{request.hospital_name}, {request.city}</p>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${request.emergency_level === 'HIGH' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                      {request.emergency_level}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600 pt-2 border-t border-slate-200/60">
                    <span className="font-semibold">{request.units} units required</span>
                    <Link to={`/request/${request.id}`} className="font-bold text-red-600 hover:underline">
                      View & Respond →
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Latest Alerts */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <p className="text-xs font-bold uppercase tracking-[0.28em] text-red-600">Notifications</p>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">Community Emergency Alerts</h2>
          </div>

          <div className="space-y-3">
            {dashboardNotifications.length === 0 ? (
              <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-6 text-center">
                <Bell size={24} className="mx-auto text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-900">You're up to date</p>
                <p className="mt-1 text-xs text-slate-500">No new alerts at this time.</p>
              </div>
            ) : (
              dashboardNotifications.map((note) => (
                <div key={note.id} className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4">
                  <p className="text-xs sm:text-sm font-bold text-slate-900">{note.title}</p>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">{note.body}</p>
                  <p className="mt-2 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">{note.time}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Direct Donation Requests Section */}
      <section className="grid gap-6 lg:grid-cols-2">
        {/* Incoming Donation Requests Card */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <p className="text-xs font-bold uppercase tracking-[0.28em] text-red-600">Pending Actions</p>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">Donation Requests Received</h2>
          </div>
          <div className="space-y-3">
            {incomingRequests.length === 0 ? (
              <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-6 text-center text-xs sm:text-sm text-slate-500">
                No direct donation requests received yet.
              </div>
            ) : (
              incomingRequests.map((req) => (
                <div key={req.id} className="rounded-2xl border border-slate-100 bg-slate-50 p-4 space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="text-xs font-bold text-red-600 uppercase tracking-wide">{req.blood_group} Needed</p>
                      <h4 className="text-sm font-bold text-slate-900 mt-0.5">From: {req.requester_name}</h4>
                      <p className="text-xs text-slate-500 mt-0.5">📍 Location: {req.hospital_name}</p>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      req.status === 'Pending' ? 'bg-amber-100 text-amber-700' :
                      req.status === 'Accepted' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                    }`}>
                      {req.status}
                    </span>
                  </div>

                  {req.safe_message && (
                    <div className="bg-white border border-slate-150 rounded-xl p-2.5 text-xs text-slate-650 italic">
                      "{req.safe_message}"
                    </div>
                  )}

                  {req.status === 'Pending' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleAcceptRequest(req)}
                        className="flex-1 inline-flex justify-center items-center gap-1 rounded-full bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition"
                      >
                        <Check size={14} /> Accept Request
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeclineRequest(req)}
                        className="flex-1 inline-flex justify-center items-center gap-1 rounded-full bg-red-100 py-2 text-xs font-bold text-red-600 hover:bg-red-200 transition"
                      >
                        <X size={14} /> Decline
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Sent Donation Requests Card */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <p className="text-xs font-bold uppercase tracking-[0.28em] text-red-600">Track Requests</p>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">Sent Donation Requests Status</h2>
          </div>
          <div className="space-y-3">
            {sentRequests.length === 0 ? (
              <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-6 text-center text-xs sm:text-sm text-slate-500">
                You haven't sent any direct donation requests yet.
              </div>
            ) : (
              sentRequests.map((req) => (
                <div key={req.id} className="rounded-2xl border border-slate-100 bg-slate-50 p-4 space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="text-xs font-bold text-red-600 uppercase tracking-wide">{req.blood_group} Requested</p>
                      <p className="text-xs text-slate-500 mt-0.5">📍 Hospital: {req.hospital_name}</p>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      req.status === 'Pending' ? 'bg-amber-100 text-amber-700' :
                      req.status === 'Accepted' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                    }`}>
                      {req.status}
                    </span>
                  </div>
                  
                  {req.safe_message && (
                    <div className="bg-white border border-slate-150 rounded-xl p-2.5 text-xs text-slate-650 italic">
                      "{req.safe_message}"
                    </div>
                  )}
                  
                  {req.status === 'Accepted' && (
                    <div className="bg-emerald-50 border border-emerald-150 rounded-xl p-2.5 text-[11px] text-emerald-800 font-medium">
                      💡 Donor accepted! You can call them directly to coordinate donation support.
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Impact Summary */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.28em] text-red-600">Your Activity</p>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">Donation & Verification Summary</h2>
          </div>
          <Link to="/donation-history" className="text-xs font-bold text-red-600 hover:underline">Full History</Link>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">Completed Donations</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{profile?.donation_count ?? 0}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">Verification Status</p>
            <p className="mt-2 text-2xl font-bold text-emerald-600">{profile?.verified ? 'Verified ✓' : 'Pending'}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">Badges Earned</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{profile?.badges?.length ?? 0}</p>
          </div>
        </div>
      </section>
    </div>
  )
}

