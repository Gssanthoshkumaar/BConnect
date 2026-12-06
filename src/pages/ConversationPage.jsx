import { useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Clock, Mail, MapPin, MoreVertical, Phone, Send, ShieldAlert } from 'lucide-react'
import { AuthContext } from '../lib/auth.js'
import { useT } from '../lib/i18n.js'
import { formatDateTime, friendlyError } from '../lib/utils.js'
import {
  MESSAGE_LIMIT, cancelRequest, counterpart, getContacts, listBlocked, listMessages,
  markPersonRead, reportUser, respondToRequest, sendMessage, setBlocked,
} from '../lib/p2pApi.js'
import PersonAvatar from '../components/PersonAvatar.jsx'

// Labels are English keys translated at render (listed in chat.js INDIRECT).
const STATUS = {
  PENDING: { label: 'Waiting', className: 'border-amber-200 bg-amber-50 text-amber-900' },
  ACCEPTED: { label: 'Accepted', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  DECLINED: { label: 'Declined', className: 'border-slate-200 bg-slate-100 text-slate-700' },
  CANCELLED: { label: 'Closed', className: 'border-slate-200 bg-slate-100 text-slate-700' },
}
const FALLBACK_NAMES = ['Donor', 'B Connect member']
const REASON_LIMIT = 500
const focusRing = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600'
const newestFirst = (a, b) => (a.created_at < b.created_at ? 1 : -1)

/** A small modal with a focus trap; Escape closes it and focus goes back to `returnFocus`. */
function Dialog({ title, onClose, returnFocus, children }) {
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  const titleId = useId()
  useEffect(() => { closeRef.current = onClose })
  useEffect(() => {
    const back = returnFocus?.current
    ref.current?.querySelector('textarea, button')?.focus()
    const onKey = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); closeRef.current(); return }
      if (event.key !== 'Tab' || !ref.current) return
      const focusable = ref.current.querySelectorAll('button:not([disabled]), textarea:not([disabled])')
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      back?.focus?.()
    }
  }, [returnFocus])
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 px-4 py-6 sm:items-center" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <h2 id={titleId} className="text-lg font-bold text-slate-900">{title}</h2>
        {children}
      </div>
    </div>
  )
}

/** The "⋮" menu: Block / Unblock and Report. */
function OptionsMenu({ buttonRef, blocked, onBlock, onUnblock, onReport }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const menuRef = useRef(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return undefined
    menuRef.current?.querySelector('[role="menuitem"]')?.focus()
    const onPointer = (event) => {
      if (!menuRef.current?.contains(event.target) && !buttonRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    return () => document.removeEventListener('mousedown', onPointer)
  }, [open, buttonRef])

  const onMenuKey = (event) => {
    const items = [...menuRef.current.querySelectorAll('[role="menuitem"]')]
    const index = items.indexOf(document.activeElement)
    if (event.key === 'Escape') { event.preventDefault(); setOpen(false); buttonRef.current?.focus() }
    else if (event.key === 'ArrowDown') { event.preventDefault(); items[(index + 1) % items.length].focus() }
    else if (event.key === 'ArrowUp') { event.preventDefault(); items[(index - 1 + items.length) % items.length].focus() }
    else if (event.key === 'Tab') setOpen(false)
  }
  const choose = (action) => () => { setOpen(false); action() }
  const item = `flex min-h-[44px] w-full items-center px-4 text-left text-sm font-semibold text-slate-800 hover:bg-slate-50 focus:bg-slate-100 focus:outline-none`

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t('More options')}
        onClick={() => setOpen((value) => !value)}
        className={`flex h-11 w-11 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 ${focusRing}`}
      >
        <MoreVertical size={20} aria-hidden="true" />
      </button>
      {open ? (
        <div ref={menuRef} id={menuId} role="menu" aria-label={t('More options')} onKeyDown={onMenuKey} className="absolute right-0 top-12 z-30 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
          {blocked
            ? <button type="button" role="menuitem" tabIndex={-1} onClick={choose(onUnblock)} className={item}>{t('Unblock')}</button>
            : <button type="button" role="menuitem" tabIndex={-1} onClick={choose(onBlock)} className={item}>{t('Block')}</button>}
          <button type="button" role="menuitem" tabIndex={-1} onClick={choose(onReport)} className={`${item} text-red-800`}>{t('Report')}</button>
        </div>
      ) : null}
    </div>
  )
}

/** Phone, email, city and address, shown only once the donor has accepted. */
function ContactCard({ requestId }) {
  const t = useT()
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ loading: true, error: '', contact: null })

  useEffect(() => {
    let active = true
    setState({ loading: true, error: '', contact: null })
    getContacts(requestId)
      .then((contact) => { if (active) setState({ loading: false, error: '', contact }) })
      .catch((error) => { if (active) setState({ loading: false, error: friendlyError(error, 'Contact details could not be loaded.'), contact: null }) })
    return () => { active = false }
  }, [requestId, attempt])

  if (state.loading) return <p role="status" className="mt-4 text-sm text-slate-600">{t('Loading contact details…')}</p>
  // The call worked but returned nothing: the sharing window has ended (7 days
  // after the needed-by date) or one person blocked the other. That is normal,
  // not a failure, so there is nothing to retry.
  if (!state.error && !state.contact) {
    return <p role="status" className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">{t('Contact details are no longer shared for this request.')}</p>
  }
  if (state.error) {
    return (
      <div role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
        <p className="font-semibold">{t(state.error)}</p>
        <button type="button" onClick={() => setAttempt((n) => n + 1)} className={`mt-2 min-h-[44px] rounded-lg bg-white px-4 text-sm font-bold text-red-800 ring-1 ring-red-200 ${focusRing}`}>{t('Retry')}</button>
      </div>
    )
  }
  const { contact } = state
  const dial = String(contact.phone_number || '').replace(/[^\d+]/g, '')
  return (
    <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
      <h3 className="text-sm font-bold text-slate-900">{t('Contact details')}</h3>
      <p className="mt-1 text-base font-semibold text-slate-900">{contact.full_name}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {dial ? (
          <a href={`tel:${dial}`} className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-base font-bold text-white hover:bg-red-700 ${focusRing}`}>
            <Phone size={18} aria-hidden="true" /> {t('Call')} <span className="font-semibold">{contact.phone_number}</span>
          </a>
        ) : null}
        {contact.email ? (
          <a href={`mailto:${contact.email}`} className={`inline-flex min-h-[48px] min-w-0 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 ${focusRing}`}>
            <Mail size={18} aria-hidden="true" /> <span className="truncate">{contact.email}</span>
          </a>
        ) : null}
      </div>
      <dl className="mt-3 grid gap-1 text-sm text-slate-700">
        <div className="flex gap-2"><dt className="font-semibold text-slate-900">{t('City')}:</dt><dd>{contact.city || '—'}</dd></div>
        <div className="flex gap-2">
          <dt className="flex items-start gap-1 font-semibold text-slate-900"><MapPin size={14} aria-hidden="true" className="mt-0.5" />{t('Address')}:</dt>
          <dd className="whitespace-pre-line">{contact.address || t('Address not shared')}</dd>
        </div>
      </dl>
    </div>
  )
}

/** One request between the two people, with the actions that fit its state. */
function RequestCard({ request, userId, name, onChanged }) {
  const t = useT()
  const iAmDonor = request.donor_id === userId
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState(null)
  const status = STATUS[request.status] || STATUS.CANCELLED

  const act = async (kind, run, success) => {
    setBusy(kind)
    setNotice(null)
    try {
      await run()
      setNotice({ type: 'status', text: success })
      try { await onChanged() } catch { /* the list refreshes on the next load */ }
    } catch (error) {
      setNotice({ type: 'error', text: friendlyError(error, 'Please try again.') })
    } finally {
      setBusy('')
    }
  }

  const heading = iAmDonor
    ? t('{name} needs {group} blood', { name, group: request.blood_group })
    : t('Your request for {group} blood', { group: request.blood_group })

  return (
    <article aria-label={heading} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-base font-bold text-slate-900 sm:text-lg">{heading}</h2>
        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${status.className}`}>
          <span className="sr-only">{t('Status:')} </span>{t(status.label)}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        <div><dt className="text-xs text-slate-600">{t('Blood group')}</dt><dd className="font-semibold text-slate-900">{request.blood_group}</dd></div>
        <div><dt className="text-xs text-slate-600">{t('Units')}</dt><dd className="font-semibold text-slate-900">{request.units}</dd></div>
        <div><dt className="text-xs text-slate-600">{t('Needed by')}</dt><dd className="font-semibold text-slate-900">{request.needed_by ? formatDateTime(request.needed_by) : '—'}</dd></div>
        <div className="col-span-2 sm:col-span-2"><dt className="text-xs text-slate-600">{t('Hospital or blood bank')}</dt><dd className="font-semibold text-slate-900">{request.hospital_name || '—'}</dd></div>
        <div><dt className="text-xs text-slate-600">{t('City')}</dt><dd className="font-semibold text-slate-900">{request.city || '—'}</dd></div>
      </dl>
      {request.safe_message ? (
        <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">
          <p className="text-xs text-slate-600">{iAmDonor ? t('Their message') : t('Your message')}</p>
          <p className="mt-0.5 whitespace-pre-line break-words text-slate-900">{request.safe_message}</p>
        </div>
      ) : null}
      <p className="mt-2 text-xs text-slate-600">{t('Sent {time}', { time: formatDateTime(request.created_at) })}</p>

      {request.status === 'PENDING' && iAmDonor ? (
        <div className="mt-4">
          <p className="text-sm text-slate-700">{t('Can you help? If you accept, you both see each other’s phone number and email.')}</p>
          <div className="mt-3 flex gap-3">
            <button type="button" disabled={Boolean(busy)} onClick={() => act('accept', () => respondToRequest(request.id, true), 'You accepted. You can now call or message them.')} className={`min-h-[52px] flex-1 rounded-xl bg-red-600 px-4 text-base font-bold text-white hover:bg-red-700 disabled:opacity-60 ${focusRing}`}>
              {busy === 'accept' ? t('Accepting…') : t('Accept')}
            </button>
            <button type="button" disabled={Boolean(busy)} onClick={() => act('decline', () => respondToRequest(request.id, false), 'You declined this request.')} className={`min-h-[52px] flex-1 rounded-xl border border-slate-300 bg-white px-4 text-base font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60 ${focusRing}`}>
              {busy === 'decline' ? t('Declining…') : t('Decline')}
            </button>
          </div>
        </div>
      ) : null}

      {request.status === 'PENDING' && !iAmDonor ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-amber-900"><Clock size={16} aria-hidden="true" />{t('Waiting for their answer')}</p>
          <button type="button" disabled={Boolean(busy)} onClick={() => act('cancel', () => cancelRequest(request.id), 'Request cancelled.')} className={`min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 ${focusRing}`}>
            {t('Cancel request')}
          </button>
        </div>
      ) : null}

      {request.status === 'DECLINED' ? (
        iAmDonor
          ? <p className="mt-4 text-sm text-slate-700">{t('You declined this request.')}</p>
          : (
            <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-800">
              <p>{t('They can’t help right now. Try another donor.')}</p>
              <Link to="/find-blood" className={`mt-2 inline-flex min-h-[44px] items-center font-bold text-red-700 underline ${focusRing}`}>{t('Find another donor')}</Link>
            </div>
          )
      ) : null}

      {request.status === 'CANCELLED' ? <p className="mt-4 text-sm text-slate-700">{t('This request is closed.')}</p> : null}

      {request.status === 'ACCEPTED' ? (
        <>
          <ContactCard requestId={request.id} />
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
            <ShieldAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            {t('Meet only at a licensed blood bank or hospital. Never pay or accept money for blood.')}
          </p>
          <button type="button" disabled={Boolean(busy)} onClick={() => act('close', () => cancelRequest(request.id), 'Request closed.')} className={`mt-3 min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 ${focusRing}`}>
            {t('Close request')}
          </button>
        </>
      ) : null}

      {notice ? (
        <p role={notice.type === 'error' ? 'alert' : 'status'} className={`mt-3 rounded-xl px-3 py-2 text-sm font-semibold ${notice.type === 'error' ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-800'}`}>{t(notice.text)}</p>
      ) : null}
    </article>
  )
}

/** Messages for the accepted requests, newest at the bottom, and the composer. */
function Chat({ requestIds, sendTo, userId, name, signal }) {
  const t = useT()
  const key = requestIds.join(',')
  const [messages, setMessages] = useState([])
  const [state, setState] = useState({ loading: true, error: '' })
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const logRef = useRef(null)
  const inputRef = useRef(null)
  const inputId = useId()
  const hintId = useId()
  const counterId = useId()

  useEffect(() => {
    let active = true
    setState((current) => ({ ...current, loading: true }))
    listMessages(key.split(','))
      .then((rows) => { if (active) { setMessages(rows); setState({ loading: false, error: '' }) } })
      .catch((error) => { if (active) setState({ loading: false, error: friendlyError(error, 'Messages could not be loaded.') }) })
    return () => { active = false }
  }, [key, signal, userId])

  useEffect(() => {
    const log = logRef.current
    if (log) log.scrollTop = log.scrollHeight
  }, [messages.length])

  const remaining = MESSAGE_LIMIT - draft.length

  const submit = async (event) => {
    event?.preventDefault()
    const body = draft.trim()
    if (!body || sending) return
    setSending(true)
    setSendError('')
    try {
      const created = await sendMessage(sendTo, body)
      if (created?.id) setMessages((current) => (current.some((m) => m.id === created.id) ? current : [...current, created]))
      setDraft('')
    } catch (error) {
      setSendError(friendlyError(error, 'Message not sent. Please try again.'))
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  const onKeyDown = (event) => {
    // Enter sends; Shift+Enter adds a line. Never while an IME is composing (Tamil keyboards).
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event)
  }

  return (
    <section aria-labelledby={`${inputId}-heading`} className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50 shadow-sm">
      <h2 id={`${inputId}-heading`} className="border-b border-slate-200 px-4 py-3 text-sm font-bold text-slate-900">{t('Messages')}</h2>
      <div ref={logRef} role="log" aria-label={t('Conversation with {name}', { name })} aria-busy={state.loading} tabIndex={0} className={`max-h-[55vh] min-h-[12rem] overflow-y-auto px-3 py-3 sm:max-h-[28rem] sm:px-4 ${focusRing}`}>
        {state.error ? (
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{t(state.error)}</p>
        ) : state.loading && !messages.length ? (
          <p className="py-8 text-center text-sm text-slate-600">{t('Loading messages…')}</p>
        ) : !messages.length ? (
          <p className="py-8 text-center text-sm text-slate-600">{t('No messages yet. Say hello and agree where to meet.')}</p>
        ) : (
          <ul className="space-y-2">
            {messages.map((m) => {
              const mine = m.sender_id === userId
              return (
                <li key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] rounded-2xl border px-3.5 py-2 shadow-sm sm:max-w-[75%] ${mine ? 'rounded-br-md border-red-100 bg-red-50' : 'rounded-bl-md border-slate-200 bg-white'}`}>
                    <span className="sr-only">{mine ? t('You:') : t('{name}:', { name })} </span>
                    <p className="whitespace-pre-wrap break-words text-sm text-slate-900">{m.body}</p>
                    <time dateTime={m.created_at} className="mt-1 block text-right text-[11px] text-slate-600">{formatDateTime(m.created_at)}</time>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {/* Stays in view above the phone's bottom bar while the page scrolls. */}
      <form onSubmit={submit} className="sticky bottom-[calc(3.5rem+max(1rem,env(safe-area-inset-bottom)))] z-10 rounded-b-2xl border-t border-slate-200 bg-white p-2 md:bottom-0 sm:p-3">
        <label htmlFor={inputId} className="sr-only">{t('Message')}</label>
        <p id={hintId} className="sr-only">{t('Press Enter to send, Shift+Enter for a new line.')}</p>
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            id={inputId}
            rows={1}
            value={draft}
            maxLength={MESSAGE_LIMIT}
            readOnly={sending}
            aria-describedby={`${hintId}${remaining <= 100 ? ` ${counterId}` : ''}`}
            aria-invalid={sendError ? true : undefined}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t('Type a message')}
            className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 placeholder:text-slate-500 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-600/30 sm:text-sm"
          />
          <button type="submit" disabled={sending || !draft.trim()} aria-label={sending ? t('Sending…') : t('Send')} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-600 text-white hover:bg-red-700 disabled:bg-slate-200 disabled:text-slate-600 ${focusRing}`}>
            <Send size={18} aria-hidden="true" />
          </button>
        </div>
        {remaining <= 100 ? <p id={counterId} aria-live="polite" className={`mt-1 text-right text-xs ${remaining <= 20 ? 'font-semibold text-red-800' : 'text-slate-600'}`}>{t('{count} characters left', { count: remaining })}</p> : null}
        {sendError ? <p role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{t(sendError)}</p> : null}
      </form>
    </section>
  )
}

export default function ConversationPage() {
  const { personId = '' } = useParams()
  const { user, requests, notifications, dataStatus, markRead, refreshRequests } = useContext(AuthContext)
  const t = useT()
  const userId = user?.id
  const isGeneral = personId === 'general'
  const menuButtonRef = useRef(null)
  const markedRef = useRef(new Set())
  const [blocked, setBlockedState] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [dialogBusy, setDialogBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  const myRequests = useMemo(() => (
    isGeneral || !userId ? [] : (requests || []).filter((r) => counterpart(r, userId).id === personId).sort(newestFirst)
  ), [requests, userId, personId, isGeneral])
  const personNotes = useMemo(() => (
    notifications.filter((n) => (isGeneral ? !n.actor_id : n.actor_id === personId)).sort(newestFirst)
  ), [notifications, personId, isGeneral])

  const rawName = myRequests[0] ? counterpart(myRequests[0], userId).name : ''
  const name = isGeneral ? 'B Connect' : !rawName || FALLBACK_NAMES.includes(rawName) ? t(rawName || 'B Connect member') : rawName
  const theyAreDonor = myRequests[0]?.donor_id === personId
  const accepted = myRequests.filter((r) => r.status === 'ACCEPTED')
  const acceptedIds = accepted.map((r) => r.id)
  // Changes when a new chat alert for these requests arrives, so the chat reloads.
  const messageNotes = notifications.filter((n) => n.kind === 'MESSAGE' && acceptedIds.includes(n.donation_request_id))
  const messageSignal = `${messageNotes.length}:${messageNotes.reduce((latest, n) => (n.created_at > latest ? n.created_at : latest), '')}`

  // Opening the conversation reads every alert about this person.
  useEffect(() => {
    if (!userId || isGeneral || !personId) return
    // The context update below already marks the loaded alerts; this also
    // catches any not loaded yet. A failure only leaves a badge, so it is quiet.
    markPersonRead(userId, personId).catch(() => {})
  }, [userId, personId, isGeneral])

  useEffect(() => {
    const ids = personNotes.filter((n) => n.status === 'unread' && !markedRef.current.has(n.id)).map((n) => n.id)
    if (!ids.length) return
    ids.forEach((id) => markedRef.current.add(id))
    Promise.resolve(markRead(ids)).catch(() => {})
  }, [personNotes, markRead])

  useEffect(() => {
    if (!userId || isGeneral || !personId) return undefined
    let active = true
    listBlocked()
      .then((rows) => { if (active) setBlockedState(rows.some((row) => row.blocked_id === personId)) })
      .catch(() => {})
    return () => { active = false }
  }, [userId, personId, isGeneral])

  const closeDialog = () => { setDialog(null); setReason(''); setReasonError('') }

  const confirmBlock = async () => {
    setDialogBusy(true)
    try {
      await setBlocked(personId, true)
      setBlockedState(true)
      setNotice({ type: 'status', text: 'Blocked. They can no longer send you requests or messages.' })
      closeDialog()
      try { await refreshRequests() } catch { /* the list refreshes on the next load */ }
    } catch (error) {
      setReasonError(friendlyError(error, 'Please try again.'))
    } finally {
      setDialogBusy(false)
    }
  }

  const unblock = async () => {
    setNotice(null)
    try {
      await setBlocked(personId, false)
      setBlockedState(false)
      setNotice({ type: 'status', text: 'Unblocked.' })
    } catch (error) {
      setNotice({ type: 'error', text: friendlyError(error, 'Please try again.') })
    }
  }

  const submitReport = async (event) => {
    event.preventDefault()
    if (reason.trim().length < 3) {
      setReasonError('Describe the problem in a few words')
      event.currentTarget.querySelector('textarea')?.focus()
      return
    }
    setDialogBusy(true)
    setReasonError('')
    try {
      await reportUser(personId, myRequests[0]?.id, reason.trim())
      closeDialog()
      setNotice({ type: 'status', text: 'Thank you. The B Connect team will look into it.' })
    } catch (error) {
      setReasonError(friendlyError(error, 'Please try again.'))
    } finally {
      setDialogBusy(false)
    }
  }

  const requestsStatus = dataStatus.requests || { loading: false, error: '' }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-2 py-2 shadow-sm sm:gap-3 sm:px-3">
        <Link to="/notifications" aria-label={t('Back to notifications')} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 ${focusRing}`}>
          <ArrowLeft size={20} aria-hidden="true" />
        </Link>
        <PersonAvatar id={personId} name={name} isSystem={isGeneral} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold text-slate-900">{myRequests.length || isGeneral ? name : t('Conversation')}</h1>
          {isGeneral ? <p className="text-xs text-slate-600">{t('General updates')}</p>
            : myRequests.length ? <p className="text-xs text-slate-600">{theyAreDonor ? t('Donor') : t('Needs blood')}</p> : null}
        </div>
        {!isGeneral && myRequests.length ? (
          <OptionsMenu
            buttonRef={menuButtonRef}
            blocked={blocked}
            onBlock={() => { setNotice(null); setDialog('block') }}
            onUnblock={unblock}
            onReport={() => { setNotice(null); setDialog('report') }}
          />
        ) : null}
      </div>

      {notice ? (
        <p role={notice.type === 'error' ? 'alert' : 'status'} className={`rounded-xl px-4 py-3 text-sm font-semibold ${notice.type === 'error' ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-800'}`}>{t(notice.text)}</p>
      ) : null}

      {isGeneral ? (
        personNotes.length ? (
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-sm">
            {personNotes.map((note) => (
              <li key={note.id} className="px-4 py-3">
                <p className="text-sm font-semibold text-slate-900">{t(note.title)}</p>
                {note.body ? <p className="mt-1 text-sm text-slate-700">{note.body}</p> : null}
                <time dateTime={note.created_at} className="mt-1 block text-xs text-slate-600">{formatDateTime(note.created_at)}</time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">{t('No general updates')}</p>
        )
      ) : requestsStatus.error ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-800">
          <p className="font-semibold">{t(requestsStatus.error)}</p>
          <button type="button" onClick={() => refreshRequests()} className={`mt-3 min-h-[44px] rounded-lg bg-red-600 px-4 text-sm font-bold text-white hover:bg-red-700 ${focusRing}`}>{t('Retry')}</button>
        </div>
      ) : !myRequests.length ? (
        requestsStatus.loading ? (
          <p role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">{t('Loading conversation…')}</p>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <p className="font-semibold text-slate-900">{t('No requests with this person yet.')}</p>
            <Link to="/notifications" className={`mt-3 inline-flex min-h-[44px] items-center text-sm font-bold text-red-700 underline ${focusRing}`}>{t('Back to notifications')}</Link>
          </div>
        )
      ) : (
        <>
          {blocked ? (
            <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-800">{t('You blocked this person. Unblock them from the ⋮ menu to talk again.')}</p>
          ) : null}
          {myRequests.map((request) => (
            <RequestCard key={request.id} request={request} userId={userId} name={name} onChanged={refreshRequests} />
          ))}
          {accepted.length && !blocked ? (
            <Chat requestIds={acceptedIds} sendTo={accepted[0].id} userId={userId} name={name} signal={messageSignal} />
          ) : !blocked ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-600">{t('Chat opens after the donor accepts.')}</p>
          ) : null}
        </>
      )}

      {dialog === 'block' ? (
        <Dialog title={t('Block {name}?', { name })} onClose={closeDialog} returnFocus={menuButtonRef}>
          <p className="mt-2 text-sm text-slate-700">{t('They will not be able to send you requests or messages.')} {t('Any open request between you will be closed.')}</p>
          {reasonError ? <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{t(reasonError)}</p> : null}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={closeDialog} className={`min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 ${focusRing}`}>{t('Cancel')}</button>
            <button type="button" onClick={confirmBlock} disabled={dialogBusy} className={`min-h-[44px] rounded-lg bg-red-600 px-4 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60 ${focusRing}`}>{t('Block')}</button>
          </div>
        </Dialog>
      ) : null}

      {dialog === 'report' ? (
        <Dialog title={t('Report {name}', { name })} onClose={closeDialog} returnFocus={menuButtonRef}>
          <form onSubmit={submitReport} noValidate>
            <p className="mt-2 text-sm text-slate-700">{t('Only the B Connect team sees your report.')}</p>
            <label htmlFor="report-reason" className="mt-4 block text-sm font-semibold text-slate-900">{t('What happened?')}</label>
            <textarea
              id="report-reason"
              rows={4}
              value={reason}
              maxLength={REASON_LIMIT}
              aria-invalid={reasonError ? true : undefined}
              aria-describedby={reasonError ? 'report-reason-error' : undefined}
              onChange={(event) => setReason(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-600/30 sm:text-sm"
            />
            {reasonError ? <p id="report-reason-error" role="alert" className="mt-2 text-sm font-semibold text-red-800">{t(reasonError)}</p> : null}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={closeDialog} className={`min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 ${focusRing}`}>{t('Cancel')}</button>
              <button type="submit" disabled={dialogBusy} className={`min-h-[44px] rounded-lg bg-red-600 px-4 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60 ${focusRing}`}>{t('Send report')}</button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </div>
  )
}
