import { useEffect, useState } from 'react'
import { KeyRound } from 'lucide-react'
import { isSupabaseConfigured } from '../lib/supabaseClient.js'
import { CODE_PATTERN, cleanCode, codeErrorMessage, listAuthenticators, removeAuthenticator, startEnrolment, verifyCode } from '../lib/mfa.js'
import { useT } from '../lib/i18n.js'

// Set up or remove an authenticator app (two-step verification).
// Required for partner coordinators; recommended for everyone.
export default function TwoStepSettings() {
  const [status, setStatus] = useState(isSupabaseConfigured ? 'loading' : 'preview')
  const [factor, setFactor] = useState(null)
  const [setup, setSetup] = useState(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  const t = useT()

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined
    let active = true
    listAuthenticators()
      .then(({ verified }) => {
        if (!active) return
        setFactor(verified[0] || null)
        setStatus(verified[0] ? 'on' : 'off')
      })
      .catch(() => { if (active) setStatus('error') })
    return () => { active = false }
  }, [])

  const begin = async () => {
    setNotice(null)
    setBusy(true)
    try {
      setSetup(await startEnrolment())
      setCode('')
    } catch {
      setNotice({ type: 'alert', text: 'Two-step verification could not be started. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  const confirm = async (event) => {
    event.preventDefault()
    const value = cleanCode(code)
    if (!CODE_PATTERN.test(value)) {
      setNotice({ type: 'alert', text: 'Enter the 6-digit code your app shows for B Connect.' })
      document.getElementById('two-step-setup-code')?.focus()
      return
    }
    setBusy(true)
    setNotice(null)
    try {
      await verifyCode(setup.factorId, value)
      setFactor({ id: setup.factorId })
      setSetup(null)
      setStatus('on')
      setNotice({ type: 'status', text: 'Two-step verification is on. You will be asked for a code each time you log in.' })
    } catch (error) {
      setNotice({ type: 'alert', text: codeErrorMessage(error) })
    } finally {
      setBusy(false)
    }
  }

  const turnOff = async () => {
    setBusy(true)
    setNotice(null)
    try {
      await removeAuthenticator(factor.id)
      setFactor(null)
      setStatus('off')
      setNotice({ type: 'status', text: 'Two-step verification is off.' })
    } catch {
      setNotice({ type: 'alert', text: 'Two-step verification could not be turned off. Log out and in again, then retry.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="two-step" aria-labelledby="two-step-heading" className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3">
          <KeyRound size={20} className="mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
          <div>
            <h2 id="two-step-heading" className="text-sm font-semibold text-slate-900">{t('Two-step verification')}</h2>
            <p className="mt-0.5 text-sm text-slate-600">
              {t('Ask for a code from an authenticator app (Google Authenticator, Microsoft Authenticator…) at every log-in. Required for partner coordinators.')}
            </p>
          </div>
        </div>
        <div className="shrink-0 pl-8 sm:pl-0">
          {status === 'loading' ? <span className="text-sm text-slate-600">{t('Checking…')}</span> : null}
          {status === 'preview' ? <span className="text-sm text-slate-600">{t('Not available in preview')}</span> : null}
          {status === 'error' ? <span className="text-sm text-slate-600">{t('Could not be checked')}</span> : null}
          {status === 'off' && !setup ? (
            <button type="button" onClick={begin} disabled={busy} className="min-h-11 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">
              {busy ? t('Starting…') : t('Set up')}
            </button>
          ) : null}
          {status === 'on' ? (
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-800">{t('On')}</span>
              <button type="button" onClick={turnOff} disabled={busy} className="min-h-11 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60">{t('Turn off')}</button>
            </div>
          ) : null}
        </div>
      </div>

      {notice ? (
        <p role={notice.type} className={`mt-4 rounded-lg px-3 py-2 text-sm ${notice.type === 'alert' ? 'bg-red-50 font-medium text-red-800' : 'bg-emerald-50 text-emerald-900'}`}>{t(notice.text)}</p>
      ) : null}

      {setup ? (
        <form onSubmit={confirm} className="mt-4 grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-[auto,1fr]" noValidate>
          {setup.qrCode ? <img src={setup.qrCode} alt={t('QR code to add B Connect to your authenticator app')} width="168" height="168" className="h-[168px] w-[168px] rounded-lg bg-white p-2" /> : null}
          <div className="space-y-3 text-sm text-slate-700">
            <p><span className="font-semibold text-slate-900">1.</span> {t('Scan the QR code with your authenticator app.')}</p>
            <p>
              {t("Can't scan? Enter this key instead:")}{' '}
              <code className="break-all rounded bg-white px-1.5 py-0.5 font-mono text-xs text-slate-900">{setup.secret}</code>
            </p>
            <div>
              <label htmlFor="two-step-setup-code" className="block font-semibold text-slate-900">{t('2. Enter the 6-digit code it shows')}</label>
              <input
                id="two-step-setup-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={9}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="mt-1 h-11 w-40 rounded-lg border border-slate-300 bg-white px-3 font-mono text-base tracking-widest focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-600/30"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={busy} className="min-h-11 rounded-lg bg-red-600 px-4 font-semibold text-white hover:bg-red-700 disabled:opacity-60">{busy ? t('Checking…') : t('Turn on')}</button>
              <button type="button" onClick={() => { setSetup(null); setNotice(null) }} className="min-h-11 rounded-lg px-4 font-semibold text-slate-700 hover:bg-white">{t('Cancel')}</button>
            </div>
          </div>
        </form>
      ) : null}
    </section>
  )
}
