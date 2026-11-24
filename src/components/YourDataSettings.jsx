import { useContext, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, Trash2 } from 'lucide-react'
import { AuthContext } from '../lib/auth.js'
import { isSupabaseConfigured } from '../lib/supabaseClient.js'
import { DELETE_CONFIRMATION, deleteMyAccount, exportFileName, exportMyData, saveJson } from '../lib/accountApi.js'
import { friendlyError } from '../lib/utils.js'
import { clearFlash, setFlash } from '../lib/flash.js'
import { useT } from '../lib/i18n.js'

// Download a copy of your data, or erase your account (DPDP Act 2023).
export default function YourDataSettings() {
  const { signOut } = useContext(AuthContext)
  const navigate = useNavigate()
  const [exporting, setExporting] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [typed, setTyped] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [notice, setNotice] = useState(null)
  const t = useT()

  const download = async () => {
    setNotice(null)
    if (!isSupabaseConfigured) {
      setNotice({ type: 'status', text: 'Preview mode: there is no saved data to download.' })
      return
    }
    setExporting(true)
    try {
      saveJson(await exportMyData(), exportFileName())
      setNotice({ type: 'status', text: 'Your data was downloaded as a JSON file.' })
    } catch (error) {
      setNotice({ type: 'alert', text: friendlyError(error, 'Your data could not be downloaded. Try again.') })
    } finally {
      setExporting(false)
    }
  }

  const erase = async (event) => {
    event.preventDefault()
    if (typed.trim() !== DELETE_CONFIRMATION || deleting) return
    setNotice(null)
    if (!isSupabaseConfigured) {
      setNotice({ type: 'status', text: 'Preview mode: no account was deleted.' })
      return
    }
    setDeleting(true)
    try {
      await deleteMyAccount()
      // Signing out sends the user to the log-in page on its own, before a
      // navigation state could arrive, so the notice travels as a flash.
      setFlash('Your account and its data were deleted.')
      await signOut()
      navigate('/login', { replace: true, state: { notice: 'Your account and its data were deleted.' } })
    } catch (error) {
      clearFlash()
      setNotice({ type: 'alert', text: friendlyError(error, 'Your account could not be deleted. Try again.') })
      setDeleting(false)
    }
  }

  return (
    <section id="your-data" aria-labelledby="data-heading" className="scroll-mt-32 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
      <div className="p-5">
        <h2 id="data-heading" className="text-base font-bold text-slate-900">{t('Your data')}</h2>
        <p className="mt-1 text-sm text-slate-600">
          {t("Under India's Digital Personal Data Protection Act you can get a copy of your data or have it erased.")}
        </p>
      </div>

      {notice ? (
        <p role={notice.type} className={`mx-5 mb-4 rounded-lg px-3 py-2 text-sm ${notice.type === 'alert' ? 'bg-red-50 font-medium text-red-800' : 'bg-emerald-50 text-emerald-900'}`}>
          {t(notice.text)}
        </p>
      ) : null}

      <div className="flex flex-col gap-3 border-t border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3">
          <Download size={20} className="mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{t('Download my data')}</h3>
            <p className="mt-0.5 text-sm text-slate-600">{t('Your profile, requests, consents, alerts and donation records, as a JSON file.')}</p>
          </div>
        </div>
        <button type="button" onClick={download} disabled={exporting} className="min-h-11 shrink-0 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60">
          {exporting ? t('Preparing…') : t('Download')}
        </button>
      </div>

      <div className="border-t border-slate-100 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-3">
            <Trash2 size={20} className="mt-0.5 shrink-0 text-red-700" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{t('Delete my account')}</h3>
              <p className="mt-0.5 text-sm text-slate-600">{t('Permanently erases your account, profile, donor listing, requests and alerts. This cannot be undone.')}</p>
            </div>
          </div>
          {!confirming ? (
            <button type="button" onClick={() => setConfirming(true)} className="min-h-11 shrink-0 rounded-lg border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50">
              {t('Delete account')}
            </button>
          ) : null}
        </div>

        {confirming ? (
          <form onSubmit={erase} className="mt-4 space-y-3 rounded-xl bg-red-50 p-4" noValidate>
            <p className="text-sm text-red-900">
              {t('A request still in progress, or a current donor match, must be closed by the partner coordinator first.')}
            </p>
            <div>
              <label htmlFor="delete-confirm" className="block text-sm font-medium text-slate-900">{t('Type {word} to confirm', { word: DELETE_CONFIRMATION })}</label>
              <input
                id="delete-confirm"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="mt-1 h-11 w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-600/30"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={typed.trim() !== DELETE_CONFIRMATION || deleting} className="min-h-11 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50">
                {deleting ? t('Deleting…') : t('Delete my account permanently')}
              </button>
              <button type="button" onClick={() => { setConfirming(false); setTyped('') }} className="min-h-11 rounded-lg px-4 text-sm font-semibold text-slate-700 hover:bg-white">
                {t('Cancel')}
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </section>
  )
}
