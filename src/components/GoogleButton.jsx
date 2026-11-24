import { useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient'
import { isGoogleSignInEnabled } from '../lib/authProviders'
import { useT } from '../lib/i18n.js'

function GoogleMark() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  )
}

// "Continue with Google". It asks Supabase whether the Google provider is on
// before redirecting; while it is off, it explains that below the button
// instead of sending people to a failing Google page.
export default function GoogleButton({ redirectTo = '/dashboard', label, onStart }) {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const start = async () => {
    if (busy) return
    onStart?.()
    setNote('')
    if (!isSupabaseConfigured) {
      setNote('Google sign-in is not available in preview mode.')
      return
    }
    setBusy(true)
    try {
      if (!(await isGoogleSignInEnabled())) {
        setNote('Google sign-in is not switched on for B Connect yet. Please use your email for now.')
        setBusy(false)
        return
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}${redirectTo}` },
      })
      if (error) throw error
      // The SDK now redirects the browser to Google.
    } catch (error) {
      console.error('Google sign-in failed:', error)
      setNote('Google sign-in is not available right now. Please use your email.')
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={start}
        disabled={busy}
        className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white text-[15px] font-medium text-slate-900 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:opacity-60 short:h-11"
      >
        <GoogleMark />
        {busy ? t('Opening Google…') : label ?? t('Continue with Google')}
      </button>
      {note ? <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{t(note)}</p> : null}
    </>
  )
}
