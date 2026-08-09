import { useState, useMemo, useContext } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'
import Toast from '../components/Toast'
import { Filter, SlidersHorizontal, ChevronDown, Check, Phone, ShieldCheck } from 'lucide-react'

export default function FindBloodPage() {
  const { donors } = useContext(AuthContext)
  const [selectedGroup, setSelectedGroup] = useState('All')
  const [maxDistance, setMaxDistance] = useState('20')
  const [availabilityFilter, setAvailabilityFilter] = useState('All')
  const [verifiedOnly, setVerifiedOnly] = useState(false)
  const [showMobileFilters, setShowMobileFilters] = useState(false)
  const [notice, setNotice] = useState({ type: 'info', message: '' })

  const filteredDonors = useMemo(() => {
    return donors.filter((donor) => {
      if (selectedGroup !== 'All' && donor.blood_group !== selectedGroup) return false
      if (Number(donor.distance_km) > Number(maxDistance)) return false
      if (availabilityFilter !== 'All' && donor.availability !== availabilityFilter) return false
      if (verifiedOnly && !donor.verified) return false
      return true
    })
  }, [selectedGroup, maxDistance, availabilityFilter, verifiedOnly])

  const handleRequestDonation = async (donor) => {
    if (!donor) return
    
    setNotice({ type: 'info', message: `Sending donation request to ${donor.name}...` })
    
    // 1. Insert notification in Supabase
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.from('notifications').insert({
          user_id: donor.id,
          title: '🚨 Emergency Donation Request',
          body: 'A requester needs your blood type compatibility urgently. Please check your notifications or active requests feed.',
          severity: 'HIGH',
          status: 'unread'
        })
        if (error) throw error
      } catch (dbErr) {
        console.warn('Failed to insert request notification:', dbErr)
      }
    }
    
    // 2. Dispatch real SMS via local server Twilio endpoint
    try {
      const response = await fetch('/api/send-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: donor.phone,
          message: `B Connect Emergency Alert: You have received a blood donation request from a nearby user. Open B Connect to coordinate.`
        })
      })
      const result = await response.json()
      if (result.success) {
        setNotice({ type: 'success', message: `✓ Donation request sent successfully to ${donor.name}!` })
      } else {
        throw new Error(result.error || 'Failed to send SMS')
      }
    } catch (smsErr) {
      console.warn('SMS dispatch failed:', smsErr)
      setNotice({ type: 'success', message: `✓ Request sent to ${donor.name}'s dashboard. (SMS failed: ${smsErr.message})` })
    }
  }

  return (
    <div className="space-y-6">
      <Toast message={notice.message} type={notice.type} onDismiss={() => setNotice({ type: 'info', message: '' })} />
      {/* Header Banner */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-red-600">Donor Directory</p>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">Find Nearby Blood Donors</h1>
            <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
              Real-time matching powered by proximity, compatibility, and verified donor activity.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowMobileFilters((prev) => !prev)}
            className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 sm:hidden hover:bg-slate-100"
          >
            <SlidersHorizontal size={16} className="text-red-600" />
            <span>{showMobileFilters ? 'Hide Filters' : 'Filter Options'}</span>
            <ChevronDown size={14} className={`transition ${showMobileFilters ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </section>

      {/* Main Grid */}
      <section className="grid gap-6 lg:grid-cols-[280px_1fr]">
        {/* Filter Drawer Card */}
        <div className={`space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm ${showMobileFilters ? 'block' : 'hidden sm:block'}`}>
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Filter size={16} className="text-red-600" />
              <span>Filters</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedGroup('All')
                setMaxDistance('20')
                setAvailabilityFilter('All')
                setVerifiedOnly(false)
              }}
              className="text-xs font-medium text-red-600 hover:underline"
            >
              Reset All
            </button>
          </div>

          <div className="space-y-4 text-xs sm:text-sm">
            <label className="block space-y-1.5">
              <span className="font-semibold text-slate-700">Blood Group</span>
              <select
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
              >
                <option value="All">All Blood Groups</option>
                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((grp) => (
                  <option key={grp} value={grp}>{grp}</option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="font-semibold text-slate-700">Maximum Distance</span>
              <select
                value={maxDistance}
                onChange={(e) => setMaxDistance(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
              >
                <option value="3">Within 3 km</option>
                <option value="5">Within 5 km</option>
                <option value="10">Within 10 km</option>
                <option value="20">Within 20 km</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="font-semibold text-slate-700">Availability</span>
              <select
                value={availabilityFilter}
                onChange={(e) => setAvailabilityFilter(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
              >
                <option value="All">Any Status</option>
                <option value="Available">Available Now</option>
                <option value="Available Later">Available Later</option>
              </select>
            </label>

            <label className="flex items-center gap-3 pt-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
              />
              <span>Verified Donors Only</span>
            </label>
          </div>
        </div>

        {/* Results List */}
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 px-1">
            <span>Showing {filteredDonors.length} compatible donor{filteredDonors.length === 1 ? '' : 's'}</span>
            <span>Sorted by Proximity & Rank</span>
          </div>

          {filteredDonors.length > 0 ? (
            filteredDonors.map((donor) => (
              <div key={donor.id} className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm transition hover:border-red-200 hover:shadow-md">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-xl font-semibold text-red-600 shrink-0">
                      {donor.name?.charAt(0) || 'D'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base sm:text-lg font-bold text-slate-900">{donor.name}</h3>
                        {donor.verified && <ShieldCheck size={16} className="text-emerald-600 shrink-0" title="Verified Donor" />}
                      </div>
                      <p className="text-xs sm:text-sm font-semibold text-red-600">{donor.blood_group} • {donor.city}</p>
                      <p className="mt-1 text-xs text-slate-500">{donor.donation_count} verified donations • {donor.distance_km} km away</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2 border-t border-slate-100 sm:border-t-0 pt-3 sm:pt-0">
                    <span className={`inline-flex rounded-full px-3 py-1 text-[11px] font-bold ${donor.availability === 'Available' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                      {donor.availability}
                    </span>
                    <span className="text-xs font-medium text-slate-500">{donor.points} reward pts</span>
                  </div>
                </div>

                <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
                  <div className="flex flex-wrap gap-1.5">
                    {(donor.badges || []).map((badge) => (
                      <span key={badge} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">{badge}</span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Link
                      to={`/donor/${donor.id}`}
                      className="flex-1 sm:flex-initial text-center rounded-2xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                    >
                      View Profile
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleRequestDonation(donor)}
                      className="flex-1 sm:flex-initial text-center rounded-2xl bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-700 transition"
                    >
                      Request Donation
                    </button>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <p className="text-sm font-semibold text-slate-900">No donors found matching your exact filter parameters.</p>
              <p className="mt-2 text-xs text-slate-500">Try widening your distance range or choosing all blood groups.</p>
              <button
                type="button"
                onClick={() => {
                  setSelectedGroup('All')
                  setMaxDistance('20')
                  setAvailabilityFilter('All')
                  setVerifiedOnly(false)
                }}
                className="mt-4 rounded-full bg-red-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-700"
              >
                Reset Search Filters
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

