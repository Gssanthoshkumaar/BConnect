import { useMemo, useContext, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient.js'
import { matchRequestToDonors } from '../lib/utils'

export default function RequestDetailPage() {
  const { id } = useParams()
  const { requests, donors, profile, setProfile } = useContext(AuthContext)
  
  const [showContact, setShowContact] = useState(false)
  const [messageSent, setMessageSent] = useState(false)
  const [messageText, setMessageText] = useState('')
  const [smsStatus, setSmsStatus] = useState('')
  
  const request = requests.find((item) => item.id === id)
  const matchedDonors = useMemo(() => (request ? matchRequestToDonors(request, donors).slice(0, 4) : []), [request, donors])

  const acceptingDonor = useMemo(() => {
    if (request?.donor_id && donors) {
      return donors.find(d => d.id === request.donor_id)
    }
    return null
  }, [request?.donor_id, donors])

  if (!request) {
    return (
      <div className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-lg font-semibold text-slate-900">Request not found</p>
        <p className="mt-3 text-sm text-slate-600">This blood request may have expired or been removed.</p>
      </div>
    )
  }

  const handleAcceptBroadcastRequest = async () => {
    if (!profile) return
    setSmsStatus('Processing request acceptance...')
    
    try {
      const isMockRequest = String(request.id).startsWith('req_')

      if (isSupabaseConfigured && !isMockRequest) {
        // 1. Update status to ACCEPTED and map donor_id
        const { error: updateErr } = await supabase
          .from('blood_requests')
          .update({ status: 'ACCEPTED', donor_id: profile.id })
          .eq('id', request.id)
        if (updateErr) throw updateErr

        // 2. Insert record into donation_requests for tracking
        await supabase.from('donation_requests').insert({
          requester_id: request.requester_id,
          requester_name: request.requester_name,
          donor_id: profile.id,
          blood_group: request.blood_group,
          hospital_name: request.hospital_name,
          units: request.units || 1,
          safe_message: `${profile.full_name} accepted your broadcast request!`,
          contact_number: request.contact_number,
          status: 'Accepted'
        })

        // 3. Increment donor points and count
        const newPoints = (profile.points || 0) + 100
        const newDonations = (profile.donation_count || 0) + 1
        await supabase
          .from('profiles')
          .update({ points: newPoints, donation_count: newDonations })
          .eq('id', profile.id)
        setProfile(prev => ({ ...prev, points: newPoints, donation_count: newDonations }))

        // 4. Record history
        await supabase.from('donation_history').insert({
          donor_id: profile.id,
          patient_name: request.patient_name || request.requester_name || 'Requester',
          hospital_name: request.hospital_name || 'Hospital',
          blood_group: request.blood_group,
          units: request.units || 1,
          status: 'Completed',
          reward_points: 100
        })

        // 5. Send dashboard notification
        await supabase.from('notifications').insert({
          user_id: request.requester_id,
          title: '✅ Request Accepted by Donor',
          body: `${profile.full_name || 'A donor'} has accepted your blood request for ${request.blood_group}! Contact them: ${profile.phone_number || 'N/A'}.`,
          severity: 'HIGH',
          status: 'unread'
        })
      }

      // 6. Send real SMS notification
      if (request.contact_number) {
        try {
          await fetch('/api/send-sms', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              to: request.contact_number,
              message: `B Connect Alert: ${profile.full_name || 'A donor'} has accepted your blood request! Contact: ${profile.phone_number || 'N/A'}.`
            })
          })
        } catch (smsErr) {
          console.warn('Acceptance SMS notice failed:', smsErr)
        }
      }

      if (isMockRequest) {
        request.status = 'ACCEPTED'
        request.donor_id = profile.id
      }

      window.location.reload()
    } catch (err) {
      console.error('Failed to accept request:', err)
      setSmsStatus(`⚠️ Error: ${err.message}`)
    }
  }

  const handleSendMessage = async (e) => {
    e.preventDefault()
    if (!messageText.trim()) return
    
    setSmsStatus('Sending notification and dispatching SMS...')
    setMessageSent(true)
    setShowContact(true)

    // 1. Insert real notification row for the requester in Supabase
    if (isSupabaseConfigured && request.requester_id) {
      try {
        const { error } = await supabase.from('notifications').insert({
          user_id: request.requester_id,
          title: `💬 Support message for ${request.blood_group} request`,
          body: messageText,
          severity: 'HIGH',
          status: 'unread'
        })
        if (error) throw error
      } catch (dbErr) {
        console.warn('Supabase notification insert skipped/failed:', dbErr)
      }
    }
    
    // 2. Dispatch real SMS via our local backend API to requester
    try {
      const response = await fetch('/api/send-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: request.contact_number,
          message: `B Connect Alert: A donor has responded to your ${request.blood_group} request at ${request.hospital_name}. Open the app to view.`
        })
      })
      const result = await response.json()
      if (result.success) {
        setSmsStatus(`📱 Real SMS successfully dispatched to requester (${request.contact_number}) via Twilio!`)
      } else {
        throw new Error(result.error || 'Unknown error')
      }
    } catch (smsErr) {
      console.warn('SMS dispatch failed:', smsErr)
      setSmsStatus(`⚠️ Saved to dashboard notifications. SMS failed: ${smsErr.message}`)
    }
  }

  const isCreator = profile?.id === request.requester_id

  return (
    <div className="space-y-8">
      {/* Accept & Donate Info Alert banner */}
      {request.status === 'ACCEPTED' && (
        <div className="rounded-3xl bg-emerald-50 border border-emerald-100 p-6 flex flex-col gap-2">
          <p className="text-sm font-bold text-emerald-800 flex items-center gap-2">
            ✓ Accepted by donor: {acceptingDonor?.name || 'A registered donor'}
          </p>
          {isCreator && acceptingDonor && (
            <div className="text-xs text-emerald-700 font-semibold leading-relaxed space-y-1 mt-1">
              <p>📱 **Donor Phone**: {acceptingDonor.phone || 'N/A'}</p>
              <p>📍 **Donor City**: {acceptingDonor.city || 'N/A'}</p>
              <p>💡 You can reach out directly to coordinate transportation or donation timings.</p>
            </div>
          )}
        </div>
      )}

      {/* Accept request button for compatible logged in donors */}
      {profile && !isCreator && request.status === 'OPEN' && (
        <div className="rounded-3xl bg-red-50 border border-red-100 p-6 space-y-3">
          <h3 className="text-base font-bold text-red-900">Are you able to donate to this emergency?</h3>
          <p className="text-xs text-red-700 font-medium">Clicking accept will notify the requester immediately and reward you with +100 points once completed.</p>
          <button
            type="button"
            onClick={handleAcceptBroadcastRequest}
            className="rounded-full bg-red-600 px-6 py-3 text-xs font-bold text-white shadow-sm hover:bg-red-700 transition"
          >
            🚨 Accept Blood Request & Donate
          </button>
          {smsStatus && <p className="text-xs font-semibold text-red-900">{smsStatus}</p>}
        </div>
      )}

      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-red-600">Emergency request</p>
            <h1 className="mt-3 text-3xl font-semibold text-slate-900">{request.blood_group} blood needed at {request.hospital_name}</h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              {request.patient_name || 'Patient'} requires {request.units} units
              {request.required_date ? ` by ${request.required_date}` : ' urgently'}.
            </p>
          </div>
          <span className={`rounded-full px-4 py-2 text-sm font-semibold ${
            request.status === 'OPEN' ? 'bg-emerald-100 text-emerald-700' :
            request.status === 'ACCEPTED' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-700'
          }`}>
            {request.status === 'OPEN' ? 'PENDING' : request.status}
          </span>
        </div>
        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          <div className="rounded-3xl bg-slate-50 p-6">
            <p className="text-sm font-semibold text-slate-900">Requester</p>
            <p className="mt-2 text-sm text-slate-600">{request.requester_name}</p>
          </div>
          <div className="rounded-3xl bg-slate-50 p-6">
            <p className="text-sm font-semibold text-slate-900">Emergency level</p>
            <p className="mt-2 text-sm text-slate-600">{request.emergency_level}</p>
          </div>
        </div>
      </section>

      {/* Contact Requester Card Section */}
      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm space-y-6">
        <h2 className="text-xl font-bold text-slate-900">Contact Requester</h2>
        
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-3xl bg-slate-50 p-6">
            <p className="text-sm text-slate-500">Contact Number</p>
            <p className="mt-2 text-lg font-semibold text-slate-900">{request.contact_number || 'N/A'}</p>
          </div>
          <div className="rounded-3xl bg-slate-50 p-6">
            <p className="text-sm text-slate-500">Location Address</p>
            <p className="mt-2 text-lg font-semibold text-slate-900">{request.hospital_name}, {request.city}</p>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-slate-100">
          {!messageSent ? (
            <form onSubmit={handleSendMessage} className="space-y-4">
              <label className="block text-sm font-semibold text-slate-700">
                Send a Safe Message to coordinate donor support:
                <textarea
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder="Tell the requester you can help, coordinate details, etc..."
                  required
                  className="mt-2 w-full rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-900 outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100 min-h-[100px]"
                />
              </label>
              <div className="flex gap-3">
                <button type="submit" className="rounded-full bg-red-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-red-700 transition">
                  Send Safe Message
                </button>
                <button type="button" onClick={() => setShowContact(!showContact)} className="rounded-full border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition">
                  {showContact ? 'Hide Details' : 'Show Details'}
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-3xl bg-emerald-50 border border-emerald-100 p-6 space-y-4 animate-[fadeIn_300ms_ease-out]">
              <p className="text-sm font-semibold text-emerald-800">
                ✓ Message successfully sent to requester {request.requester_name}!
              </p>
              <p className="text-xs text-emerald-700 font-semibold leading-relaxed">
                {smsStatus}
              </p>
              <div className="border-t border-emerald-200/50 pt-3 text-xs text-emerald-950 font-medium">
                <p>📱 **Phone**: {request.contact_number || 'N/A'}</p>
                <p className="mt-1">📍 **Location**: {request.hospital_name}, {request.city}</p>
              </div>
              <button type="button" onClick={() => { setMessageSent(false); setMessageText(''); setSmsStatus(''); }} className="mt-2 text-xs font-bold text-red-600 hover:underline">
                Send another message
              </button>
            </div>
          )}
        </div>
      </section>

      {showContact && !messageSent && (
        <section className="rounded-[2rem] border border-slate-200 bg-red-50/50 p-8 shadow-sm animate-[fadeIn_300ms_ease-out]">
          <h3 className="text-lg font-bold text-slate-900">Direct Contact Credentials</h3>
          <div className="mt-4 space-y-2 text-sm text-slate-800 font-semibold">
            <p>📱 **Phone Number**: {request.contact_number || 'N/A'}</p>
            <p>📍 **Address Location**: {request.hospital_name}, {request.city}</p>
          </div>
        </section>
      )}

      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm uppercase tracking-[0.3em] text-red-600">Matching donors</p>
        <div className="mt-6 space-y-4">
          {matchedDonors.length ? matchedDonors.map((donor) => (
            <div key={donor.id} className="rounded-3xl border border-slate-100 bg-slate-50 p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-lg font-semibold text-slate-900">{donor.name}</p>
                  <p className="mt-2 text-sm text-slate-600">{donor.blood_group} • {donor.city}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-slate-900">{donor.distance_km} km</p>
                  <p className="mt-1 text-sm text-slate-600">{donor.availability}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">Contact donor</button>
                <button type="button" className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">View profile</button>
              </div>
            </div>
          )) : (
            <div className="rounded-3xl bg-slate-50 p-6 text-slate-600">No matching donors found. Try widening the search distance or creating a new request.</div>
          )}
        </div>
      </section>
    </div>
  )
}
