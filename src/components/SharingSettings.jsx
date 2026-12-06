import { useCallback, useContext, useEffect, useState } from 'react'
import { Ban, Home, UserRound } from 'lucide-react'
import { AuthContext } from '../lib/auth.js'
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient.js'
import { listBlocked, setBlocked } from '../lib/p2pApi.js'
import { PROFILE_COLUMNS, friendlyError } from '../lib/utils.js'
import { useT } from '../lib/i18n.js'

// What the other person sees once a donor accepts, and who is blocked.
export default function SharingSettings() {
  const { profile, setProfile } = useContext(AuthContext)
  const userId = profile?.id
  const t = useT()
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState(null)
  const [blocked, setBlockedList] = useState([])
  const [listState, setListState] = useState(isSupabaseConfigured ? 'loading' : 'preview')
  const [unblocking, setUnblocking] = useState('')
  const sharing = Boolean(profile?.share_address)

  const load = useCallback(async (isCurrent = () => true) => {
    try {
      const rows = await listBlocked()
      // Ignore a late answer for someone who has since signed out.
      if (!isCurrent()) return
      setBlockedList(rows)
      setListState('ready')
    } catch {
      if (isCurrent()) setListState('error')
    }
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !userId) return undefined
    let current = true
    load(() => current)
    return () => { current = false }
  }, [load, userId])

  const toggleAddress = async () => {
    if (!profile || saving) return
    const next = !sharing
    setNotice(null)
    setSaving(true)
    try {
      const { data, error } = await supabase.from('profiles').update({ share_address: next }).eq('id', profile.id).select(PROFILE_COLUMNS).single()
      if (error) throw error
      // Phone and address are not in the returned row (stored encrypted); keep them.
      setProfile({ ...profile, ...data })
      setNotice({ type: 'status', text: next ? 'Your address will be shared after a donor accepts.' : 'Your address will not be shared.' })
    } catch (error) {
      setNotice({ type: 'alert', text: friendlyError(error, 'The setting was not changed. Try again.') })
    } finally {
      setSaving(false)
    }
  }

  const unblock = async (id) => {
    setNotice(null)
    setUnblocking(id)
    try {
      await setBlocked(id, false)
      setBlockedList((rows) => rows.filter((row) => row.blocked_id !== id))
      setNotice({ type: 'status', text: 'Unblocked. They can send you requests and messages again.' })
    } catch (error) {
      setNotice({ type: 'alert', text: friendlyError(error, 'Could not unblock. Try again.') })
    } finally {
      setUnblocking('')
    }
  }

  return (
    <section id="sharing" aria-labelledby="sharing-heading" className="scroll-mt-32 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
      <div className="flex gap-3 p-5">
        <UserRound size={20} className="mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
        <div>
          <h2 id="sharing-heading" className="text-sm font-semibold text-slate-900">{t('Contact sharing')}</h2>
          <p className="mt-0.5 text-sm text-slate-600">
            {t('When you accept a request, or a donor accepts yours, the other person sees your name, phone number and email so you can arrange the donation.')}
          </p>
        </div>
      </div>

      {notice ? (
        <p role={notice.type} className={`mx-5 mb-4 rounded-lg px-3 py-2 text-sm ${notice.type === 'alert' ? 'bg-red-50 font-medium text-red-800' : 'bg-emerald-50 text-emerald-900'}`}>
          {t(notice.text)}
        </p>
      ) : null}

      {!isSupabaseConfigured ? (
        <p role="status" className="mx-5 mb-5 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
          {t('Preview mode: contact sharing and blocking work in the live app only.')}
        </p>
      ) : (
        <>
          <div className="flex items-center justify-between gap-4 border-t border-slate-100 p-5">
            <div className="flex gap-3">
              <Home size={20} className="mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
              <div>
                <h3 id="share-address-label" className="text-sm font-semibold text-slate-900">{t('Also share my address')}</h3>
                <p id="share-address-help" className="mt-0.5 text-sm text-slate-600">{t('Only the address on your profile, and only with the person in an accepted request.')}</p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={sharing}
              aria-labelledby="share-address-label"
              aria-describedby="share-address-help"
              onClick={toggleAddress}
              disabled={saving || !profile}
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-60"
            >
              <span aria-hidden="true" className={`relative inline-flex h-7 w-12 items-center rounded-full transition ${sharing ? 'bg-red-600' : 'bg-slate-300'}`}>
                <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${sharing ? 'translate-x-6' : 'translate-x-1'}`} />
              </span>
            </button>
          </div>

          <div className="border-t border-slate-100 p-5">
            <div className="flex gap-3">
              <Ban size={20} className="mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-slate-900">{t('Blocked people')}</h3>
                <p className="mt-0.5 text-sm text-slate-600">{t('People you block cannot send you requests or messages.')}</p>
                {listState === 'loading' ? <p className="mt-3 text-sm text-slate-600">{t('Loading…')}</p> : null}
                {listState === 'error' ? (
                  <div role="alert" className="mt-3 flex flex-wrap items-center gap-2 text-sm text-red-800">
                    <span>{t('Your blocked list could not be loaded.')}</span>
                    <button type="button" onClick={() => { setListState('loading'); load() }} className="min-h-11 rounded-lg px-3 font-semibold text-red-700 underline-offset-4 hover:underline">{t('Retry')}</button>
                  </div>
                ) : null}
                {listState === 'ready' && blocked.length === 0 ? <p className="mt-3 text-sm text-slate-700">{t('You have not blocked anyone.')}</p> : null}
                {listState === 'ready' && blocked.length ? (
                  <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {blocked.map((row) => {
                      const name = t('Member {id}', { id: String(row.blocked_id).slice(0, 8) })
                      return (
                        <li key={row.blocked_id} className="flex items-center justify-between gap-3 px-4 py-2">
                          <span className="truncate text-sm font-medium text-slate-900">{name}</span>
                          <button
                            type="button"
                            onClick={() => unblock(row.blocked_id)}
                            disabled={Boolean(unblocking)}
                            aria-label={t('Unblock {name}', { name })}
                            className="min-h-11 shrink-0 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                          >
                            {unblocking === row.blocked_id ? t('Unblocking…') : t('Unblock')}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                ) : null}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
