import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../lib/auth'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'
import { AlertCircle, HeartPulse, Bell, Award, ShieldCheck } from 'lucide-react'

export default function DashboardPage() {
  const { profile, setGlobalLoading } = useContext(AuthContext)
  
  const [dashboardRequests, setDashboardRequests] = useState([])
  const [dashboardNotifications, setDashboardNotifications] = useState([])
  
  useEffect(() => {
    const fetchDashboardData = async () => {
      setGlobalLoading?.({ isVisible: true, message: 'Loading your dashboard...' })
      
      try {
        if (!isSupabaseConfigured) {
          // Fake delay to show loading screen for local preview
          await new Promise(r => setTimeout(r, 600))
          setDashboardRequests([])
          setDashboardNotifications([])
          return
        }

        const [requestsRes, notificationsRes] = await Promise.all([
          supabase.from('blood_requests').select('*').eq('status', 'OPEN').order('created_at', { ascending: false }).limit(2),
          supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(3)
        ])

        if (requestsRes.data) setDashboardRequests(requestsRes.data)
        if (notificationsRes.data) setDashboardNotifications(notificationsRes.data)
        
      } catch (error) {
        console.error('Failed to load dashboard data:', error)
      } finally {
        setGlobalLoading?.({ isVisible: false, message: '' })
      }
    }

    fetchDashboardData()
  }, [])

  return (
    <div className="space-y-6 sm:space-y-8">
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

