import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { endPasswordRecovery, isPasswordRecovery, isSupabaseConfigured, supabase } from '../lib/supabaseClient'
import { MIN_PASSWORD_LENGTH } from '../lib/validation'
import { friendlyError } from '../lib/utils'
import AuthCard from '../components/AuthCard'
import { Field, LinkedText } from '../components/AuthFields'
import { ArrowLeft, Eye, EyeOff } from 'lucide-react'
import { useT } from '../lib/i18n.js'

const noticeStyle = {
  error: 'bg-red-50 font-medium text-red-800',
  success: 'bg-emerald-50 text-emerald-900',
  warning: 'bg-amber-50 text-amber-900',
}

export default function ResetPasswordPage() {
  const navigate = useNavigate()
  const t = useT()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [invalid, setInvalid] = useState('')
  // Without Supabase (preview mode) the form is shown for layout only.
  const [hasRecoverySession, setHasRecoverySession] = useState(!isSupabaseConfigured)
  const [checking, setChecking] = useState(isSupabaseConfigured)
  const [notice, setNotice] = useState({ type: 'info', message: '' })
  const redirectTimer = useRef(null)

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined
    let active = true
    // The SDK exchanges the link's token (hash or ?code=) for a session on load;
    // getSession() waits for that. Only a recovery session unlocks the form,
    // never an ordinary signed-in session.
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setChecking(false)
      if (data?.session && isPasswordRecovery()) setHasRecoverySession(true)
      else setNotice({ type: 'warning', message: 'This reset link is missing or has expired. Request a new link to continue.' })
    })
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setChecking(false)
        setHasRecoverySession(true)
        setNotice({ type: 'info', message: '' })
      }
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
      clearTimeout(redirectTimer.current)
    }
  }, [])

  // Messages stay English (with their values) and are translated when shown.
  const fail = (field, message, vars) => {
    setInvalid(field)
    setNotice({ type: 'error', message, vars })
    document.getElementById(field)?.focus()
  }

  const handleUpdatePassword = async (event) => {
    event.preventDefault()
    if (loading) return
    setNotice({ type: 'info', message: '' })

    if (password.length < MIN_PASSWORD_LENGTH) {
      fail('new-password', 'Use at least {min} characters.', { min: MIN_PASSWORD_LENGTH })
      return
    }
    if (password !== confirmPassword) {
      fail('confirm-password', 'Passwords do not match.')
      return
    }
    setInvalid('')
    setLoading(true)

    if (!isSupabaseConfigured) {
      setNotice({ type: 'success', message: 'Preview mode: no password was changed.' })
      setLoading(false)
      return
    }

    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      // The reset link is spent: the form must not be reusable in this tab.
      endPasswordRecovery()
      setHasRecoverySession(false)
      setNotice({ type: 'success', message: 'Password updated. Taking you to your dashboard…' })
      redirectTimer.current = setTimeout(() => navigate('/dashboard'), 2000)
    } catch (err) {
      console.error('Password reset update error:', err)
      const message = /password/i.test(err?.message || '') ? err.message : friendlyError(err, 'The password could not be updated. Request a new reset link and try again.')
      setNotice({ type: 'error', message })
    } finally {
      setLoading(false)
    }
  }

  const describedBy = (field) => [field === 'new-password' ? 'reset-hint' : null, invalid === field ? 'reset-notice' : null].filter(Boolean).join(' ') || undefined

  return (
    <AuthCard art="recovery">
      <button
        type="button"
        onClick={() => navigate('/login')}
        className="inline-flex w-fit items-center gap-1.5 rounded-md py-1 text-sm font-medium text-slate-900 transition hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
      >
        <ArrowLeft size={16} aria-hidden="true" /> {t('Back to login')}
      </button>

      <p className="mt-4 text-base text-slate-900 md:mt-6 md:text-lg short:mt-2">{t('Almost there')}</p>
      <h1 className="mt-1 font-serif text-[2.05rem] font-normal leading-[1.06] tracking-[-0.01em] text-slate-950 sm:text-[2.6rem] md:text-[clamp(1.9rem,3.5vw,2.9rem)] short:md:text-[clamp(1.9rem,3.2vw,2.4rem)]">
        <span className="whitespace-nowrap">{t('Choose a New')}</span><br /><span className="whitespace-nowrap">{t('Password')}</span>
      </h1>

      {checking ? (
        <p role="status" className="mt-6 text-sm text-slate-700">{t('Checking your reset link…')}</p>
      ) : hasRecoverySession ? (
        <form onSubmit={handleUpdatePassword} className="mt-5 space-y-3 md:mt-6 short:mt-4" noValidate>
          <Field
            id="new-password"
            label={t('New password')}
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); if (invalid === 'new-password') setInvalid('') }}
            invalid={invalid === 'new-password'}
            describedBy={describedBy('new-password')}
          >
            <button
              type="button"
              aria-label={showPassword ? t('Hide passwords') : t('Show passwords')}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((v) => !v)}
              className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-slate-600 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            >
              {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </Field>
          <Field
            id="confirm-password"
            label={t('Confirm new password')}
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => { setConfirmPassword(e.target.value); if (invalid === 'confirm-password') setInvalid('') }}
            invalid={invalid === 'confirm-password'}
            describedBy={describedBy('confirm-password')}
          />
          <p id="reset-hint" className="text-xs text-slate-600">{t("At least {min} characters. Use a password you don't use anywhere else.", { min: MIN_PASSWORD_LENGTH })}</p>

          {notice.message ? (
            <p id="reset-notice" role={notice.type === 'error' ? 'alert' : 'status'} className={`rounded-lg px-3 py-2 text-sm ${noticeStyle[notice.type] || noticeStyle.warning}`}>
              {t(notice.message, notice.vars)}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="h-12 w-full rounded-xl bg-red-600 text-[15px] font-semibold text-white transition hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-60 short:h-11"
          >
            {loading ? t('Saving…') : t('Save new password')}
          </button>
        </form>
      ) : (
        <div className="mt-5 space-y-3 md:mt-6">
          {notice.message ? (
            <p id="reset-notice" role={notice.type === 'error' ? 'alert' : 'status'} className={`rounded-lg px-3 py-2 text-sm ${noticeStyle[notice.type] || noticeStyle.warning}`}>
              {t(notice.message, notice.vars)}
            </p>
          ) : null}
          {notice.type !== 'success' ? (
            <Link
              to="/forgot-password"
              className="flex h-12 w-full items-center justify-center rounded-xl bg-red-600 text-[15px] font-semibold text-white transition hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper short:h-11"
            >
              {t('Request a new link')}
            </Link>
          ) : null}
        </div>
      )}

      <p className="mt-auto pt-6 text-center text-xs leading-5 text-slate-600 short:pt-4">
        <LinkedText
          text={t("Didn't ask to reset your password? You can ignore the email; your password stays the same. See our {privacy}.")}
          links={{ privacy: <Link to="/privacy" className="font-medium text-slate-800 underline underline-offset-2 hover:text-red-700">{t('Privacy Policy')}</Link> }}
        />
      </p>
    </AuthCard>
  )
}
