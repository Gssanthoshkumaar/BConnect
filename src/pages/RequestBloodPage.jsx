import { useContext, useEffect, useState } from 'react'
import { AuthContext } from '../lib/auth'
import { CheckCircle2, Calendar, AlertTriangle } from 'lucide-react'
import { validateEmergencyRequest } from '../lib/validation.js'
import { createPilotRequest } from '../lib/pilotApi.js'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient.js'

const CITIES_AND_HOSPITALS = {
  "Ariyalur": [
    "Government Head Quarters Hospital, Ariyalur",
    "Ariyalur Clinic & Blood Storage Centre"
  ],
  "Chengalpattu": [
    "Chengalpattu Government Hospital",
    "Global Hospital, Perumbakkam",
    "Karpaga Vinayaga Institute of Medical Sciences"
  ],
  "Chennai": [
    "Rajiv Gandhi Government General Hospital",
    "Apollo Hospitals, Greams Road",
    "Fortis Malar Hospital",
    "Madras Medical Mission",
    "MIOT International",
    "Sri Ramachandra Medical Centre",
    "SIMS Hospital"
  ],
  "Coimbatore": [
    "Coimbatore Medical College Hospital (CMCH)",
    "PSG Hospitals",
    "G. Kuppuswamy Naidu Memorial Hospital (GKNM)",
    "KMCH (Kovai Medical Center and Hospital)",
    "Royal Care Super Speciality Hospital"
  ],
  "Cuddalore": [
    "Government Head Quarters Hospital, Cuddalore",
    "Rajah Muthiah Medical College Hospital (Chidambaram)"
  ],
  "Dharmapuri": [
    "Dharmapuri Government Medical College Hospital",
    "Senthil Hospital"
  ],
  "Dindigul": [
    "Government Head Quarters Hospital, Dindigul",
    "St. Joseph Hospital"
  ],
  "Erode": [
    "Government IRT Perundurai Medical College Hospital",
    "Erode Trust Hospital",
    "KMCH Speciality Hospital, Erode"
  ],
  "Kallakurichi": [
    "Government Head Quarters Hospital, Kallakurichi"
  ],
  "Kanchipuram": [
    "Government Head Quarters Hospital, Kanchipuram",
    "Meenakshi Medical College Hospital"
  ],
  "Kanyakumari": [
    "Kanyakumari Government Medical College Hospital",
    "Sree Mookambika Institute of Medical Sciences"
  ],
  "Karur": [
    "Government Medical College Hospital, Karur",
    "Karur Amaravathi Hospital"
  ],
  "Krishnagiri": [
    "Government Head Quarters Hospital, Krishnagiri",
    "Narayana Hrudayalaya Blood Centre"
  ],
  "Madurai": [
    "Government Rajaji Hospital",
    "Meenakshi Mission Hospital & Research Centre",
    "Apollo Speciality Hospitals, Lake Area",
    "Velammal Medical College Hospital",
    "Grace Kennett Hospital",
    "Vadamalayan Hospitals"
  ],
  "Mayiladuthurai": [
    "Government Hospital, Mayiladuthurai"
  ],
  "Nagapattinam": [
    "Government Head Quarters Hospital, Nagapattinam"
  ],
  "Namakkal": [
    "Government Medical College Hospital, Namakkal",
    "Namakkal Trust Hospital"
  ],
  "Nilgiris": [
    "Government Head Quarters Hospital, Ooty"
  ],
  "Perambalur": [
    "Government Head Quarters Hospital, Perambalur",
    "Dhanalakshmi Srinivasan Medical College"
  ],
  "Pudukkottai": [
    "Government Medical College Hospital, Pudukkottai"
  ],
  "Ramanathapuram": [
    "Government Medical College Hospital, Ramanathapuram",
    "Pioneer Hospital"
  ],
  "Ranipet": [
    "Government Hospital, Ranipet",
    "Scudder Memorial Hospital"
  ],
  "Salem": [
    "Government Mohan Kumaramangalam Medical College",
    "Salem Gopi Hospital",
    "Manipal Hospital, Salem",
    "Salem Neuro Hospital"
  ],
  "Sivaganga": [
    "Government Medical College Hospital, Sivaganga"
  ],
  "Tenkasi": [
    "Government District Headquarters Hospital, Tenkasi"
  ],
  "Thanjavur": [
    "Thanjavur Government Medical College Hospital",
    "Our Lady of Health Hospital"
  ],
  "Theni": [
    "Government Theni Medical College Hospital"
  ],
  "Thoothukudi": [
    "Thoothukudi Government Medical College Hospital",
    "Sacred Heart Hospital"
  ],
  "Tiruchirappalli": [
    "KAP Viswanathan Government Medical College",
    "Apollo Speciality Hospitals, Trichy",
    "Kauvery Hospital",
    "Frontier Lifeline Hospital",
    "Cethar Hospital"
  ],
  "Tirunelveli": [
    "Tirunelveli Government Medical College Hospital",
    "Galaxy Hospital",
    "Shifa Hospital"
  ],
  "Tirupathur": [
    "Government Hospital, Tirupathur"
  ],
  "Tiruppur": [
    "Government Head Quarters Hospital, Tiruppur",
    "Revathi Medical Center"
  ],
  "Tiruvallur": [
    "Government Head Quarters Hospital, Tiruvallur"
  ],
  "Tiruvannamalai": [
    "Government Medical College Hospital, Tiruvannamalai"
  ],
  "Tiruvarur": [
    "Tiruvarur Government Medical College Hospital"
  ],
  "Vellore": [
    "Christian Medical College (CMC), Vellore",
    "Government Vellore Medical College Hospital"
  ],
  "Viluppuram": [
    "Government Medical College Hospital, Viluppuram"
  ],
  "Virudhunagar": [
    "Government Medical College Hospital, Virudhunagar",
    "Sivakasi Government Hospital"
  ],
  "Bangalore": [
    "Narayana Health City",
    "Manipal Hospital, Old Airport Road",
    "Fortis Hospital, Bannerghatta Road",
    "St. John's Medical College Hospital",
    "Apollo Hospitals, Jayanagar"
  ]
}

const initialState = {
  blood_group: 'O+',
  units: 1,
  hospital_name: '',
  city: '',
  custom_hospital_name: '',
  required_date: '', // Holds Date portion (YYYY-MM-DD)
  required_time_hour: '12',
  required_time_minute: '00',
  required_time_period: 'AM',
  emergency_level: 'HIGH',
  patient_name: '',
  additional_info: '',
}

export default function RequestBloodPage() {
  const { user } = useContext(AuthContext)
  const [form, setForm] = useState(initialState)
  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(false)
  const [organizations, setOrganizations] = useState([])
  const [organizationId, setOrganizationId] = useState('')
  const [consentAccepted, setConsentAccepted] = useState(false)

  useEffect(() => {
    if (!isSupabaseConfigured) return
    supabase.from('pilot_organizations').select('id, display_name, city').eq('verification_status', 'VERIFIED').order('display_name')
      .then(({ data }) => {
        setOrganizations(data || [])
        if (data?.length === 1) setOrganizationId(data[0].id)
      })
  }, [])

  const handleChange = (event) => {
    const { name, value } = event.target
    if (name === 'city') {
      const firstHospital = CITIES_AND_HOSPITALS[value]?.[0] || 'Other'
      setForm((current) => ({
        ...current,
        city: value,
        hospital_name: firstHospital,
        custom_hospital_name: ''
      }))
    } else {
      setForm((current) => ({ ...current, [name]: value }))
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const hour = (Number(form.required_time_hour) % 12) + (form.required_time_period === 'PM' ? 12 : 0)
    const requiredAt = `${form.required_date}T${String(hour).padStart(2, '0')}:${form.required_time_minute}:00`
    const hospitalName = form.hospital_name === 'Other' ? form.custom_hospital_name : form.hospital_name
    const validation = validateEmergencyRequest({
      patientName: form.patient_name,
      bloodGroup: form.blood_group,
      hospitalName,
      city: form.city,
      requiredAt,
    })
    if (!validation.valid) {
      setStatus({ type: 'error', message: Object.values(validation.errors)[0] })
      return
    }
    if (!consentAccepted) {
      setStatus({ type: 'error', message: 'Confirm the pilot consent before submitting this request.' })
      return
    }
    if (!isSupabaseConfigured || !user) {
      setStatus({ type: 'error', message: 'The verified pilot is not connected in this environment. Contact the treating hospital directly for urgent help.' })
      return
    }
    if (!organizationId) {
      setStatus({ type: 'error', message: 'A verified pilot partner is not yet available. Contact the hospital directly for urgent help.' })
      return
    }
    
    setLoading(true)
    setStatus({ type: 'loading', message: 'Submitting your request for verified coordinator review...' })

    // Merge date, time, and AM/PM into required_date
    const combinedDateTime = `${form.required_date} ${form.required_time_hour}:${form.required_time_minute} ${form.required_time_period}`
    
    const requestPayload = {
      ...form,
      hospital_name: hospitalName,
      required_date: combinedDateTime
    }

    try {
      await createPilotRequest({
        requesterId: user.id,
        organizationId,
        request: {
          patient_name: requestPayload.patient_name,
          blood_group: requestPayload.blood_group,
          units: Number(requestPayload.units),
          hospital_name: requestPayload.hospital_name,
          city: requestPayload.city,
          required_date: requestPayload.required_date,
          emergency_level: requestPayload.emergency_level,
          additional_notes: requestPayload.additional_info || null,
        },
        userAgent: navigator.userAgent,
      })
      setStatus({ type: 'success', message: `Request submitted for verified coordinator review. Required deadline: ${combinedDateTime}` })
      setForm(initialState)
      setConsentAccepted(false)
    } catch (err) {
      console.error('Request broadcast failed:', err)
      setStatus({ type: 'error', message: `Request could not be submitted: ${err.message || 'Please try again.'}` })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto py-4">
      {/* Header card */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <p className="inline-flex rounded-full bg-red-50 px-3.5 py-1 text-xs font-bold uppercase tracking-[0.28em] text-red-600">
          Coordinator-reviewed request
        </p>
        <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">Create Emergency Blood Request</h1>
        <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
          Submit only the minimum necessary details. Requests are protected participant records, not public broadcasts; a verified coordinator should confirm every match.
        </p>
      </section>

      {/* Main Form card */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <form onSubmit={handleSubmit} className="space-y-6">
          
          <div className="grid gap-6 sm:grid-cols-2 text-xs sm:text-sm">
            <label className="space-y-1.5">
              <span className="font-bold text-slate-700">Blood Group Required</span>
              <select name="blood_group" value={form.blood_group} onChange={handleChange} className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100">
                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map(grp => (
                  <option key={grp} value={grp}>{grp}</option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="font-bold text-slate-700">Units / Bags Required</span>
              <input type="number" name="units" value={form.units} min="1" onChange={handleChange} required className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100" />
            </label>

            <label className="space-y-1.5">
              <span className="font-bold text-slate-700">City / Location</span>
              <select name="city" value={form.city} onChange={handleChange} className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100">
                <option value="" disabled>Select the city</option>
                {Object.keys(CITIES_AND_HOSPITALS).map(city => (
                  <option key={city} value={city}>{city}</option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="font-bold text-slate-700">Hospital / Blood Bank Name</span>
              <select name="hospital_name" value={form.hospital_name} onChange={handleChange} className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100">
                <option value="" disabled>Select a hospital or blood bank</option>
                {(CITIES_AND_HOSPITALS[form.city] || []).map(hosp => (
                  <option key={hosp} value={hosp}>{hosp}</option>
                ))}
                <option value="Other">Other / Type manually</option>
              </select>
            </label>

            {form.hospital_name === 'Other' && (
              <label className="space-y-1.5 sm:col-span-2">
                <span className="font-bold text-slate-700">Specify Hospital Name</span>
                <input
                  name="custom_hospital_name"
                  value={form.custom_hospital_name}
                  onChange={handleChange}
                  placeholder="Enter custom hospital name"
                  required
                  className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                />
              </label>
            )}
          </div>

          {/* Date & Time with explicit AM/PM block */}
          <div className="border-t border-slate-100 pt-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Calendar size={18} className="text-red-500" /> Required Deadline Details
            </h3>
            
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs sm:text-sm">
                <span className="font-bold text-slate-700">Required Date</span>
                <input name="required_date" type="date" value={form.required_date} onChange={handleChange} required className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100" />
              </label>

              {/* Explicit Time + AM/PM selector */}
              <div className="space-y-1.5">
                <span className="block font-bold text-slate-700 text-xs sm:text-sm">Required Time (AM/PM)</span>
                <div className="flex gap-2">
                  <select name="required_time_hour" value={form.required_time_hour} onChange={handleChange} className="flex-1 rounded-2xl border border-slate-200 bg-white px-2 py-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100">
                    {['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map(hr => (
                      <option key={hr} value={hr}>{hr}</option>
                    ))}
                  </select>
                  <span className="self-center font-bold text-slate-400">:</span>
                  <select name="required_time_minute" value={form.required_time_minute} onChange={handleChange} className="flex-1 rounded-2xl border border-slate-200 bg-white px-2 py-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100">
                    {['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'].map(min => (
                      <option key={min} value={min}>{min}</option>
                    ))}
                  </select>
                  
                  {/* Explicit AM/PM Selector */}
                  <select name="required_time_period" value={form.required_time_period} onChange={handleChange} className="w-24 rounded-2xl border-2 border-red-200 bg-red-50/50 px-2 py-3 text-xs sm:text-sm font-bold text-red-700 outline-none focus:border-red-500">
                    <option value="AM">AM</option>
                    <option value="PM">PM</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-6 grid gap-6 sm:grid-cols-2 text-xs sm:text-sm">
            <label className="space-y-1.5 sm:col-span-2">
              <span className="font-bold text-slate-700">Verified pilot hospital or blood-bank</span>
              <select value={organizationId} onChange={(event) => setOrganizationId(event.target.value)} required={isSupabaseConfigured} className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100">
                <option value="">Select the verified partner</option>
                {organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.display_name}{organization.city ? ` — ${organization.city}` : ''}</option>)}
              </select>
              <span className="block text-xs leading-5 text-slate-500">A coordinator at this partner reviews the request before a donor match or contact release.</span>
            </label>
            <label className="space-y-1.5">
              <span className="font-bold text-slate-700">Urgency Level</span>
              <select name="emergency_level" value={form.emergency_level} onChange={handleChange} className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100">
                <option value="HIGH">HIGH (Urgent Surgery / Critical)</option>
                <option value="MEDIUM">MEDIUM (Within 24 Hours)</option>
                <option value="LOW">LOW (Scheduled Transfusion)</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="font-bold text-slate-700">Patient reference</span>
              <input name="patient_name" value={form.patient_name} onChange={handleChange} placeholder="Use initials or a non-identifying reference" required className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100" />
            </label>
          </div>

          <label className="block space-y-1.5 text-xs sm:text-sm">
            <span className="font-bold text-slate-700">Coordination notes (optional)</span>
            <textarea name="additional_info" value={form.additional_info} onChange={handleChange} rows="3" maxLength="500" placeholder="Share only non-medical coordination details; do not include phone numbers, addresses, or clinical records." className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100" />
          </label>

          <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-700">
            <input type="checkbox" checked={consentAccepted} onChange={(event) => setConsentAccepted(event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500" />
            <span>I confirm I am authorised to submit this request, consent to minimum-necessary information being reviewed by the selected verified partner, and understand B Connect is not an emergency dispatch or clinical eligibility service.</span>
          </label>

          {status && (
            <div className={`rounded-2xl p-4 text-xs sm:text-sm flex items-center gap-2 ${
              status.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 
              status.type === 'error' ? 'bg-red-50 text-red-800 border border-red-200' : 'bg-slate-50 text-slate-700'
            }`}>
              {status.type === 'success' ? <CheckCircle2 size={18} className="shrink-0 text-emerald-600" /> : <AlertTriangle size={18} className="shrink-0 text-red-600" />}
              <span>{status.message}</span>
            </div>
          )}

          <button type="submit" disabled={loading} className="w-full rounded-2xl bg-red-600 px-6 py-4 text-xs sm:text-sm font-bold text-white shadow-sm transition hover:bg-red-700 active:scale-[0.99] disabled:opacity-50">
            {loading ? 'Submitting...' : 'Submit for coordinator review'}
          </button>
        </form>
      </section>
    </div>
  )
}
