import { useState } from 'react'
import { Link } from 'react-router-dom'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient'
import Toast from '../components/Toast'
import BrandLogo from '../components/BrandLogo'
import { Mail, ArrowLeft } from 'lucide-react'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState({ type: 'info', message: '' })

  const handleReset = async (event) => {
    event.preventDefault()
    setNotice({ type: 'info', message: '' })
    setLoading(true)

    try {
      const resetUrl = `${window.location.origin}/reset-password`
      
      if (isSupabaseConfigured) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: resetUrl,
        })
        if (error) throw error

        setNotice({ 
          type: 'success', 
          message: 'Password reset link sent successfully! Please check your email inbox.' 
        })
      } else {
        setNotice({ 
          type: 'success', 
          message: `Preview Mode: Simulated reset link sent to ${email} (redirects to ${resetUrl}).` 
        })
      }
      setEmail('')
    } catch (err) {
      console.error('Password reset email error:', err)
      setNotice({ 
        type: 'error', 
        message: err.message || 'Failed to dispatch reset email. Please try again.' 
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(254,242,242,0.95),_rgba(248,250,252,1))] flex flex-col items-center justify-center p-6 text-slate-900">
      <Toast message={notice.message} type={notice.type} onDismiss={() => setNotice({ type: 'info', message: '' })} />

      <div className="w-full max-w-[460px] rounded-[2rem] border border-slate-200 bg-white p-8 sm:p-10 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.15)] space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <BrandLogo size={48} />
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-red-650">Account Security</p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-900">Forgot Password?</h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 max-w-sm">
            Enter your registered email address below, and we will send you a secure link to reset your password.
          </p>
        </div>

        <form onSubmit={handleReset} className="space-y-4">
          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-slate-700">Email Address</span>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                <Mail size={16} className="text-slate-400" />
              </div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email address"
                className="block w-full rounded-2xl border border-slate-200 bg-white py-3.5 pl-11 pr-4 text-xs sm:text-sm text-slate-900 outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-red-600 py-3.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-red-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Sending link...' : '📨 Send Password Reset Link'}
          </button>
        </form>

        <div className="border-t border-slate-100 pt-4 text-center">
          <Link to="/login" className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-red-600 hover:text-red-700 transition">
            <ArrowLeft size={14} /> Back to Login
          </Link>
        </div>
      </div>
    </div>
  )
}
