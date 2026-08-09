import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleReset = async (event) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    setMessage('')

    const { error } = await supabase.auth.resetPasswordForEmail(email)
    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    setMessage('An email has been sent with password reset instructions.')
    setLoading(false)
  }

  return (
    <div className="max-w-xl rounded-[2rem] border border-slate-200 bg-slate-50 p-8 shadow-sm">
      <div className="space-y-4">
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-red-600">Forgot password</p>
        <h2 className="text-3xl font-semibold text-slate-900">Reset your account access</h2>
        <p className="text-sm leading-6 text-slate-600">Enter the email address associated with your B Connect account and we&apos;ll send a link to reset your password.</p>
      </div>
      <form onSubmit={handleReset} className="mt-8 space-y-5">
        <label className="block text-sm font-medium text-slate-700">
          Email address
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required className="mt-2 w-full rounded-3xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none focus:border-red-500" />
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {message && <p className="text-sm text-emerald-700">{message}</p>}
        <button type="submit" disabled={loading} className="w-full rounded-3xl bg-red-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60">{loading ? 'Sending...' : 'Send reset link'}</button>
      </form>
    </div>
  )
}
