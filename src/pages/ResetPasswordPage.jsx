import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'
import Toast from '../components/Toast'
import BrandLogo from '../components/BrandLogo'
import { KeyRound, Eye, EyeOff } from 'lucide-react'

export default function ResetPasswordPage() {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState({ type: 'info', message: '' })

  useEffect(() => {
    // Supabase sets access tokens in the URL fragment (#access_token=...) when clicking the email reset link.
    // If there is no hash and it's not local mock, warn the user.
    if (isSupabaseConfigured && !window.location.hash) {
      setNotice({ 
        type: 'warning', 
        message: 'No reset session detected. If you did not arrive here via the password reset email link, this page may not function.' 
      })
    }
  }, [])

  const handleUpdatePassword = async (event) => {
    event.preventDefault()
    setNotice({ type: 'info', message: '' })

    if (password.length < 6) {
      setNotice({ type: 'error', message: 'Password must be at least 6 characters long.' })
      return
    }

    if (password !== confirmPassword) {
      setNotice({ type: 'error', message: 'Passwords do not match.' })
      return
    }

    setLoading(true)

    if (!isSupabaseConfigured) {
      setNotice({ type: 'success', message: 'Simulated password update in preview mode! Redirecting to login...' })
      setTimeout(() => navigate('/login'), 2000)
      return
    }

    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error

      setNotice({ type: 'success', message: 'Password updated successfully! Redirecting you to login.' })
      setTimeout(() => navigate('/login'), 2000)
    } catch (err) {
      console.error('Password reset update error:', err)
      setNotice({ type: 'error', message: err.message || 'Failed to update password.' })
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
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-red-650">Create New Password</p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-900">Reset Password</h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 max-w-sm">
            Enter a strong, secure password for your B Connect account.
          </p>
        </div>

        <form onSubmit={handleUpdatePassword} className="space-y-4">
          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-slate-700">New Password</span>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                <KeyRound size={16} className="text-slate-400" />
              </div>
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter at least 6 characters"
                className="block w-full rounded-2xl border border-slate-200 bg-white py-3.5 pl-11 pr-11 text-xs sm:text-sm text-slate-900 outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100"
              />
              <button 
                type="button" 
                onClick={() => setShowPassword(!showPassword)} 
                className="absolute inset-y-0 right-0 flex items-center pr-4 text-slate-400 hover:text-slate-650"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-slate-700">Confirm New Password</span>
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                <KeyRound size={16} className="text-slate-400" />
              </div>
              <input
                type={showPassword ? "text" : "password"}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="block w-full rounded-2xl border border-slate-200 bg-white py-3.5 pl-11 pr-11 text-xs sm:text-sm text-slate-900 outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-red-600 py-3.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-red-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Updating Password...' : '🚀 Save and Reset Password'}
          </button>
        </form>
      </div>
    </div>
  )
}
