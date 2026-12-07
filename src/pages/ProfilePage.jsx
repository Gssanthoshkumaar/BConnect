import { useContext, useEffect, useRef, useState } from 'react'
import { AuthContext } from '../lib/auth'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'
import { PROFILE_COLUMNS, friendlyError, locateCity } from '../lib/utils'
import { addressChange, withContactDetails } from '../lib/profileApi'
import { validateProfileEdit } from '../lib/validation'
import Toast from '../components/Toast'
import { citiesFor, statesFor } from '../lib/locationData'
import { MapPin, LogOut } from 'lucide-react'
import { useT } from '../lib/i18n.js'

const fieldClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100 aria-[invalid=true]:border-red-600'
const ERROR_ID = 'profile-form-error'

// The field a validateProfileEdit() message is about, so it can be marked
// aria-invalid and focused instead of the message only appearing in a toast.
function fieldForError(draft, message) {
  if (message === 'Keep the address under 200 characters.') return 'address'
  if (message === 'Keep your notes under 1000 characters.') return 'notes'
  if (message === 'Enter your city.') return 'city'
  if (message === 'Location names must be under 80 characters.') {
    if ((draft.city || '').length > 80) return 'city'
    if ((draft.state || '').length > 80) return 'state'
    return 'country'
  }
  return ''
}

// Notices are kept in English with their values and translated when shown,
// so switching language also changes a notice already on screen.
function translateMessage(t, text, vars) {
  if (!vars) return t(text)
  return t(text, Object.fromEntries(Object.entries(vars).map(([key, value]) => [key, typeof value === 'string' ? t(value) : value])))
}

function draftFrom(profile) {
  return {
    bio: profile?.additional_info || '',
    addressLine1: profile?.address_line1 || '',
    city: profile?.city || '',
    state: profile?.state || '',
    country: profile?.country || 'India',
  }
}

export default function ProfilePage() {
  const { profile, setProfile, signOut } = useContext(AuthContext)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [locating, setLocating] = useState(false)
  const [availabilitySaving, setAvailabilitySaving] = useState(false)
  // Hiding takes a second, deliberate tap: a one-tap hide on a phone took a
  // donor out of Find blood without them meaning to.
  const [confirmHide, setConfirmHide] = useState(false)
  const keepListedRef = useRef(null)
  const [loggingOut, setLoggingOut] = useState(false)
  const [manualCity, setManualCity] = useState(false)
  const [draft, setDraft] = useState(() => draftFrom(profile))
  const [notice, setNotice] = useState({ type: 'info', message: '' })
  // A validation problem in the edit form: { field, message }.
  const [formError, setFormError] = useState(null)
  const formRef = useRef(null)
  const t = useT()

  const setField = (key, value) => {
    setFormError(null)
    setDraft((current) => ({ ...current, [key]: value }))
  }

  const startEditing = () => {
    setDraft(draftFrom(profile))
    setManualCity(false)
    setFormError(null)
    setEditing(true)
  }

  const persist = async (changes) => {
    if (!isSupabaseConfigured || !profile?.id) {
      const next = { ...profile, ...changes }
      setProfile(next)
      return next
    }
    const { data, error } = await supabase.from('profiles').update(changes).eq('id', profile.id).select(PROFILE_COLUMNS).single()
    if (error) throw error
    const next = await withContactDetails(data, { ...profile, ...changes })
    setProfile(next)
    return next
  }

  const handleLogout = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await signOut()
    } catch (err) {
      console.error('Logout failed:', err)
      setNotice({ type: 'error', message: 'Logging out failed. Check your connection and try again.' })
      setLoggingOut(false)
    }
  }

  const handleGPSDetect = async () => {
    setLocating(true)
    try {
      const geo = await locateCity()
      setManualCity(false)
      setDraft((current) => ({ ...current, city: geo.city, state: geo.state || current.state, country: geo.country || current.country }))
      setNotice({ type: 'success', message: 'Detected {city}. Review and save your changes.', vars: { city: geo.city } })
    } catch (err) {
      setNotice({ type: 'warning', message: err.message })
    } finally {
      setLocating(false)
    }
  }

  const handleSave = async (event) => {
    event.preventDefault()
    const problem = validateProfileEdit(draft)
    if (problem) {
      const field = fieldForError(draft, problem)
      setFormError({ field, message: problem })
      formRef.current?.querySelector(`[data-field="${field}"]`)?.focus()
      return
    }
    setFormError(null)
    setSaving(true)
    try {
      await persist({
        additional_info: draft.bio.trim() || null,
        ...addressChange(profile?.address_line1, draft.addressLine1),
        city: draft.city.trim(),
        state: draft.state.trim(),
        country: draft.country.trim(),
      })
      setEditing(false)
      setNotice({ type: 'success', message: isSupabaseConfigured ? 'Profile saved.' : 'Preview mode: changes are kept until you reload.' })
    } catch (err) {
      console.error('Profile save failed:', err)
      setNotice({ type: 'error', message: 'Your changes were not saved. {reason}', vars: { reason: friendlyError(err, 'Please try again.') } })
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    if (confirmHide) keepListedRef.current?.focus()
  }, [confirmHide])

  const setAvailability = async (next) => {
    setConfirmHide(false)
    setAvailabilitySaving(true)
    try {
      await persist({ availability: next })
      setNotice({ type: 'success', message: next === 'Available' ? 'You are listed as an available donor.' : 'You are no longer listed as available.' })
    } catch (err) {
      setNotice({ type: 'error', message: 'Availability was not changed. {reason}', vars: { reason: friendlyError(err, 'Please try again.') } })
    } finally {
      setAvailabilitySaving(false)
    }
  }

  const isAvailable = profile?.availability === 'Available'
  const stateOptions = statesFor(draft.country || 'India')
  const cityOptions = citiesFor(draft.country || 'India', draft.state)
  const districts = cityOptions.length ? cityOptions : null
  const cityIsListed = districts?.includes(draft.city)
  // Typing a city not in the list: chosen via "Other", or a saved custom city.
  const typingCity = Boolean(districts) && (manualCity || (Boolean(draft.city) && !cityIsListed))

  // Props for a form field: marked invalid and tied to the message when the error is about it.
  const fieldProps = (field) => ({
    'data-field': field,
    'aria-invalid': formError?.field === field || undefined,
    'aria-describedby': formError?.field === field ? ERROR_ID : undefined,
  })

  return (
    <div className="mx-auto max-w-4xl space-y-8 py-4">
      <Toast message={notice.message ? translateMessage(t, notice.message, notice.vars) : ''} type={notice.type} onDismiss={() => setNotice({ type: 'info', message: '' })} />

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-red-50 text-2xl font-bold text-red-700" aria-hidden="true">
              {profile?.full_name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-sm uppercase tracking-wider text-red-700">
                {t('Donor profile')}
              </p>
              <h1 className="mt-1 text-2xl font-extrabold text-slate-900">{profile?.full_name || t('Your profile')}</h1>
              <p className="text-sm text-slate-600">{profile?.email}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {!editing ? (
              <button type="button" onClick={startEditing} className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50">
                {t('Edit profile')}
              </button>
            ) : null}
            <button type="button" onClick={handleLogout} disabled={loggingOut} className="disabled:opacity-60 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-5 py-2.5 text-xs font-bold text-red-700 transition hover:bg-red-100">
              <LogOut size={13} aria-hidden="true" />
              <span>{t('Log out')}</span>
            </button>
          </div>
        </div>

        <div className="mt-8 grid gap-6 text-sm sm:grid-cols-2">
          <div className="space-y-1 rounded-3xl bg-slate-50 p-6">
            <p className="text-slate-600">{t('Blood group')}</p>
            <p className="text-base font-bold text-slate-900">{profile?.blood_group || t('Not set — add it in your profile')}</p>
          </div>
          <div className="space-y-1 rounded-3xl bg-slate-50 p-6">
            <p className="text-slate-600">{t('Contact mobile (private)')}</p>
            <p className="text-base font-bold text-slate-900">{profile?.phone_number || (profile?.contact_details_unavailable ? t('Could not load right now') : t('Not provided'))}</p>
          </div>

          <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-6 sm:col-span-2">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <p className="text-base font-bold text-slate-900">{t('Donor availability')}</p>
                <p className="mt-1 text-slate-600">
                  {isAvailable
                    ? t('You appear in Find blood with your name, blood group and city.')
                    : t('You are hidden from the donor directory.')}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isAvailable}
                onClick={() => (isAvailable ? setConfirmHide(true) : setAvailability('Available'))}
                disabled={availabilitySaving || confirmHide || !profile?.blood_group}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg px-5 py-2.5 text-xs font-bold transition disabled:opacity-60 ${isAvailable ? 'bg-emerald-700 text-white hover:bg-emerald-800' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
              >
                {availabilitySaving ? t('Saving…') : isAvailable ? t('Available — tap to hide') : t('Unavailable — tap to list me')}
              </button>
            </div>
            {confirmHide ? (
              <div role="group" aria-labelledby="confirm-hide-text" className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <p id="confirm-hide-text" className="text-sm text-slate-800">{t('Hide yourself from Find blood? Nobody can send you a request until you list yourself again.')}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" ref={keepListedRef} onClick={() => setConfirmHide(false)} className="min-h-[44px] rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">
                    {t('Keep me listed')}
                  </button>
                  <button type="button" onClick={() => setAvailability('Unavailable')} className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2">
                    {t('Yes, hide me')}
                  </button>
                </div>
              </div>
            ) : null}
            {!profile?.blood_group ? <p className="text-xs text-amber-800">{t('A confirmed blood group is needed before you can be listed.')}</p> : null}
          </div>
        </div>

        <form ref={formRef} onSubmit={handleSave} className="mt-8 space-y-6 border-t border-slate-100 pt-6" noValidate>
          <fieldset className="space-y-4 rounded-3xl bg-slate-50 p-6" disabled={!editing || saving}>
            <legend className="sr-only">{t('Address and location')}</legend>
            <div className="flex items-center justify-between">
              <p className="text-base font-bold text-slate-800" aria-hidden="true">{t('Address and location')}</p>
              {editing && (
                <button type="button" onClick={handleGPSDetect} disabled={locating} className="flex min-h-[44px] items-center gap-1.5 rounded-full bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-60">
                  <MapPin size={12} aria-hidden="true" /> {locating ? t('Detecting…') : t('Detect my city')}
                </button>
              )}
            </div>

            <div className="grid gap-4 text-sm sm:grid-cols-3">
              <label className="block space-y-1 sm:col-span-3">
                <span className="text-xs font-semibold text-slate-600">{t('Address line 1 (private, optional)')}</span>
                <input type="text" {...fieldProps('address')} value={draft.addressLine1} maxLength={200} autoComplete="address-line1" onChange={(e) => setField('addressLine1', e.target.value)} placeholder={t('Street address, building, landmark')} className={`${fieldClass} disabled:bg-transparent disabled:opacity-80`} />
              </label>

              {editing ? (
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-600">{t('State')}</span>
                  <select {...fieldProps('state')} value={stateOptions.includes(draft.state) ? draft.state : ''} onChange={(e) => { const s = e.target.value; setManualCity(false); setDraft((c) => ({ ...c, state: s, city: '' })) }} className={fieldClass}>
                    <option value="">{draft.state && !stateOptions.includes(draft.state) ? draft.state : t('Select state')}</option>
                    {stateOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
              ) : (
                <ReadOnly label={t('State')} value={profile?.state} />
              )}

              {editing ? (
                <div className="space-y-2">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-600">{t('City')}</span>
                    {districts ? (
                      <select {...(typingCity ? {} : fieldProps('city'))} value={typingCity ? 'Other' : draft.city} onChange={(e) => { const value = e.target.value; setManualCity(value === 'Other'); setField('city', value === 'Other' ? '' : value) }} className={fieldClass}>
                        <option value="">{t('Select city')}</option>
                        {districts.map((c) => <option key={c} value={c}>{c}</option>)}
                        <option value="Other">{t('Other / type manually')}</option>
                      </select>
                    ) : (
                      <input type="text" {...fieldProps('city')} value={draft.city} maxLength={80} onChange={(e) => setField('city', e.target.value)} placeholder={t('Type your city')} className={fieldClass} />
                    )}
                  </label>
                  {typingCity ? (
                    <input type="text" {...fieldProps('city')} aria-label={t('City name')} value={draft.city} maxLength={80} onChange={(e) => setField('city', e.target.value)} placeholder={t('Type your city')} className={fieldClass} />
                  ) : null}
                </div>
              ) : (
                <ReadOnly label={t('City')} value={profile?.city} />
              )}

              {editing ? (
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-600">{t('Country')}</span>
                  <input type="text" {...fieldProps('country')} value={draft.country} maxLength={80} autoComplete="country-name" onChange={(e) => setField('country', e.target.value)} className={fieldClass} />
                </label>
              ) : (
                <ReadOnly label={t('Country')} value={profile?.country} />
              )}
            </div>
          </fieldset>

          <div>
            <label htmlFor="profile-notes" className="block text-sm font-bold text-slate-700">{t('Private notes (optional)')}</label>
            <p className="mt-1 text-xs text-slate-600">{t('Visible only to you. Do not include medical records.')}</p>
            <textarea
              id="profile-notes"
              {...fieldProps('notes')}
              value={editing ? draft.bio : profile?.additional_info || ''}
              disabled={!editing || saving}
              onChange={(event) => setField('bio', event.target.value)}
              rows="4"
              maxLength={1000}
              placeholder={t('For example, the best days for you to donate.')}
              className="mt-3 w-full rounded-3xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100 aria-[invalid=true]:border-red-600 disabled:opacity-80"
            />
          </div>

          {editing && formError ? (
            <p id={ERROR_ID} role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-800">{t(formError.message)}</p>
          ) : null}

          {editing && (
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={saving} className="min-h-[44px] rounded-lg bg-red-600 px-6 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-60">
                {saving ? t('Saving…') : t('Save changes')}
              </button>
              <button type="button" disabled={saving} onClick={() => { setEditing(false); setFormError(null); setDraft(draftFrom(profile)) }} className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-6 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50">
                {t('Cancel')}
              </button>
            </div>
          )}
        </form>
      </section>
    </div>
  )
}

function ReadOnly({ label, value }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-semibold text-slate-600">{label}</p>
      <p className="rounded-xl border border-transparent px-3 py-2.5 text-sm font-semibold text-slate-900">{value || '—'}</p>
    </div>
  )
}
