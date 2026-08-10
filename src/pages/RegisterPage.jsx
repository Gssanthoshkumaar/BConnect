import { useContext, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthContext } from '../lib/auth'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient'
import { countries, locationData } from '../data/locationData'
import { fetchReverseGeocode } from '../lib/utils'
import Toast from '../components/Toast'
import BrandLogo from '../components/BrandLogo'
import { CheckCircle2, ChevronRight, ShieldCheck, HeartPulse, Shield, MapPin, UploadCloud, Users, HelpCircle, Droplet } from 'lucide-react'

const initialForm = {
  fullName: '', email: '', phone: '', password: '', confirmPassword: '',
  dateOfBirth: '', gender: '',
  bloodGroup: 'O+', rhFactor: '+', lastDonationDate: '', donationFrequency: '', healthStatus: '',
  addressLine1: '', country: 'India', state: '', city: '', pincode: '',
  occupation: '', emergencyContactName: '', emergencyContactPhone: '', donationReason: ''
}

export default function RegisterPage() {
  const { setProfile, setGlobalLoading } = useContext(AuthContext)
  const navigate = useNavigate()
  const [form, setForm] = useState(initialForm)
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState({ type: 'info', message: '' })

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setNotice({ type: 'warning', message: 'Supabase is not configured yet. Registration will run in local preview mode.' })
    }
  }, [])

  const states = useMemo(() => Object.keys(locationData[form.country] || {}), [form.country])
  const cities = useMemo(() => (form.country && form.state ? locationData[form.country][form.state] || [] : []), [form.country, form.state])
  const showCustomStateInput = form.state === 'Other' || (form.state && !states.includes(form.state))
  const showCustomCityInput = form.city === 'Other' || (form.city && !cities.includes(form.city))

  const updateField = (e) => {
    const { name, value, type, checked } = e.target
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  const handleCountryChange = (e) => {
    setForm((current) => ({ ...current, country: e.target.value, state: '', city: '' }))
  }

  const handleStateChange = (e) => {
    setForm((current) => ({ ...current, state: e.target.value, city: '' }))
  }

  const handleLocationPermission = () => {
    if (!navigator.geolocation) {
      setNotice({ type: 'warning', message: 'Location access is not available on this device.' })
      return
    }
    setGlobalLoading?.({ isVisible: true, message: 'Detecting your location...' })
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const lat = position.coords.latitude
          const lon = position.coords.longitude
          const geo = await fetchReverseGeocode(lat, lon)
          
          const road = geo.raw?.address?.road || geo.raw?.address?.suburb || geo.raw?.address?.neighbourhood || geo.raw?.address?.pedestrian || ''
          
          setForm(current => ({
            ...current,
            addressLine1: road,
            country: geo.country || 'India',
            state: geo.state || '',
            city: geo.city || ''
          }))
          
          setNotice({ type: 'success', message: `📍 Location set to ${geo.city || 'Unknown'}` })
        } catch (err) {
          console.warn('Geocoding failed:', err)
          setNotice({ type: 'warning', message: 'Could not determine your city from coordinates.' })
        } finally {
          setGlobalLoading?.({ isVisible: false, message: '' })
        }
      },
      () => {
        setNotice({ type: 'warning', message: 'Location access was denied. You can select your city manually.' })
        setGlobalLoading?.({ isVisible: false, message: '' })
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    )
  }

  const validateStep = () => {
    setNotice({ type: 'info', message: '' })
    if (step === 1) {
      if (!form.fullName.trim() || !form.email.trim() || !form.phone.trim() || !form.password) {
        setNotice({ type: 'error', message: 'Please fill in all required fields.' }); return false
      }
      if (form.password !== form.confirmPassword) {
        setNotice({ type: 'error', message: 'Passwords do not match.' }); return false
      }
    }
    if (step === 3 && (!form.bloodGroup || !form.rhFactor)) {
      setNotice({ type: 'error', message: 'Please select your blood group.' }); return false
    }
    if (step === 4 && (!form.country || !form.state || !form.city)) {
      setNotice({ type: 'error', message: 'Please complete your location details.' }); return false
    }
    return true
  }

  const handleNext = () => {
    if (validateStep()) setStep((s) => Math.min(s + 1, 6))
  }
  const handleBack = () => setStep((s) => Math.max(s - 1, 1))

  const handleRegister = async () => {
    if (!validateStep()) return
    setLoading(true)
    setGlobalLoading?.({ isVisible: true, message: 'Creating your account...' })

    const profilePayload = {
      id: `demo-${Date.now()}`,
      email: form.email.toLowerCase(),
      full_name: form.fullName,
      phone_number: form.phone,
      blood_group: form.bloodGroup + form.rhFactor,
      date_of_birth: form.dateOfBirth,
      last_donation_date: form.lastDonationDate,
      country: form.country, state: form.state, city: form.city,
      address_line1: form.addressLine1,
      availability: 'Available',
      points: 0, badges: [], is_admin: false,
    }

    if (!isSupabaseConfigured) {
      setProfile(profilePayload)
      setNotice({ type: 'success', message: 'Account created locally. Redirecting...' })
      setLoading(false)
      setGlobalLoading?.({ isVisible: false, message: '' })
      navigate('/dashboard')
      return
    }

    try {
      const { data, error } = await supabase.auth.signUp({
        email: form.email.toLowerCase(), password: form.password,
        options: { data: profilePayload }
      })
      if (error) throw error
      if (data.user) {
        const profileToSave = { ...profilePayload, id: data.user.id }
        try {
          await supabase.from('profiles').upsert(profileToSave, { onConflict: 'id' })
        } catch (pErr) {
          console.warn('Profiles table sync notice:', pErr)
        }
        
        if (data.session) {
          setProfile(profileToSave)
          setNotice({ type: 'success', message: 'Account created successfully. Redirecting...' })
          navigate('/dashboard')
        } else {
          setNotice({ type: 'warning', message: 'Account created! Please check your email inbox to confirm your account before logging in.' })
          setTimeout(() => navigate('/login'), 3500)
        }
      } else {
        setNotice({ type: 'success', message: 'Please check your email to confirm.' })
      }
    } catch (error) {
      console.error('Registration failed:', error)
      setNotice({ type: 'error', message: error.message || 'Registration failed. Please try again.' })
    } finally {
      setLoading(false)
      setGlobalLoading?.({ isVisible: false, message: '' })
    }
  }

  const stepTitles = [
    "Create Account", "Personal Information", "Blood Information", 
    "Location Details", "Additional Information", "You're Almost Done!"
  ]
  const stepSubtitles = [
    "Let's get started with your account", "Tell us more about you", "Your blood details help save lives",
    "Where can we find you?", "A few more details (optional)", "Please review your information"
  ]

  return (
    <div className="flex min-h-screen bg-slate-50 font-sans">
      <Toast message={notice.message} type={notice.type} onDismiss={() => setNotice({ type: 'info', message: '' })} />
      
      {/* Red Sidebar (Left) */}
      <div className="hidden lg:flex w-[320px] xl:w-[380px] flex-col justify-between bg-red-600 p-10 text-white rounded-br-[3rem] shadow-xl relative overflow-hidden shrink-0">
        <div className="relative z-10 flex items-center gap-3">
          <BrandLogo size={36} />
          <div>
            <h1 className="text-xl font-bold tracking-wider">B CONNECT</h1>
            <p className="text-[8px] font-semibold tracking-widest text-red-200 uppercase">Connect • Donate • Save Lives</p>
          </div>
        </div>

        <div className="relative z-10 space-y-6 mt-16 mb-auto">
          <h2 className="text-4xl font-bold leading-tight">Become a Hero.<br/>Save Lives.</h2>
          <p className="text-sm text-red-100 font-medium leading-relaxed">Join our community of life savers and make a meaningful impact.</p>
          
          <div className="relative w-full aspect-square flex items-center justify-center py-10">
             {/* CSS illustration of Blood Bag */}
             <div className="relative w-32 h-40 bg-white/10 rounded-2xl border-4 border-white/40 shadow-[0_0_40px_rgba(255,255,255,0.1)] flex items-center justify-center backdrop-blur-sm">
                <div className="absolute -top-4 w-12 h-6 border-4 border-b-0 border-white/40 rounded-t-lg" />
                <div className="w-20 h-24 bg-red-500 rounded-xl relative overflow-hidden shadow-inner">
                   <div className="absolute bottom-0 w-full h-[60%] bg-red-700/50" />
                   <HeartPulse className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-white" size={32} />
                </div>
                <div className="absolute -bottom-16 left-1/2 -translate-x-1/2 w-2 h-20 bg-white/40 rounded-b-full">
                  <div className="w-6 h-6 rounded-full bg-white absolute bottom-[-10px] left-1/2 -translate-x-1/2 flex items-center justify-center">
                    <Droplet className="text-red-500 fill-red-500" size={14} />
                  </div>
                </div>
             </div>
          </div>
        </div>

        <div className="relative z-10 bg-white text-slate-900 p-5 rounded-2xl shadow-lg mt-8 text-center text-sm font-semibold">
          Your donation can be someone's second chance. <br/><span className="text-red-600">Thank you for being a lifesaver! ❤️</span>
        </div>
      </div>

      {/* Main Form Area (Right) */}
      <div className="flex-1 flex flex-col items-center py-10 px-6 sm:px-10 overflow-y-auto">
        <div className="w-full max-w-[600px] bg-white rounded-3xl p-8 sm:p-12 shadow-sm border border-slate-100">
          
          {/* Progress Indicator */}
          <div className="flex items-center justify-between w-full mb-12">
            {[1, 2, 3, 4, 5, 6].map((num) => (
              <div key={num} className="flex items-center w-full relative">
                <div className={`relative z-10 flex items-center justify-center w-8 h-8 rounded-full font-bold text-xs transition-colors duration-300 ${
                  step > num ? 'bg-red-600 text-white' : step === num ? 'bg-red-600 text-white ring-4 ring-red-100' : 'bg-slate-100 text-slate-400'
                }`}>
                  {step > num ? <CheckCircle2 size={16} /> : num}
                </div>
                {num < 6 && (
                  <div className={`absolute top-1/2 left-4 right-[-16px] h-[3px] -translate-y-1/2 transition-colors duration-300 ${
                    step > num ? 'bg-red-600' : 'bg-slate-100'
                  }`} />
                )}
              </div>
            ))}
          </div>

          <div className="mb-8 text-center sm:text-left">
            <h2 className="text-2xl font-bold text-slate-900">{stepTitles[step - 1]}</h2>
            <p className="text-sm font-medium text-slate-500 mt-1">{stepSubtitles[step - 1]}</p>
          </div>

          <form className="space-y-5" onSubmit={(e) => e.preventDefault()}>
            
            {/* Step 1: Create Account */}
            {step === 1 && (
              <div className="space-y-4 animate-[fadeIn_300ms_ease-out]">
                <Input label="Full Name" name="fullName" value={form.fullName} onChange={updateField} placeholder="Enter your full name" />
                <Input label="Email Address" name="email" type="email" value={form.email} onChange={updateField} placeholder="Enter your email" />
                <Input label="Phone Number" name="phone" type="tel" value={form.phone} onChange={updateField} placeholder="Enter your phone number" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Password" name="password" type="password" value={form.password} onChange={updateField} placeholder="Create a strong password" />
                  <Input label="Confirm Password" name="confirmPassword" type="password" value={form.confirmPassword} onChange={updateField} placeholder="Confirm your password" />
                </div>
              </div>
            )}

            {/* Step 2: Personal Information */}
            {step === 2 && (
              <div className="space-y-5 animate-[fadeIn_300ms_ease-out]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Date of Birth" name="dateOfBirth" type="date" value={form.dateOfBirth} onChange={updateField} />
                  <Select label="Gender" name="gender" value={form.gender} onChange={updateField} options={['Male', 'Female', 'Other', 'Prefer not to say']} />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Profile Picture (Optional)</label>
                  <div className="border-2 border-dashed border-slate-200 rounded-2xl p-8 flex flex-col items-center justify-center text-slate-500 hover:bg-slate-50 hover:border-red-300 transition cursor-pointer bg-slate-50/50">
                    <UploadCloud size={32} className="mb-2 text-slate-400" />
                    <span className="text-sm font-semibold text-slate-700">Upload your photo</span>
                    <span className="text-xs mt-1">JPG, PNG up to 2MB</span>
                  </div>
                </div>
              </div>
            )}

            {/* Step 3: Blood Information */}
            {step === 3 && (
              <div className="space-y-4 animate-[fadeIn_300ms_ease-out]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select label="Blood Group" name="bloodGroup" value={form.bloodGroup} onChange={updateField} options={['A', 'B', 'AB', 'O']} />
                  <Select label="Rh Factor" name="rhFactor" value={form.rhFactor} onChange={updateField} options={['+', '-']} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Last Donation Date (Optional)" name="lastDonationDate" type="date" value={form.lastDonationDate} onChange={updateField} />
                  <Select label="Donation Frequency" name="donationFrequency" value={form.donationFrequency} onChange={updateField} options={['First Time', 'Regular (Every 3-6 months)', 'Occasional', 'Rare']} />
                </div>
                <Select label="Health Status" name="healthStatus" value={form.healthStatus} onChange={updateField} options={['Healthy', 'On Medication', 'Recovering', 'Other']} />
              </div>
            )}

            {/* Step 4: Location Details */}
            {step === 4 && (
              <div className="space-y-4 animate-[fadeIn_300ms_ease-out]">
                <Input label="Address Line 1" name="addressLine1" value={form.addressLine1} onChange={updateField} placeholder="Street name, landmark, building number" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select label="Country" name="country" value={form.country} onChange={handleCountryChange} options={countries} />
                  <Select 
                    label="State" 
                    name="state" 
                    value={states.includes(form.state) ? form.state : (form.state ? 'Other' : '')} 
                    onChange={(e) => {
                      const val = e.target.value
                      if (val === 'Other') {
                        setForm(current => ({ ...current, state: 'Other', city: '' }))
                      } else {
                        setForm(current => ({ ...current, state: val, city: '' }))
                      }
                    }} 
                    options={['', ...states, 'Other']} 
                  />
                </div>
                {showCustomStateInput && (
                  <Input 
                    label="Custom State Name" 
                    name="state" 
                    value={form.state === 'Other' ? '' : form.state} 
                    onChange={updateField} 
                    placeholder="Type your state name" 
                  />
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select 
                    label="City" 
                    name="city" 
                    value={cities.includes(form.city) ? form.city : (form.city ? 'Other' : '')} 
                    onChange={(e) => {
                      const val = e.target.value
                      if (val === 'Other') {
                        setForm(current => ({ ...current, city: 'Other' }))
                      } else {
                        setForm(current => ({ ...current, city: val }))
                      }
                    }} 
                    options={['', ...cities, 'Other']} 
                  />
                  {showCustomCityInput && (
                    <Input 
                      label="Custom City Name" 
                      name="city" 
                      value={form.city === 'Other' ? '' : form.city} 
                      onChange={updateField} 
                      placeholder="Type your city name" 
                    />
                  )}
                  <Input label="Pincode" name="pincode" value={form.pincode} onChange={updateField} placeholder="Enter your pincode" />
                </div>
                <label className="flex items-center gap-2 cursor-pointer pt-2 group">
                  <input type="checkbox" onChange={handleLocationPermission} className="w-4 h-4 rounded border-slate-300 text-red-600 focus:ring-red-500 cursor-pointer" />
                  <span className="text-sm font-semibold text-slate-700 group-hover:text-red-600 transition">Use my current location</span>
                </label>
              </div>
            )}

            {/* Step 5: Additional Information */}
            {step === 5 && (
              <div className="space-y-4 animate-[fadeIn_300ms_ease-out]">
                <Input label="Occupation" name="occupation" value={form.occupation} onChange={updateField} placeholder="Enter your occupation" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input label="Emergency Contact Name" name="emergencyContactName" value={form.emergencyContactName} onChange={updateField} placeholder="Enter name" />
                  <Input label="Emergency Contact Number" name="emergencyContactPhone" type="tel" value={form.emergencyContactPhone} onChange={updateField} placeholder="Enter phone number" />
                </div>
                <Select label="Why do you want to donate?" name="donationReason" value={form.donationReason} onChange={updateField} options={['To save lives', 'For a friend/family', 'Community Service', 'Other']} />
              </div>
            )}

            {/* Step 6: Complete */}
            {step === 6 && (
              <div className="space-y-6 text-center py-6 animate-[fadeIn_300ms_ease-out]">
                <div className="w-24 h-24 rounded-full bg-emerald-100 flex items-center justify-center mx-auto text-emerald-600 mb-6 ring-8 ring-emerald-50">
                  <CheckCircle2 size={48} strokeWidth={2.5} />
                </div>
                <div className="space-y-3 max-w-sm mx-auto text-left border border-slate-100 rounded-2xl p-5 bg-slate-50/50">
                  <div className="flex items-center gap-2 text-sm text-slate-600 font-medium">
                    <CheckCircle2 size={16} className="text-emerald-500" /> All your information is secure
                  </div>
                  <div className="flex items-center gap-2 text-sm text-slate-600 font-medium">
                    <CheckCircle2 size={16} className="text-emerald-500" /> We respect your privacy
                  </div>
                  <div className="flex items-center gap-2 text-sm text-slate-600 font-medium">
                    <CheckCircle2 size={16} className="text-emerald-500" /> You can update anytime
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-8 border-t border-slate-100 mt-8">
              {step === 1 ? (
                 <div className="text-sm font-medium text-slate-500">
                   Already have an account? <Link to="/login" className="text-red-600 font-bold hover:underline">Login</Link>
                 </div>
              ) : (
                <button type="button" onClick={handleBack} className="px-6 py-3 rounded-xl border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50 transition">
                  Back
                </button>
              )}

              {step < 6 ? (
                <button type="button" onClick={handleNext} className="ml-auto px-8 py-3 rounded-xl bg-red-600 text-white text-sm font-bold shadow-sm hover:bg-red-700 transition flex items-center gap-2">
                  Next <ChevronRight size={16} />
                </button>
              ) : (
                <button type="button" onClick={handleRegister} disabled={loading} className="px-8 py-3 rounded-xl bg-red-600 text-white text-sm font-bold shadow-sm hover:bg-red-700 transition disabled:opacity-60 flex-1 ml-4 sm:ml-0 sm:flex-none">
                  {loading ? 'Processing...' : 'Complete Registration'}
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Footer features */}
        <div className="w-full max-w-[800px] mt-12 grid grid-cols-2 md:grid-cols-4 gap-4 px-4 sm:px-0 opacity-80">
          <Feature icon={<Shield size={20} />} title="100% Secure" desc="Encrypted data" />
          <Feature icon={<Users size={20} />} title="Trusted" titleColor="text-slate-900" desc="Verified donors" />
          <Feature icon={<HeartPulse size={20} />} title="Save Lives" titleColor="text-slate-900" desc="Big impact" />
          <Feature icon={<HelpCircle size={20} />} title="Need Help?" titleColor="text-slate-900" desc="Contact Support" link={true} />
        </div>
      </div>
    </div>
  )
}

function Input({ label, name, type = 'text', value, onChange, placeholder }) {
  return (
    <div>
      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">{label}</label>
      <input type={type} name={name} value={value} onChange={onChange} placeholder={placeholder} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-red-500 focus:ring-1 focus:ring-red-500" />
    </div>
  )
}

function Select({ label, name, value, onChange, options, disabled }) {
  return (
    <div>
      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">{label}</label>
      <select name={name} value={value} onChange={onChange} disabled={disabled} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-red-500 focus:ring-1 focus:ring-red-500 disabled:bg-slate-50 disabled:text-slate-400">
        <option value="">Select...</option>
        {options.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
      </select>
    </div>
  )
}

function Feature({ icon, title, desc, titleColor = "text-slate-900", link }) {
  return (
    <div className="flex items-start gap-3 p-4 rounded-2xl bg-white border border-slate-100">
      <div className="text-red-500 shrink-0">{icon}</div>
      <div>
        <p className={`text-xs font-bold ${titleColor}`}>{title}</p>
        {link ? (
          <a href="#" className="text-[10px] text-slate-500 underline font-medium mt-0.5 block">{desc}</a>
        ) : (
          <p className="text-[10px] text-slate-500 font-medium mt-0.5">{desc}</p>
        )}
      </div>
    </div>
  )
}
