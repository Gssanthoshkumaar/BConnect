import { useState } from 'react'
import { Link } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient'
import { emailPattern } from '../lib/validation'
import Toast from '../components/Toast'
import BrandLogo from '../components/BrandLogo'
import { Mail, ArrowLeft } from 'lucide-react'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState({ type: 'info', message: '' })

  const handleReset = async (event) => {
    event.preventDefault()
    if (loading) return
    setNotice({ type: 'info', message: '' })
    const address = email.trim().toLowerCase()
    if (!emailPattern.test(address)) {
      setNotice({ type: 'error', message: 'Enter a valid email address.' })
      return
    }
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(254,242,242,0.95),_rgba(248,250,252,1))] p-6 text-slate-900">
      <Toast message={notice.message} type={notice.type} onDismiss={() => setNotice({ type: 'info', message: '' })} />

      <main className="w-full max-w-[460px] space-y-6 rounded-2xl border border-slate-200 bg-white p-8 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.15)] sm:p-10">
        <div className="flex flex-col items-center space-y-3 text-center">
          <BrandLogo size={48} showText={false} />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-red-700">Account security</p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">Forgot password?</h1>
          </div>
          <p className="max-w-sm text-sm text-slate-600">
            Enter the email you registered with and we will send a link to reset your password.
          </p>
        </div>

        <form onSubmit={handleReset} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="forgot-email" className="block text-xs font-bold text-slate-700">Email address</label>
            <div className="relative">
              <Mail size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="block w-full rounded-2xl border border-slate-200 bg-white py-3.5 pl-11 pr-4 text-sm text-slate-900 outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100"
              />
            </div>
          </div>

          <button type="submit" disabled={loading} className="w-full rounded-full bg-red-600 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50">
            {loading ? 'Sending link…' : 'Send reset link'}
          </button>
        </form>

        <div className="border-t border-slate-100 pt-4 text-center">
          <Link to="/login" className="inline-flex items-center gap-1.5 text-sm font-bold text-red-700 transition hover:text-red-800">
            <ArrowLeft size={14} aria-hidden="true" /> Back to login
          </Link>
        </div>
      </main>
    </div>
  )
}
