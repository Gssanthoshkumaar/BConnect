import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { endPasswordRecovery, isPasswordRecovery, isSupabaseConfigured, supabase } from '../lib/supabaseClient'
import { MIN_PASSWORD_LENGTH } from '../lib/validation'
import { friendlyError } from '../lib/utils'
import Toast from '../components/Toast'
import BrandLogo from '../components/BrandLogo'
import { KeyRound, Eye, EyeOff } from 'lucide-react'

export default function ResetPasswordPage() {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [hasRecoverySession, setHasRecoverySession] = useState(!isSupabaseConfigured)
  const [notice, setNotice] = useState({ type: 'info', message: '' })
  const redirectTimer = useRef(null)

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined
    let active = true
    // The SDK exchanges the link's token (hash or ?code=) for a session on load;
    // getSession() waits for that. Only a recovery session unlocks the form.
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      if (data?.session && isPasswordRecovery()) setHasRecoverySession(true)
      else setNotice({ type: 'warning', message: 'This reset link is missing or has expired. Request a new link to continue.' })
    })
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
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

  const handleUpdatePassword = async (event) => {
    event.preventDefault()
    if (loading) return
    setNotice({ type: 'info', message: '' })

    if (password.length < MIN_PASSWORD_LENGTH) {
      setNotice({ type: 'error', message: `Use at least ${MIN_PASSWORD_LENGTH} characters.` })
      return
    }
    if (password !== confirmPassword) {
      setNotice({ type: 'error', message: 'Passwords do not match.' })
      return
    }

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
      setNotice({ type: 'success', message: 'Password updated. Redirecting you to your dashboard…' })
      redirectTimer.current = setTimeout(() => navigate('/dashboard'), 2000)
    } catch (err) {
      console.error('Password reset update error:', err)
      const message = /password/i.test(err?.message || '') ? err.message : friendlyError(err, 'The password could not be updated. Request a new reset link and try again.')
      setNotice({ type: 'error', message })
    } finally {
      setLoading(false)
    }
  }

  const inputClass = 'block w-full rounded-2xl border border-slate-200 bg-white py-3.5 pl-11 pr-11 text-sm text-slate-900 outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100'

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(254,242,242,0.95),_rgba(248,250,252,1))] p-6 text-slate-900">
      <Toast message={notice.message} type={notice.type} onDismiss={() => setNotice({ type: 'info', message: '' })} />

      <main className="w-full max-w-[460px] space-y-6 rounded-2xl border border-slate-200 bg-white p-8 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.15)] sm:p-10">
        <div className="flex flex-col items-center space-y-3 text-center">
          <BrandLogo size={48} showText={false} />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-red-700">Create new password</p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">Reset password</h1>
          </div>
          <p className="max-w-sm text-sm text-slate-600">Choose a new password of at least {MIN_PASSWORD_LENGTH} characters.</p>
        </div>

        {hasRecoverySession ? (
          <form onSubmit={handleUpdatePassword} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="new-password" className="block text-xs font-bold text-slate-700">New password</label>
              <div className="relative">
                <KeyRound size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input id="new-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
                <button type="button" aria-label={showPassword ? 'Hide passwords' : 'Show passwords'} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 flex items-center pr-4 text-slate-500 hover:text-slate-700">
                  {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="confirm-password" className="block text-xs font-bold text-slate-700">Confirm new password</label>
              <div className="relative">
                <KeyRound size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input id="confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={inputClass} />
              </div>
            </div>

            <button type="submit" disabled={loading} className="w-full rounded-full bg-red-600 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50">
              {loading ? 'Updating password…' : 'Save new password'}
            </button>
          </form>
        ) : (
          <div className="text-center">
            <Link to="/forgot-password" className="inline-flex rounded-lg bg-red-600 px-6 py-3 text-sm font-bold text-white hover:bg-red-700">Request a new link</Link>
          </div>
        )}
      </main>
    </div>
  )
}
