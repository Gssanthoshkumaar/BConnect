import { useContext, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient.js'

export default function DonorDetailPage() {
  const { id } = useParams()
  const { donors } = useContext(AuthContext)
  const donor = donors.find((item) => item.id === id)
  
  const [showContact, setShowContact] = useState(false)
  const [messageSent, setMessageSent] = useState(false)
  const [messageText, setMessageText] = useState('')
  const [smsStatus, setSmsStatus] = useState('')

  if (!donor) {
    return (
      <div className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-lg font-semibold text-slate-900">Donor not found</p>
        <p className="mt-3 text-sm text-slate-600">This donor profile may no longer be available.</p>
      </div>
    )
  }

  const handleSendMessage = async (e) => {
    e.preventDefault()
    if (!messageText.trim()) return
    
    setSmsStatus('Sending notification and dispatching SMS...')
    setMessageSent(true)
    setShowContact(true)

    // 1. Insert real notification row for the donor in Supabase
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.from('notifications').insert({
          user_id: donor.id,
          title: '💬 New Safe Message from Requester',
          body: messageText,
          severity: 'HIGH',
          status: 'unread'
        })
        if (error) throw error
      } catch (dbErr) {
        console.warn('Supabase notification RLS policy notice:', dbErr)
      }
    }
    
    // 2. Dispatch real SMS via our local backend API
    try {
      const response = await fetch('/api/send-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: donor.phone,
          message: `B Connect Alert: You have a new message from a requester on B Connect. Open the app to view.`
        })
      })
      const result = await response.json()
      if (result.success) {
        setSmsStatus(`📱 Real SMS successfully dispatched to ${donor.name}'s phone (${donor.phone}) via Twilio!`)
      } else {
        throw new Error(result.error || 'Unknown error')
      }
    } catch (smsErr) {
      console.warn('SMS dispatch failed:', smsErr)
      setSmsStatus(`⚠️ Saved to dashboard notifications. SMS failed: ${smsErr.message}`)
    }
  }

  return (
    <div className="space-y-8">
      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-3xl bg-red-50 text-3xl font-semibold text-red-600 shrink-0">
            {donor.name?.charAt(0) || 'D'}
          </div>
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-red-600">Donor profile</p>
            <h1 className="mt-3 text-3xl font-semibold text-slate-900">{donor.name}</h1>
            <p className="mt-3 text-sm text-slate-600">{donor.blood_group} • {donor.city}</p>
          </div>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-3xl bg-slate-50 p-5">
            <p className="text-sm text-slate-500">Last donation</p>
            <p className="mt-2 text-lg font-semibold text-slate-900">
              {donor.last_donation_date ? new Date(donor.last_donation_date).toLocaleDateString() : 'Never'}
            </p>
          </div>
          <div className="rounded-3xl bg-slate-50 p-5">
            <p className="text-sm text-slate-500">Donation count</p>
            <p className="mt-2 text-lg font-semibold text-slate-900">{donor.donation_count || 0}</p>
          </div>
          <div className="rounded-3xl bg-slate-50 p-5">
            <p className="text-sm text-slate-500">Points</p>
            <p className="mt-2 text-lg font-semibold text-slate-900">{donor.points || 0}</p>
          </div>
        </div>
      </section>

      {/* Contact & Location Details Section */}
      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm space-y-6">
        <h2 className="text-xl font-bold text-slate-900">Contact & Address Information</h2>
        
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-3xl bg-slate-50 p-6">
            <p className="text-sm text-slate-500">Contact Number</p>
            <p className="mt-2 text-lg font-semibold text-slate-900">
              {donor.phone ? donor.phone : 'Not provided'}
            </p>
          </div>
          <div className="rounded-3xl bg-slate-50 p-6">
            <p className="text-sm text-slate-500">Address Location</p>
            <p className="mt-2 text-lg font-semibold text-slate-900">
              {donor.city}, {donor.state || 'N/A'}, {donor.country || 'India'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-4">
          {(donor.badges || []).map((badge) => (
            <span key={badge} className="rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700">{badge}</span>
          ))}
        </div>
        
        <div className="grid gap-4 sm:grid-cols-2 pt-2">
          <div className="rounded-3xl bg-slate-50 p-6">
            <p className="text-sm text-slate-500">Availability</p>
            <p className="mt-2 text-lg font-semibold text-slate-900">{donor.availability}</p>
          </div>
          <div className="rounded-3xl bg-slate-50 p-6">
            <p className="text-sm text-slate-500">Verification</p>
            <p className="mt-2 text-lg font-semibold text-slate-900">{donor.verified ? 'Verified ✓' : 'Pending'}</p>
          </div>
        </div>

        {/* Message Actions */}
        <div className="mt-8 pt-6 border-t border-slate-100">
          {!messageSent ? (
            <form onSubmit={handleSendMessage} className="space-y-4">
              <label className="block text-sm font-semibold text-slate-700">
                Send a Safe Message to Coordinate Support:
                <textarea
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder="Type your emergency message here..."
                  required
                  className="mt-2 w-full rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-900 outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100 min-h-[100px]"
                />
              </label>
              <div className="flex gap-3">
                <button type="submit" className="rounded-full bg-red-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-red-700 transition">
                  Send Safe Message
                </button>
                <button type="button" onClick={() => setShowContact(!showContact)} className="rounded-full border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition">
                  {showContact ? 'Hide Contact Info' : 'Show Contact Info'}
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-3xl bg-emerald-50 border border-emerald-100 p-6 space-y-4 animate-[fadeIn_300ms_ease-out]">
              <p className="text-sm font-semibold text-emerald-800 flex items-center gap-2">
                ✓ Safe message sent to {donor.name}!
              </p>
              <p className="text-xs text-emerald-700 font-semibold leading-relaxed">
                {smsStatus}
              </p>
              <div className="border-t border-emerald-200/50 pt-3 text-xs text-emerald-950 font-medium">
                <p>📱 **Phone**: {donor.phone || 'N/A'}</p>
                <p className="mt-1">📍 **Address**: {donor.city}, {donor.state || 'N/A'}, {donor.country || 'India'}</p>
              </div>
              <button type="button" onClick={() => { setMessageSent(false); setMessageText(''); setSmsStatus(''); }} className="mt-2 text-xs font-bold text-red-600 hover:underline">
                Send another message
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Conditional Contact Display */}
      {showContact && !messageSent && (
        <section className="rounded-[2rem] border border-slate-200 bg-red-50/50 p-8 shadow-sm animate-[fadeIn_300ms_ease-out]">
          <h3 className="text-lg font-bold text-slate-900">Direct Contact Credentials</h3>
          <div className="mt-4 space-y-2 text-sm text-slate-800 font-semibold">
            <p>📱 **Phone Number**: {donor.phone || 'N/A'}</p>
            <p>📍 **Address Location**: {donor.city}, {donor.state || 'N/A'}, {donor.country || 'India'}</p>
          </div>
        </section>
      )}
    </div>
  )
}
