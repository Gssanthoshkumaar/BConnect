import { useContext, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AuthContext } from '../lib/auth'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient'
import { citiesFor, countries, statesFor } from '../lib/locationData'
import { BLOOD_GROUPS, PROFILE_COLUMNS, friendlyError, locateCity } from '../lib/utils'
import { withContactDetails } from '../lib/profileApi'
import { normalisePhone, validateProfileCompletion } from '../lib/validation'
import { needsProfileCompletion } from '../lib/profileCompletion.js'
import { safeRedirect } from '../lib/safeRedirect.js'
import AuthCard from '../components/AuthCard'
import { Field, LinkedText, SelectField } from '../components/AuthFields'
import { LogOut, MapPin } from 'lucide-react'
import { useT } from '../lib/i18n.js'

// Which field a validation message is about, so it can be marked and focused.
function fieldFor(message, form) {
  if (!message) return ''
  if (/name/i.test(message)) return 'fullName'
  if (/phone/i.test(message)) return 'phone'
  if (/blood group/i.test(message)) return 'bloodGroup'
  if (/birth|18 years/i.test(message)) return 'dateOfBirth'
  if (/country, state, and city/i.test(message)) {
    if (!form.country) return 'country'
    if (!form.state?.trim() || form.state === 'Other') return 'state'
    return 'city'
  }
  return 'acceptTerms'
}

function maxBirthDate() {
  const now = new Date()
  return `${now.getFullYear() - 18}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function formFrom(profile) {
  return {
    fullName: profile?.full_name || '',
    phone: profile?.phone_number || '',
    dateOfBirth: profile?.date_of_birth || '',
    bloodGroup: profile?.blood_group || '',
    country: profile?.country || 'India',
    state: profile?.state || '',
    city: profile?.city || '',
    listInDirectory: false,
    acceptTerms: false,
  }
}

export default function CompleteProfilePage() {
  const { profile, setProfile, signOut } = useContext(AuthContext)
  const navigate = useNavigate()
  const location = useLocation()
  const t = useT()
  const [form, setForm] = useState(() => formFrom(profile))
  const [invalidField, setInvalidField] = useState('')
  const [notice, setNotice] = useState({ type: 'info', message: '' })
  const [saving, setSaving] = useState(false)
  const [locating, setLocating] = useState(false)
  const next = safeRedirect(location.state?.from)

  const states = useMemo(() => statesFor(form.country), [form.country])
  const cities = useMemo(() => citiesFor(form.country, form.state), [form.country, form.state])
  const stateIsCustom = form.state === 'Other' || (form.state !== '' && !states.includes(form.state))
  const cityIsCustom = form.city === 'Other' || (form.city !== '' && !cities.includes(form.city))

  useEffect(() => {
    if (!invalidField) return
    const el = document.getElementById(`cp-${invalidField}`) || document.getElementById(`cp-${invalidField}-select`)
    el?.focus()
  }, [invalidField])

  // Nothing to complete: carry on to where the person was going.
  if (!needsProfileCompletion(profile) && !saving) return <Navigate to={next} replace />

  const updateField = (e) => {
    const { name, value, type, checked } = e.target
    if (name === invalidField) setInvalidField('')
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  const fieldProps = (name, extra = {}) => ({
    id: `cp-${name}`,
    name,
    value: form[name],
    onChange: updateField,
    invalid: invalidField === name,
    describedBy: notice.type === 'error' && invalidField === name ? 'cp-notice' : extra.describedBy,
    ...extra,
  })
  const selectId = (name) => `cp-${name}-select`

  const handleUseLocation = async () => {
    setLocating(true)
    try {
      const geo = await locateCity()
      setForm((current) => ({ ...current, country: geo.country || current.country, state: geo.state || '', city: geo.city }))
      setNotice({ type: 'success', message: 'Location set to {city}. Check the details below.', vars: { city: geo.city } })
    } catch (error) {
      setNotice({ type: 'warning', message: error.message })
    } finally {
      setLocating(false)
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (saving) return
    const message = validateProfileCompletion(form)
    setInvalidField(fieldFor(message, form))
    if (message) {
      setNotice({ type: 'error', message })
      return
    }
    setSaving(true)
    setNotice({ type: 'info', message: '' })
    const changes = {
      full_name: form.fullName.trim(),
      phone_number: normalisePhone(form.phone),
      date_of_birth: form.dateOfBirth,
      blood_group: form.bloodGroup,
      country: form.country,
      state: form.state.trim(),
      city: form.city.trim(),
      availability: form.listInDirectory ? 'Available' : 'Unavailable',
    }
    try {
      if (!isSupabaseConfigured || !profile?.id) {
        setProfile({ ...profile, ...changes })
      } else {
        const { data, error } = await supabase.from('profiles').update(changes).eq('id', profile.id).select(PROFILE_COLUMNS).single()
        if (error) throw error
        setProfile(await withContactDetails(data, { ...profile, ...changes }))
      }
      navigate(next, { replace: true })
    } catch (error) {
      console.error('Profile completion failed:', error)
      setNotice({ type: 'error', message: 'Your details were not saved. {reason}', vars: { reason: friendlyError(error, 'Please try again.') } })
      setSaving(false)
    }
  }

  return (
    <AuthCard art="register">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-slate-600">{profile?.email}</p>
        <button
          type="button"
          onClick={() => signOut?.()}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-1 text-sm font-medium text-slate-900 transition hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
        >
          <LogOut size={16} aria-hidden="true" /> {t('Log out')}
        </button>
      </div>

      <h1 className="mt-2 font-serif text-[2rem] font-normal leading-[1.1] text-slate-950 sm:text-[2.4rem] short:text-[1.9rem]">
        {t('Complete your profile')}
      </h1>
      <p className="mt-1 text-sm text-slate-700">
        {t('You signed in with Google. Add these details once, the same ones every donor gives, to start using B Connect.')}
      </p>

      <form className="mt-4 space-y-2.5" onSubmit={handleSubmit} noValidate>
        <div className="grid gap-2.5 md:grid-cols-2">
          <Field {...fieldProps('fullName')} label={t('Full name')} autoComplete="name" maxLength={120} />
          <Field {...fieldProps('phone', { describedBy: 'cp-phone-hint' })} label={t('Phone number')} type="tel" autoComplete="tel" />
        </div>
        <p id="cp-phone-hint" className="text-xs text-slate-600">{t('Phone with country code, e.g. +91 98765 43210. Kept private until a donor accepts.')}</p>

        <div className="grid gap-2.5 md:grid-cols-2">
          <Field {...fieldProps('dateOfBirth', { describedBy: 'cp-dob-hint' })} label={t('Date of birth')} type="date" autoComplete="bday" max={maxBirthDate()} />
          <SelectField id={selectId('bloodGroup')} name="bloodGroup" label={t('Blood group')} value={form.bloodGroup} onChange={updateField} options={BLOOD_GROUPS} placeholder={t('Select your blood group')} invalid={invalidField === 'bloodGroup'} />
        </div>
        <p id="cp-dob-hint" className="text-xs text-slate-600">{t('Donors must be 18 or older. Your date of birth is never shown to other users.')}</p>

        <button type="button" onClick={handleUseLocation} disabled={locating} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md py-1 text-sm font-medium text-red-700 hover:underline disabled:opacity-60">
          <MapPin size={16} aria-hidden="true" /> {locating ? t('Finding your city…') : t('Use my current city')}
        </button>
        <div className="grid gap-2.5 md:grid-cols-2">
          <SelectField id={selectId('country')} name="country" label={t('Country')} value={form.country} onChange={(e) => setForm((c) => ({ ...c, country: e.target.value, state: '', city: '' }))} options={countries} placeholder={t('Select country')} invalid={invalidField === 'country'} />
          <SelectField id={selectId('state')} name="state" label={t('State')} value={stateIsCustom ? 'Other' : form.state} onChange={(e) => setForm((c) => ({ ...c, state: e.target.value, city: '' }))} options={[...states, 'Other']} placeholder={t('Select state')} invalid={invalidField === 'state'} />
        </div>
        {stateIsCustom ? (
          <div className="grid gap-2.5 md:grid-cols-2">
            <Field {...fieldProps('state')} value={form.state === 'Other' ? '' : form.state} label={t('State name')} maxLength={80} />
            <Field {...fieldProps('city')} value={form.city === 'Other' ? '' : form.city} label={t('City')} maxLength={80} />
          </div>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            <SelectField id={selectId('city')} name="city" label={t('City')} value={cityIsCustom ? 'Other' : form.city} onChange={(e) => setForm((c) => ({ ...c, city: e.target.value }))} options={[...cities, 'Other']} placeholder={form.state ? t('Select city') : t('Select a state first')} disabled={!form.state} invalid={invalidField === 'city'} />
            {cityIsCustom ? <Field {...fieldProps('city')} value={form.city === 'Other' ? '' : form.city} label={t('City name')} maxLength={80} /> : null}
          </div>
        )}

        <label className="flex items-start gap-3 pt-1 text-[13px] leading-5 text-slate-700">
          <input type="checkbox" name="listInDirectory" checked={form.listInDirectory} onChange={updateField} className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-400 text-red-600 focus:ring-red-500" />
          <span><strong className="font-semibold text-slate-900">{t('List me as an available donor.')}</strong> {t('Signed-in members see your name, blood group and city. You can change this any time.')}</span>
        </label>
        <label className="flex items-start gap-3 text-[13px] leading-5 text-slate-700">
          <input id="cp-acceptTerms" type="checkbox" name="acceptTerms" checked={form.acceptTerms} onChange={updateField} aria-invalid={invalidField === 'acceptTerms' || undefined} className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-400 text-red-600 focus:ring-red-500" />
          <span>
            <LinkedText
              text={t('I have read the {terms} and the {privacy}, and I understand eligibility to donate is confirmed by medical staff.')}
              links={{
                terms: <Link to="/terms" target="_blank" className="font-semibold text-red-700 underline">{t('pilot terms')}</Link>,
                privacy: <Link to="/privacy" target="_blank" className="font-semibold text-red-700 underline">{t('privacy notice')}</Link>,
              }}
            />
          </span>
        </label>

        {notice.message ? (
          <p id="cp-notice" role={notice.type === 'error' ? 'alert' : 'status'} className={`rounded-lg px-3 py-2 text-sm ${notice.type === 'error' ? 'bg-red-50 font-medium text-red-800' : notice.type === 'success' ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'}`}>
            {t(notice.message, notice.vars)}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={saving}
          className="h-12 w-full rounded-xl bg-red-600 text-[15px] font-semibold text-white transition hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-60 short:h-11"
        >
          {saving ? t('Saving…') : t('Save and continue')}
        </button>
      </form>
    </AuthCard>
  )
}
