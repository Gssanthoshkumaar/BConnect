import { useContext, useEffect, useState } from 'react'
import { AuthContext } from '../lib/auth.js'
import { CODE_PATTERN, cleanCode, codeErrorMessage, listAuthenticators, verifyCode } from '../lib/mfa.js'
import AuthCard from './AuthCard'
import { Field } from './AuthFields'
import { useT } from '../lib/i18n.js'

// Shown instead of every page while a password-only session belongs to an
// account with an authenticator app. Nothing of the account loads until the
// code is right.
export default function TwoStepPrompt() {
  const { signOut } = useContext(AuthContext)
  const t = useT()
  const [factorId, setFactorId] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    let active = true
    listAuthenticators()
      .then(({ verified }) => { if (active) setFactorId(verified[0]?.id || '') })
      .catch(() => { if (active) setError('Your sign-in check could not be loaded. Check your connection and reload the page.') })
    return () => { active = false }
  }, [])

  const submit = async (event) => {
    event.preventDefault()
    if (checking) return
    const value = cleanCode(code)
    if (!CODE_PATTERN.test(value)) {
      setError('Enter the 6-digit code from your authenticator app.')
      document.getElementById('two-step-code')?.focus()
      return
    }
    setError('')
    setChecking(true)
    try {
      // On success Supabase upgrades the session; the app then loads as usual.
      await verifyCode(factorId, value)
    } catch (err) {
      setError(codeErrorMessage(err))
      setCode('')
      document.getElementById('two-step-code')?.focus()
      setChecking(false)
    }
  }

  return (
    <AuthCard>
      <p className="mt-2 text-base text-slate-900 md:text-lg">{t('Two-step verification')}</p>
      <h1 className="mt-1 font-serif text-[2.05rem] font-normal leading-[1.06] tracking-[-0.01em] text-slate-950 sm:text-[2.6rem] md:text-[clamp(1.9rem,3.5vw,2.9rem)] short:md:text-[clamp(1.9rem,3.2vw,2.4rem)]">
        {t('Enter Your Code')}
      </h1>
      <p className="mt-3 text-sm text-slate-700">{t('Open your authenticator app and enter the 6-digit code for B Connect.')}</p>

      <form onSubmit={submit} className="mt-5 space-y-3 md:mt-6" noValidate>
        <Field
          id="two-step-code"
          label={t('6-digit code')}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={9}
          value={code}
          onChange={(e) => { setCode(e.target.value); if (error) setError('') }}
          invalid={Boolean(error)}
          describedBy={error ? 'two-step-error' : undefined}
        />
        {error ? <p id="two-step-error" role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-800">{t(error)}</p> : null}
        <button
          type="submit"
          disabled={checking || !factorId}
          className="h-12 w-full rounded-xl bg-red-600 text-[15px] font-semibold text-white transition hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-60 short:h-11"
        >
          {checking ? t('Checking…') : t('Verify and continue')}
        </button>
      </form>

      <p className="mt-4 text-center text-sm text-slate-700">
        {t('Not you, or lost your phone?')}{' '}
        <button type="button" onClick={() => signOut().catch(() => setError('Logging out failed. Check your connection and try again.'))} className="inline-flex min-h-[44px] items-center font-semibold text-red-700 underline-offset-4 hover:underline">{t('Log out')}</button>
      </p>
      <p className="mt-auto pt-4 text-center text-xs leading-5 text-slate-600">
        {t('Lost access to your authenticator app? Contact B Connect support to reset your two-step verification.')}
      </p>
    </AuthCard>
  )
}
