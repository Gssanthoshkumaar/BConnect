import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AuthContext } from '../lib/auth'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient'
import { citiesFor, countries, statesFor } from '../lib/locationData'
import { BLOOD_GROUPS, friendlyError, locateCity } from '../lib/utils'
import { normalisePhone, validateRegistrationStep } from '../lib/validation'
import AuthCard from '../components/AuthCard'
import { Field, LinkedText, SelectField } from '../components/AuthFields'
import GoogleButton from '../components/GoogleButton'
import CaptchaField from '../components/CaptchaField'
import { CAPTCHA_MISSING, captchaEnabled, withCaptcha } from '../lib/captcha'
import { ArrowLeft, MapPin } from 'lucide-react'
import { useT } from '../lib/i18n.js'

const initialForm = {
  fullName: '', email: '', phone: '', password: '', confirmPassword: '',
  dateOfBirth: '', bloodGroup: '',
  country: 'India', state: '', city: '',
  listInDirectory: false, acceptTerms: false,
}

const steps = [
  { title: 'Create account', subtitle: 'Your name and how to sign in' },
  { title: 'Donor details', subtitle: 'Your blood group helps coordinators find compatible donors' },
  { title: 'Location', subtitle: 'Your city lets partners find donors near a hospital' },
  { title: 'Review and consent', subtitle: 'Check your details before creating the account' },
]
const TOTAL_STEPS = steps.length

// The field a step's validation message refers to, so it can be marked
// aria-invalid and focused instead of only showing a message.
function fieldForError(step, form, message) {
  if (!message) return ''
  if (step === 1) {
    if (/name/i.test(message)) return 'fullName'
    if (/email/i.test(message)) return 'email'
    if (/phone/i.test(message)) return 'phone'
    if (/do not match/i.test(message)) return 'confirmPassword'
    return 'password'
  }
  if (step === 2) return /blood group/i.test(message) ? 'bloodGroup' : 'dateOfBirth'
  if (step === 3) {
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

const noticeStyle = {
  error: 'bg-red-50 font-medium text-red-800',
  success: 'bg-emerald-50 text-emerald-900',
  warning: 'bg-amber-50 text-amber-900',
  info: 'bg-amber-50 text-amber-900',
}

export default function RegisterPage() {
  const { setProfile, syncSession, session } = useContext(AuthContext)
  const navigate = useNavigate()
  const location = useLocation()
  const t = useT()
  const [form, setForm] = useState(initialForm)
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [invalidField, setInvalidField] = useState('')
  const [locating, setLocating] = useState(false)
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaReset, setCaptchaReset] = useState(0)
  const [notice, setNotice] = useState(() => (isSupabaseConfigured
    ? { type: 'info', message: '' }
    : { type: 'warning', message: 'Preview mode: Supabase is not configured, so nothing is saved.' }))
  const headingRef = useRef(null)
  const redirectTimer = useRef(null)
  const firstRender = useRef(true)

  useEffect(() => () => clearTimeout(redirectTimer.current), [])

  // Move focus to the step title when the step changes (not on first load).
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return }
    headingRef.current?.focus()
  }, [step])

  useEffect(() => {
    if (!invalidField) return
    const el = document.getElementById(`reg-${invalidField}`) || document.getElementById(`reg-${invalidField}-select`)
    el?.focus()
  }, [invalidField, step])

  // Someone already signed in has nothing to register; send them on, as the
  // login page does.
  useEffect(() => {
    if (session && !loading) navigate('/dashboard', { replace: true })
  }, [session, loading, navigate])

  // Same state and city lists as the profile page.
  const states = useMemo(() => statesFor(form.country), [form.country])
  const cities = useMemo(() => citiesFor(form.country, form.state), [form.country, form.state])
  const stateIsCustom = form.state === 'Other' || (form.state !== '' && !states.includes(form.state))
  const cityIsCustom = form.city === 'Other' || (form.city !== '' && !cities.includes(form.city))

  const updateField = (e) => {
    const { name, value, type, checked } = e.target
    if (name === invalidField) setInvalidField('')
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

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

  const validateCurrent = () => {
    const message = validateRegistrationStep(step, form)
    setInvalidField(fieldForError(step, form, message))
    if (message) {
      setNotice({ type: 'error', message })
      return false
    }
    setNotice({ type: 'info', message: '' })
    return true
  }

  const handleNext = (event) => {
    event?.preventDefault()
    if (validateCurrent()) setStep((s) => Math.min(s + 1, TOTAL_STEPS))
  }

  // "Back" goes to the previous step; on the first step it leaves the page
  // (to the previous page in this site, or Home).
  const handleBack = () => {
    setNotice({ type: 'info', message: '' })
    setInvalidField('')
    if (step > 1) setStep((s) => s - 1)
    else if (location.key !== 'default') navigate(-1)
    else navigate('/')
  }

  const handleRegister = async (event) => {
    event?.preventDefault()
    // After a successful sign-up the form stays visible with the "check your
    // email" notice; a second click must not call signUp again.
    if (loading || submitted) return
    for (let s = 1; s <= TOTAL_STEPS; s += 1) {
      const message = validateRegistrationStep(s, form)
      if (message) {
        setStep(s)
        setInvalidField(fieldForError(s, form, message))
        setNotice({ type: 'error', message })
        return
      }
    }
    setLoading(true)

    const metadata = {
      full_name: form.fullName.trim(),
      phone_number: normalisePhone(form.phone),
      blood_group: form.bloodGroup,
      date_of_birth: form.dateOfBirth,
      country: form.country,
      state: form.state.trim(),
      city: form.city.trim(),
      availability: form.listInDirectory ? 'Available' : 'Unavailable',
    }

    if (!isSupabaseConfigured) {
      setProfile({ id: `preview-${Date.now()}`, email: form.email.trim().toLowerCase(), ...metadata, verified: false, donation_count: 0 })
      setLoading(false)
      navigate('/dashboard')
      return
    }

    if (captchaEnabled && !captchaToken) {
      setNotice({ type: 'error', message: CAPTCHA_MISSING })
      setLoading(false)
      return
    }

    try {
      const { data, error } = await supabase.auth.signUp({
        email: form.email.trim().toLowerCase(),
        password: form.password,
        options: withCaptcha({ data: metadata, emailRedirectTo: `${window.location.origin}/login` }, captchaToken),
      })
      if (error) throw error
      if (data.session) {
        await syncSession?.(data.session)
        navigate('/dashboard')
        return
      }
      setStep(TOTAL_STEPS)
      setSubmitted(true)
      setNotice({ type: 'success', message: 'Account created. Check your email and open the confirmation link, then log in.' })
      redirectTimer.current = setTimeout(() => navigate('/login'), 6000)
    } catch (error) {
      console.error('Registration failed:', error)
      const message = /already registered|already exists/i.test(error?.message || '')
        ? 'An account with this email already exists. Log in or reset your password.'
        : /password/i.test(error?.message || '') ? error.message : friendlyError(error, 'Registration failed. Please try again.')
      setNotice({ type: 'error', message })
    } finally {
      setLoading(false)
      setCaptchaReset((n) => n + 1)
    }
  }

  const current = steps[step - 1]
  const fieldProps = (name, extra = {}) => ({
    id: `reg-${name}`,
    name,
    value: form[name],
    onChange: updateField,
    invalid: invalidField === name,
    describedBy: notice.type === 'error' && invalidField === name ? 'reg-notice' : extra.describedBy,
    ...extra,
  })
  const selectId = (name) => `reg-${name}-select`

  return (
    <AuthCard art="register">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex w-fit items-center gap-1.5 rounded-md py-1 text-sm font-medium text-slate-900 transition hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
        >
          <ArrowLeft size={16} aria-hidden="true" /> {t('Back')}
        </button>
        <p className="text-xs font-medium text-slate-600">{t('Step {step} of {total}', { step, total: TOTAL_STEPS })}</p>
      </div>

      <p className="mt-4 text-base text-slate-900 md:mt-5 md:text-lg short:mt-2 tiny:hidden">{t('Sign up to')}</p>
      <h1 className="mt-0.5 whitespace-nowrap font-serif tiny:mt-2 text-[2.05rem] font-normal leading-[1.08] tracking-[-0.01em] text-slate-950 sm:text-[2.6rem] md:text-[clamp(1.9rem,3.5vw,2.9rem)] short:md:text-[clamp(1.9rem,3.2vw,2.4rem)]">
        {t('Become a Lifesaver')}
      </h1>

      {/* Progress: one bar per step. */}
      <div className="mt-4 flex gap-1.5 short:mt-3" aria-hidden="true">
        {steps.map((item, index) => (
          <span key={item.title} className={`h-1 flex-1 rounded-full ${index < step ? 'bg-red-600' : 'bg-slate-300'}`} />
        ))}
      </div>
      <div className="mt-3 short:mt-2">
        <h2 ref={headingRef} tabIndex={-1} className="text-base font-semibold text-slate-950 focus:outline-none">
          {t(current.title)}
        </h2>
        <p className="text-xs text-slate-600 short:hidden">{t(current.subtitle)}</p>
      </div>

      <form className="mt-3 space-y-2.5" onSubmit={step < TOTAL_STEPS ? handleNext : handleRegister} noValidate>
        {step === 1 && (
          <>
            <div className="grid gap-2.5 md:grid-cols-2">
              <Field {...fieldProps('fullName')} label={t('Full name')} autoComplete="name" maxLength={120} />
              <Field {...fieldProps('phone', { describedBy: 'reg-phone-hint' })} label={t('Phone number')} type="tel" autoComplete="tel" />
            </div>
            <Field {...fieldProps('email')} label={t('Email address')} type="email" autoComplete="email" />
            {/* Side by side even on phones: two short fields, one row. */}
            <div className="grid grid-cols-2 gap-2.5">
              <Field {...fieldProps('password')} label={t('Password')} type="password" autoComplete="new-password" />
              <Field {...fieldProps('confirmPassword')} label={<>{t('Confirm')}<span className="sr-only sm:not-sr-only"> {t('password')}</span></>} type="password" autoComplete="new-password" />
            </div>
            <p id="reg-phone-hint" className="text-xs text-slate-600">{t('Phone with country code, e.g. +91 98765 43210. Kept private until a match is approved.')}</p>
          </>
        )}

        {step === 2 && (
          <>
            <div className="grid gap-2.5 md:grid-cols-2">
              <Field {...fieldProps('dateOfBirth', { describedBy: 'reg-dob-hint' })} label={t('Date of birth')} type="date" autoComplete="bday" max={maxBirthDate()} />
              <SelectField id={selectId('bloodGroup')} name="bloodGroup" label={t('Blood group')} value={form.bloodGroup} onChange={updateField} options={BLOOD_GROUPS} placeholder={t('Select your blood group')} invalid={invalidField === 'bloodGroup'} />
            </div>
            <p id="reg-dob-hint" className="text-xs text-slate-600">{t('Donors must be 18 or older. Your date of birth is never shown to other users.')}</p>
            <p className="rounded-xl bg-field px-4 py-3 text-xs leading-5 text-slate-700">{t('Not sure of your blood group? Check with a blood bank before registering — an incorrect group is unsafe for patients.')}</p>
          </>
        )}

        {step === 3 && (
          <>
            <button type="button" onClick={handleUseLocation} disabled={locating} className="inline-flex items-center gap-1.5 rounded-md py-1 text-sm font-medium text-red-700 hover:underline disabled:opacity-60">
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
          </>
        )}

        {step === 4 && (
          <>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-field px-4 py-3 text-sm short:gap-y-1 short:py-2">
              <Summary label={t('Name')} value={form.fullName} />
              <Summary label={t('Phone')} value={form.phone} />
              <Summary label={t('Email')} value={form.email} wide />
              <Summary label={t('Blood group')} value={form.bloodGroup} />
              <Summary label={t('City')} value={[form.city, form.state].filter(Boolean).join(', ')} />
            </dl>
            <label className="flex items-start gap-3 text-[13px] leading-5 text-slate-700">
              <input type="checkbox" name="listInDirectory" checked={form.listInDirectory} onChange={updateField} className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-400 text-red-600 focus:ring-red-500" />
              <span><strong className="font-semibold text-slate-900">{t('List me as an available donor.')}</strong> {t('Signed-in members see only a pseudonymous entry with your blood group and city. You can change this any time.')}</span>
            </label>
            <label className="flex items-start gap-3 text-[13px] leading-5 text-slate-700">
              <input id="reg-acceptTerms" type="checkbox" name="acceptTerms" checked={form.acceptTerms} onChange={updateField} aria-invalid={invalidField === 'acceptTerms' || undefined} className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-400 text-red-600 focus:ring-red-500" />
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
          </>
        )}

        {step === TOTAL_STEPS ? <CaptchaField onToken={setCaptchaToken} resetKey={captchaReset} /> : null}

        {notice.message ? (
          <p id="reg-notice" role={notice.type === 'error' ? 'alert' : 'status'} className={`rounded-lg px-3 py-2 text-sm ${noticeStyle[notice.type] || noticeStyle.info}`}>
            {t(notice.message, notice.vars)}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={step === TOTAL_STEPS && (loading || submitted)}
          className="h-12 w-full rounded-xl bg-red-600 text-[15px] font-semibold text-white transition hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-60 short:h-11"
        >
          {step < TOTAL_STEPS ? t('Next') : loading ? t('Creating account…') : t('Create account')}
        </button>
      </form>

      {step === 1 ? (
        <>
          {/* The "or" divider is dropped on short screens to save a row. */}
          <div className="my-3 flex items-center gap-3 text-xs text-slate-600 short:hidden" aria-hidden="true">
            <span className="h-px flex-1 bg-slate-300" />{t('or')}<span className="h-px flex-1 bg-slate-300" />
          </div>
          <div className="hidden short:block short:h-2.5" aria-hidden="true" />
          <GoogleButton label={t('Sign up with Google')} onStart={() => setNotice({ type: 'info', message: '' })} />
        </>
      ) : null}

      <p className="mt-3 text-center text-sm text-slate-700 short:mt-2">
        {t('Already have an account?')} <Link to="/login" className="font-semibold text-red-700 underline-offset-4 hover:underline">{t('Log in')}</Link>
      </p>

      <p className="mt-auto pt-4 text-center text-xs leading-5 text-slate-600 short:pt-3">
        <LinkedText
          text={t('By signing up you agree to the {terms} and {privacy}.')}
          links={{
            terms: <Link to="/terms" className="font-medium text-slate-800 underline underline-offset-2 hover:text-red-700">{t('Terms of Use')}</Link>,
            privacy: <Link to="/privacy" className="font-medium text-slate-800 underline underline-offset-2 hover:text-red-700">{t('Privacy Policy')}</Link>,
          }}
        />
      </p>
    </AuthCard>
  )
}

function Summary({ label, value, wide }) {
  return (
    <div className={wide ? 'col-span-2' : undefined}>
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">{label}</dt>
      <dd className="break-words font-medium text-slate-950">{value || '—'}</dd>
    </div>
  )
}
