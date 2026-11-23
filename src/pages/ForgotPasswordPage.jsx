import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient'
import { emailPattern } from '../lib/validation'
import AuthCard from '../components/AuthCard'
import { Field } from '../components/AuthFields'
import { ArrowLeft } from 'lucide-react'

export default function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const [notice, setNotice] = useState({ type: 'info', message: '' })

  const handleReset = async (event) => {
    event.preventDefault()
    if (loading) return
    setNotice({ type: 'info', message: '' })
    const address = email.trim().toLowerCase()
    if (!emailPattern.test(address)) {
      setInvalid(true)
      setNotice({ type: 'error', message: 'Enter a valid email address.' })
      document.getElementById('forgot-email')?.focus()
      return
    }
    setInvalid(false)
    setLoading(true)

    try {
      if (isSupabaseConfigured) {
        const { error } = await supabase.auth.resetPasswordForEmail(address, {
          redirectTo: `${window.location.origin}/reset-password`,
        })
        // Rate-limit errors are surfaced; other errors are hidden so the page
        // never reveals whether an account exists for this address.
        if (error && (error.status === 429 || /rate limit/i.test(error.message))) {
          setNotice({ type: 'error', message: 'Too many reset requests. Wait a few minutes and try again.' })
          return
        }
        if (error) console.warn('Password reset request failed:', error)
      }
      setNotice({
        type: 'success',
        message: isSupabaseConfigured
          ? 'If an account exists for this email, a reset link is on its way. Check your inbox and spam folder.'
          : 'Preview mode: no email was sent.',
      })
      setEmail('')
    } catch (err) {
      console.error('Password reset email error:', err)
      setNotice({ type: 'error', message: 'The reset email could not be requested. Check your connection and try again.' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthCard>
      <button
        type="button"
        onClick={() => navigate('/login')}
        className="inline-flex w-fit items-center gap-1.5 rounded-md py-1 text-sm font-medium text-slate-900 transition hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Back to login
      </button>

      <p className="mt-4 text-base text-slate-900 md:mt-6 md:text-lg short:mt-2">Forgot your password?</p>
      <h1 className="mt-1 font-serif text-[2.05rem] font-normal leading-[1.06] tracking-[-0.01em] text-slate-950 sm:text-[2.6rem] md:text-[clamp(1.9rem,3.5vw,2.9rem)] short:md:text-[clamp(1.9rem,3.2vw,2.4rem)]">
        <span className="whitespace-nowrap">Let&apos;s Get You</span><br /><span className="whitespace-nowrap">Back In</span>
      </h1>
      <p className="mt-3 text-sm text-slate-700">Enter the email you registered with. We&apos;ll send a link to choose a new password.</p>

      <form onSubmit={handleReset} className="mt-5 space-y-3 md:mt-6 short:mt-4" noValidate>
        <Field
          id="forgot-email"
          label="Email address"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => { setEmail(e.target.value); if (invalid) setInvalid(false) }}
          invalid={invalid}
          describedBy={notice.message ? 'forgot-notice' : undefined}
        />

        {notice.message ? (
          <p
            id="forgot-notice"
            role={notice.type === 'error' ? 'alert' : 'status'}
            className={`rounded-lg px-3 py-2 text-sm ${notice.type === 'error' ? 'bg-red-50 font-medium text-red-800' : 'bg-emerald-50 text-emerald-900'}`}
          >
            {notice.message}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={loading}
          className="h-12 w-full rounded-xl bg-red-600 text-[15px] font-semibold text-white transition hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-60 short:h-11"
        >
          {loading ? 'Sending link…' : 'Send reset link'}
        </button>
      </form>

      <p className="mt-4 text-center text-sm text-slate-700 short:mt-3">
        Remembered it? <Link to="/login" className="font-semibold text-red-700 underline-offset-4 hover:underline">Log in</Link>
        <span aria-hidden="true" className="mx-2 text-slate-400">·</span>
        New here? <Link to="/register" className="font-semibold text-red-700 underline-offset-4 hover:underline">Sign up</Link>
      </p>

      <p className="mt-auto pt-4 text-center text-xs leading-5 text-slate-600 short:pt-3">
        Reset links expire after a short time and work once. Read our <Link to="/privacy" className="font-medium text-slate-800 underline underline-offset-2 hover:text-red-700">Privacy Policy</Link> and <Link to="/terms" className="font-medium text-slate-800 underline underline-offset-2 hover:text-red-700">Terms of Use</Link>.
      </p>
    </AuthCard>
  )
}
