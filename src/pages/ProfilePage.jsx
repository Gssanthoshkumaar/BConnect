import { useContext, useState, useEffect } from 'react'
import { AuthContext } from '../lib/auth'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'
import { fetchReverseGeocode } from '../lib/utils'
import Toast from '../components/Toast'
import { ALL_STATES, STATES_AND_DISTRICTS } from '../lib/locationData'
import { MapPin, ShieldCheck, Heart, User, Sparkles, LogOut } from 'lucide-react'

export default function ProfilePage() {
  const { profile, setProfile, setGlobalLoading, signOut } = useContext(AuthContext)
  const [editing, setEditing] = useState(false)
  const [bio, setBio] = useState(profile?.additional_info || '')
  const [addressLine1, setAddressLine1] = useState(profile?.address_line1 || '')
  const [city, setCity] = useState(profile?.city || '')
  const [state, setState] = useState(profile?.state || '')
  const [country, setCountry] = useState(profile?.country || 'India')
  const [notice, setNotice] = useState({ type: 'info', message: '' })

  useEffect(() => {
    if (profile) {
      setBio(profile.additional_info || '')
      setAddressLine1(profile.address_line1 || '')
      setCity(profile.city || '')
      setState(profile.state || '')
      setCountry(profile.country || 'India')
    }
  }, [profile])

  const handleLogout = async () => {
    try {
      await signOut()
      setNotice({ type: 'success', message: 'Logged out successfully!' })
    } catch (err) {
      console.error('Logout failed:', err)
      setNotice({ type: 'error', message: 'Failed to logout. Please try again.' })
    }
  }

  const handleGPSDetect = () => {
    if (!navigator.geolocation) {
      setNotice({ type: 'warning', message: 'Location access is not supported on this device.' })
      return
    }

    setGlobalLoading?.({ isVisible: true, message: 'Detecting your coordinates...' })
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const lat = position.coords.latitude
          const lon = position.coords.longitude
          const geo = await fetchReverseGeocode(lat, lon)

          // Parse road/suburb for Address Line 1
          const road = geo.raw?.address?.road || geo.raw?.address?.suburb || geo.raw?.address?.neighbourhood || geo.raw?.address?.pedestrian || ''
          setAddressLine1(road)
          setCity(geo.city || '')
          setState(geo.state || '')
          setCountry(geo.country || 'India')
          setNotice({ type: 'success', message: `📍 Successfully detected: ${geo.city || 'Unknown'}` })
        } catch (err) {
          console.error(err)
          setNotice({ type: 'error', message: 'Failed to reverse geocode location.' })
        } finally {
          setGlobalLoading?.({ isVisible: false, message: '' })
        }
      },
      () => {
        setNotice({ type: 'warning', message: 'Location permission was denied by browser settings.' })
        setGlobalLoading?.({ isVisible: false, message: '' })
      },
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }

  const handleSave = async () => {
    setEditing(false)
    setGlobalLoading?.({ isVisible: true, message: 'Saving profile changes...' })

    const updatedProfile = {
      ...profile,
      additional_info: bio,
      address_line1: addressLine1,
      city,
      state,
      country
    }

    // 1. Update React local Auth State
    setProfile(updatedProfile)

    // 2. Persist in Supabase
    if (isSupabaseConfigured && profile?.id) {
      try {
        const { error } = await supabase
          .from('profiles')
          .update({
            address_line1: addressLine1,
            city,
            state,
            country
          })
          .eq('id', profile.id)

        if (error) throw error
        setNotice({ type: 'success', message: 'Profile saved successfully!' })
      } catch (err) {
        console.error('Failed to sync profile changes to Supabase:', err)
        setNotice({ type: 'error', message: 'Sync failed, but changes are saved locally.' })
      } finally {
        setGlobalLoading?.({ isVisible: false, message: '' })
      }
    } else {
      setNotice({ type: 'success', message: 'Changes saved locally.' })
      setGlobalLoading?.({ isVisible: false, message: '' })
    }
  }

  return (
    <div className="space-y-8 max-w-4xl mx-auto py-4">
      <Toast message={notice.message} type={notice.type} onDismiss={() => setNotice({ type: 'info', message: '' })} />

      <section className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-red-50 text-2xl font-bold text-red-600">
              {profile?.full_name?.charAt(0) || 'U'}
            </div>
            <div>
              <p className="text-sm uppercase tracking-[0.3em] text-red-600">Verified Donor</p>
              <h1 className="mt-1 text-2xl font-extrabold text-slate-900">{profile?.full_name || 'Donor Profile'}</h1>
            </div>
          </div>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setEditing((current) => !current)}
              className="rounded-full border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
            >
              {editing ? 'Cancel' : 'Edit profile'}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-5 py-2.5 text-xs font-bold text-red-600 hover:bg-red-100 transition"
            >
              <LogOut size={13} />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* View/Edit Grid */}
        <div className="mt-8 grid gap-6 sm:grid-cols-2 text-xs sm:text-sm">
          <div className="rounded-3xl bg-slate-50 p-6 space-y-1">
            <p className="text-slate-500">Full Name</p>
            <p className="font-bold text-slate-900 text-base">{profile?.full_name}</p>
          </div>
          <div className="rounded-3xl bg-slate-50 p-6 space-y-1">
            <p className="text-slate-500">Blood Group</p>
            <p className="font-bold text-slate-900 text-base">{profile?.blood_group || 'O+'}</p>
          </div>

          {/* Location details card */}
          <div className="rounded-3xl bg-slate-50 p-6 sm:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800 text-base">Address & Location Details</span>
              {editing && (
                <button
                  type="button"
                  onClick={handleGPSDetect}
                  className="flex items-center gap-1.5 rounded-full bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-red-700 transition"
                >
                  <MapPin size={12} /> Detect Location (GPS)
                </button>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block sm:col-span-3 space-y-1">
                <span className="text-xs text-slate-500 font-semibold">Address Line 1</span>
                <input
                  type="text"
                  value={addressLine1}
                  disabled={!editing}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  placeholder="Street address, building, landmark"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none transition focus:border-red-500 disabled:opacity-75 disabled:bg-transparent"
                />
              </label>

              {editing ? (
                <>
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-500 font-semibold">State</span>
                    <select
                      value={state}
                      onChange={(e) => {
                        const s = e.target.value
                        setState(s)
                        const districts = STATES_AND_DISTRICTS[s] || []
                        if (districts.length > 0) {
                          setCity(districts[0])
                        } else {
                          setCity('')
                        }
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none transition focus:border-red-500"
                    >
                      <option value="">Select State</option>
                      {ALL_STATES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs text-slate-500 font-semibold">City</span>
                    {STATES_AND_DISTRICTS[state] ? (
                      <div className="space-y-2">
                        <select
                          value={STATES_AND_DISTRICTS[state].includes(city) ? city : 'Other'}
                          onChange={(e) => {
                            const val = e.target.value
                            if (val === 'Other') {
                              setCity('Other')
                            } else {
                              setCity(val)
                            }
                          }}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none transition focus:border-red-500"
                        >
                          {STATES_AND_DISTRICTS[state].map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                          <option value="Other">Other / Type manually</option>
                        </select>
                        {(!STATES_AND_DISTRICTS[state].includes(city) || city === 'Other') && (
                          <input
                            type="text"
                            value={city === 'Other' ? '' : city}
                            onChange={(e) => setCity(e.target.value)}
                            placeholder="Type custom city/district"
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none transition focus:border-red-500"
                          />
                        )}
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Type city manually"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none transition focus:border-red-500"
                      />
                    )}
                  </label>
                </>
              ) : (
                <>
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-500 font-semibold">City</span>
                    <input
                      type="text"
                      value={city}
                      disabled
                      className="w-full rounded-xl border border-slate-200 bg-transparent px-3 py-2.5 outline-none opacity-75"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs text-slate-500 font-semibold">State</span>
                    <input
                      type="text"
                      value={state}
                      disabled
                      className="w-full rounded-xl border border-slate-200 bg-transparent px-3 py-2.5 outline-none opacity-75"
                    />
                  </label>
                </>
              )}

              <label className="block space-y-1 sm:col-span-3 md:col-span-1">
                <span className="text-xs text-slate-500 font-semibold">Country</span>
                <input
                  type="text"
                  value={country}
                  disabled={!editing}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Enter country"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 outline-none transition focus:border-red-500 disabled:opacity-75 disabled:bg-transparent"
                />
              </label>
            </div>
          </div>

          <div className="rounded-3xl bg-slate-50 p-6 space-y-1">
            <p className="text-slate-500">Contact Mobile</p>
            <p className="font-bold text-slate-900 text-base">{profile?.phone_number || 'N/A'}</p>
          </div>
          <div className="rounded-3xl bg-slate-50 p-6 space-y-1">
            <p className="text-slate-500">Donation Availability</p>
            <p className="font-bold text-slate-900 text-base">{profile?.availability || 'Available'}</p>
          </div>
        </div>

        {/* Biography Notes */}
        <div className="mt-8 border-t border-slate-100 pt-6">
          <label className="block text-sm font-bold text-slate-700">Biography / Donation Notes</label>
          <textarea
            value={bio}
            disabled={!editing}
            onChange={(event) => setBio(event.target.value)}
            rows="4"
            placeholder="Introduce yourself, list any travel history or health summaries for other members..."
            className="mt-3 w-full rounded-3xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-red-500 disabled:opacity-80 focus:ring-2 focus:ring-red-100"
          />
          
          {editing && (
            <button
              type="button"
              onClick={handleSave}
              className="mt-5 rounded-full bg-red-600 px-6 py-3 text-xs font-bold text-white shadow-sm hover:bg-red-700 transition"
            >
              Save Profile changes
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
