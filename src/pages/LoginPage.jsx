import { useContext, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AuthContext } from '../lib/auth'
import { clearFlash, peekFlash } from '../lib/flash'
import { takeAuthReturnError } from '../lib/authReturn.js'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient'
import { friendlyError } from '../lib/utils'
import AuthCard from '../components/AuthCard'
import { Field, LinkedText } from '../components/AuthFields'
import GoogleButton from '../components/GoogleButton'
import CaptchaField from '../components/CaptchaField'
import { CAPTCHA_MISSING, captchaEnabled, withCaptcha } from '../lib/captcha'
import { ArrowLeft, Eye, EyeOff } from 'lucide-react'
import { useT } from '../lib/i18n.js'

function safeRedirect(target) {
  // Only allow same-site relative paths, never "//host" or absolute URLs.
  return typeof target === 'string' && target.startsWith('/') && !target.startsWith('//') ? target : '/dashboard'
}

export default function LoginPage() {
  const { setProfile, syncSession, session } = useContext(AuthContext)
  const navigate = useNavigate()
  const location = useLocation()
  const t = useT()
  const redirectTo = safeRedirect(location.state?.from)
  const [notice] = useState(() => location.state?.notice || peekFlash())
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(() => takeAuthReturnError() || '')
  const [info, setInfo] = useState(isSupabaseConfigured ? '' : 'Preview mode: Supabase is not configured, so nothing is saved.')
  const [invalid, setInvalid] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaReset, setCaptchaReset] = useState(0)

  // The flash message is shown once, then forgotten.
  useEffect(() => clearFlash(), [])

  useEffect(() => {
    if (session) navigate(redirectTo, { replace: true })
  }, [session, navigate, redirectTo])

  // "Back" returns to the previous page in this site, or Home when the login
  // page was opened directly.
  const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate('/'))

  const handleLogin = async (event) => {
    event.preventDefault()
    if (loading) return
    setError('')
    setInfo('')

    // Mark the missing field, say what is missing, and move focus there.
    if (!email.trim()) {
      setInvalid('email')
      setError('Enter your email address.')
      document.getElementById('login-email')?.focus()
      return
    }
    if (!password) {
      setInvalid('password')
      setError('Enter your password.')
      document.getElementById('login-password')?.focus()
      return
    }
    setInvalid('')
    setLoading(true)

    if (!isSupabaseConfigured) {
      setProfile({
        id: 'preview-user',
        email: email.trim(),
        full_name: 'Preview User',
        blood_group: 'O+',
        city: 'Chennai',
        availability: 'Available',
        donation_count: 0,
        verified: false,
      })
      setLoading(false)
      navigate(redirectTo)
      return
    }

    if (captchaEnabled && !captchaToken) {
      setError(CAPTCHA_MISSING)
      setLoading(false)
      return
    }

    try {
      const { error: signInError, data } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
        options: withCaptcha({}, captchaToken),
      })
      if (signInError) throw signInError
      if (data.session) {
        // Load the profile before navigating so protected pages render signed in.
        await syncSession(data.session)
        navigate(redirectTo, { replace: true })
      }
    } catch (err) {
      console.error('Login failed:', err)
      const raw = err?.message?.toLowerCase() || ''
      let message = friendlyError(err, 'Login failed. Please try again.')
      if (raw.includes('email not confirmed')) {
        message = 'Your email is not confirmed yet. Open the confirmation link we sent you, then log in.'
      } else if (raw.includes('invalid login credentials')) {
        message = 'Incorrect email or password.'
      } else if (raw.includes('rate limit') || err?.status === 429) {
        message = 'Too many attempts. Wait a minute and try again.'
      }
      setError(message)
    } finally {
      setLoading(false)
      setCaptchaReset((n) => n + 1)
    }
  }

  return (
    <AuthCard art="login">
      <button
        type="button"
        onClick={goBack}
        className="inline-flex w-fit items-center gap-1.5 rounded-md py-1 text-sm font-medium text-slate-900 transition hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
      >
        <ArrowLeft size={16} aria-hidden="true" /> {t('Back')}
      </button>

      <p className="mt-4 text-base text-slate-900 md:mt-6 md:text-lg short:mt-2">{t('Login to')}</p>
      {/* Two lines, as in the reference: each line keeps together and the
          size follows the card's width. */}
      <h1 className="mt-1 font-serif text-[2.05rem] font-normal leading-[1.06] tracking-[-0.01em] text-slate-950 sm:text-[2.6rem] md:text-[clamp(1.9rem,3.5vw,2.9rem)] short:md:text-[clamp(1.9rem,3.2vw,2.4rem)]">
        <span className="whitespace-nowrap">{t('Where Every Drop')}</span><br /><span className="whitespace-nowrap">{t('Finds Its Way')}</span>
      </h1>

      <form onSubmit={handleLogin} className="mt-5 space-y-3 md:mt-6 short:mt-4 short:space-y-2.5" noValidate>
        <Field
          id="login-email"
          label={t('Email address')}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => { setEmail(e.target.value); if (invalid === 'email') setInvalid('') }}
          invalid={invalid === 'email'}
          describedBy={error ? 'login-error' : undefined}
        />
        <Field
          id="login-password"
          label={t('Password')}
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          value={password}
          onChange={(e) => { setPassword(e.target.value); if (invalid === 'password') setInvalid('') }}
          invalid={invalid === 'password'}
          describedBy={error ? 'login-error' : undefined}
        >
          <button
            type="button"
            aria-label={showPassword ? t('Hide password') : t('Show password')}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((v) => !v)}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-slate-600 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          >
            {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </Field>

        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm text-slate-700 underline-offset-4 hover:text-red-700 hover:underline">{t('Forgot password?')}</Link>
        </div>

        <CaptchaField onToken={setCaptchaToken} resetKey={captchaReset} />

        {notice && !error ? <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{t(notice)}</p> : null}
        {error ? <p id="login-error" role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-800">{t(error)}</p> : null}
        {info ? <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{t(info)}</p> : null}

        <button
          type="submit"
          disabled={loading}
          className="h-12 w-full rounded-xl bg-red-600 text-[15px] font-semibold text-white transition hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-60 short:h-11"
        >
          {loading ? t('Logging in…') : t('Log in')}
        </button>
      </form>

      <div className="my-3 flex items-center gap-3 text-xs text-slate-600 short:my-2" aria-hidden="true">
        <span className="h-px flex-1 bg-slate-300" />{t('or')}<span className="h-px flex-1 bg-slate-300" />
      </div>

      <GoogleButton redirectTo={redirectTo} onStart={() => { setError(''); setInfo('') }} />

      <p className="mt-3 text-center text-sm text-slate-700 md:mt-4 short:mt-2">
        {t("Don't have an account?")} <Link to="/register" className="font-semibold text-red-700 underline-offset-4 hover:underline">{t('Sign up')}</Link>
      </p>

      <p className="mt-auto pt-4 text-center text-xs leading-5 text-slate-600 short:pt-3">
        <LinkedText
          text={t('By continuing you agree to the {terms} and {privacy}.')}
          links={{
            terms: <Link to="/terms" className="font-medium text-slate-800 underline underline-offset-2 hover:text-red-700">{t('Terms of Use')}</Link>,
            privacy: <Link to="/privacy" className="font-medium text-slate-800 underline underline-offset-2 hover:text-red-700">{t('Privacy Policy')}</Link>,
          }}
        />
      </p>
    </AuthCard>
  )
}
