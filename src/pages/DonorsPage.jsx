import { useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'
import Toast from '../components/Toast'
import { Droplet, MapPin, Calendar, Clock, AlertTriangle, Check, ShieldCheck, HeartPulse } from 'lucide-react'

export default function DonorsPage() {
  const { requests, profile, setProfile, donors } = useContext(AuthContext)
  const [notice, setNotice] = useState({ type: 'info', message: '' })
  const handleAcceptRequest = async (request) => {
    if (!profile) {
      setNotice({ type: 'warning', message: 'You must be logged in to accept a request.' })
      return
    }

    setNotice({ type: 'info', message: 'Processing your request acceptance...' })

    try {
      const isMockRequest = String(request.id).startsWith('req_')

      if (isSupabaseConfigured && !isMockRequest) {
        // 1. Update status of blood_request
        const { error: updateErr } = await supabase
          .from('blood_requests')
          .update({ status: 'ACCEPTED', donor_id: profile.id })
          .eq('id', request.id)
        if (updateErr) throw updateErr

        // 2. Insert tracking record in donation_requests table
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

        // 3. Award reward points (+100) and increase donation count (+1)
        const newPoints = (profile.points || 0) + 100
        const newDonations = (profile.donation_count || 0) + 1
        await supabase
          .from('profiles')
          .update({ points: newPoints, donation_count: newDonations })
          .eq('id', profile.id)
        setProfile(prev => ({ ...prev, points: newPoints, donation_count: newDonations }))

        // 4. Create donation history record for donor
        await supabase.from('donation_history').insert({
          donor_id: profile.id,
          patient_name: request.patient_name || request.requester_name || 'Requester',
          hospital_name: request.hospital_name || 'Hospital',
          blood_group: request.blood_group,
          units: request.units || 1,
          status: 'Completed',
          reward_points: 100
        })

        // 5. Send dashboard notification to requester
        await supabase.from('notifications').insert({
          user_id: request.requester_id,
          title: '✅ Request Accepted by Donor',
          body: `${profile.full_name || 'A donor'} has accepted your blood request for ${request.blood_group}! Contact them: ${profile.phone_number || 'N/A'}.`,
          severity: 'HIGH',
          status: 'unread'
        })
      }

      // 6. Send real SMS notification to the requester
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

      setNotice({ type: 'success', message: 'Successfully accepted request! Thank you for donating. ❤️' })
      setTimeout(() => window.location.reload(), 1500)
    } catch (err) {
      console.error('Failed to accept request:', err)
      setNotice({ type: 'error', message: `Failed to accept: ${err.message}` })
    }
  }

  return (
    <div className="space-y-8 max-w-5xl mx-auto py-2">
      <Toast message={notice.message} type={notice.type} onDismiss={() => setNotice({ type: 'info', message: '' })} />

      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-red-600">Active broadcasts</p>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">Emergency Blood Requests</h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Help save a life. Review user-submitted requests below and accept to coordinate donation support.
            </p>
          </div>
          <Link to="/request-blood" className="inline-flex justify-center items-center gap-2 rounded-full bg-red-600 px-6 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-red-700 transition">
             Create Request (+)
          </Link>
        </div>
      </section>

      <section className="space-y-6">
        {requests.length === 0 ? (
          <div className="rounded-[2rem] border border-slate-200 bg-white p-12 text-center shadow-sm">
            <HeartPulse size={48} className="mx-auto text-slate-300" />
            <p className="text-lg font-bold text-slate-900 mt-4">No active blood requests found</p>
            <p className="mt-2 text-sm text-slate-500">All requesters are currently supported. Check back later!</p>
          </div>
        ) : (
          requests.map((req) => {
            const isCreator = profile?.id === req.requester_id
            const acceptingDonor = donors?.find(d => d.id === req.donor_id)
            
            return (
              <div key={req.id} className="rounded-[2rem] border border-slate-200 bg-white p-6 sm:p-8 shadow-sm transition hover:border-red-200 hover:shadow-md space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600 shrink-0">
                      <Droplet className="fill-red-500 text-red-600" size={28} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
                          {req.blood_group} Blood Required
                        </h3>
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          req.emergency_level === 'HIGH' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                        }`}>
                          {req.emergency_level} EMERGENCY
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-700 mt-0.5">
                        📍 {req.hospital_name}, {req.city}
                      </p>
                    </div>
                  </div>

                  <div className="flex sm:flex-col sm:items-end gap-2 items-center justify-between border-t border-slate-100 sm:border-t-0 pt-3 sm:pt-0">
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${
                      req.status === 'OPEN' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                    }`}>
                      {req.status === 'OPEN' ? 'PENDING' : 'ACCEPTED'}
                    </span>
                    <span className="text-xs font-medium text-slate-500">{req.units} units needed</span>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3 text-xs sm:text-sm">
                  <div className="rounded-2xl bg-slate-50 p-4">
                    <p className="text-slate-400 font-medium">Patient Reference</p>
                    <p className="mt-1 font-bold text-slate-900">{req.patient_name || 'N/A'}</p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-4">
                    <p className="text-slate-400 font-medium">Required Deadline</p>
                    <p className="mt-1 font-bold text-slate-900">{req.required_date || 'Urgent'}</p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-4">
                    <p className="text-slate-400 font-medium">Requester Profile</p>
                    <p className="mt-1 font-bold text-slate-900">{req.requester_name}</p>
                  </div>
                </div>

                {req.additional_notes && (
                  <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 text-xs sm:text-sm text-slate-600 italic">
                    "{req.additional_notes}"
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-100">
                  {req.status === 'ACCEPTED' ? (
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-emerald-700">
                      <Check size={16} /> Accepted by donor: {acceptingDonor?.name || 'A registered donor'}
                      {isCreator && acceptingDonor && (
                        <span className="text-slate-500"> (Phone: {acceptingDonor.phone || 'N/A'})</span>
                      )}
                    </div>
                  ) : (
                    <div className="text-xs sm:text-sm text-slate-500">
                      ⏳ Status: Awaiting Donor Support
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Link
                      to={`/request/${req.id}`}
                      className="flex-1 sm:flex-initial text-center rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                    >
                      View Details
                    </Link>

                    {req.status === 'OPEN' && !isCreator && (
                      <button
                        type="button"
                        onClick={() => handleAcceptRequest(req)}
                        className="flex-1 sm:flex-initial text-center rounded-2xl bg-red-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-red-700 transition"
                      >
                        ✓ Accept & Donate
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })
        )}
      </section>
    </div>
  )
}
