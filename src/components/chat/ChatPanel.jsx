/**
 * B Connect Assist — the chat panel (loaded only when first opened).
 * - a short greeting and up to 4 actions chosen from where the person is and
 *   what is waiting for them (unfinished profile, alerts, open requests)
 * - fixed answers and website how-tos with a "Take me there" button
 * - cards: eligibility check, request to matching donors, blood banks, status
 * - typed questions to the server (/api/chatbot) with only the page name as context
 *
 * A non-modal dialog: the page stays usable behind it, Escape closes it and
 * focus returns to the launcher.
 */
import { Suspense, lazy, memo, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight, Bell, Building2, ChevronDown, ChevronRight, CircleHelp, ClipboardList,
  Droplet, HeartPulse, LogIn, Search, Send, SquarePen, UserRound,
} from 'lucide-react'
import { AuthContext } from '../../lib/auth.js'
import { useLanguage } from '../../lib/i18n.js'
import { friendlyError } from '../../lib/utils.js'
import {
  ELIGIBILITY_DISCLAIMER,
  ELIGIBILITY_REASONS,
  FLOW_INTROS,
  FLOW_SUGGESTIONS,
  MENU_PROMPT,
  NAV_TARGETS,
  REQUEST_STATUS_LABELS,
  WELCOME_NAMED,
  WELCOME_TEXT,
} from '../../data/chatbotContent.js'
import { MAX_SUGGESTIONS, chatPageFor } from '../../data/chatbotSuggestions.js'
import {
  MESSAGE_MAX,
  askChatbot,
  buildHistory,
  evaluateDonationEligibility,
  submitEmergencyBloodRequest,
} from '../../lib/chatbotApi.js'
import {
  SUGGESTION_ACTIONS,
  firstName,
  localAnswer,
  matchExactIntent,
  matchGuideIntent,
  suggestionLabel,
  trackedStatus,
  welcomeActions,
  welcomeHint,
} from '../../lib/chatIntents.js'
import { useChatHistory } from '../../lib/useChatHistory.js'
import FormattedText from './FormattedText.jsx'
import EligibilityCard from './EligibilityCard.jsx'
import EmergencyCard from './EmergencyCard.jsx'
import StatusCard from './StatusCard.jsx'
import CardShell from './CardShell.jsx'

function BloodBanksUnavailable({ onClose }) {
  const { t } = useLanguage()
  return (
    <CardShell title={t('Nearby blood banks')} closeLabel={t('Close blood banks')} onClose={onClose}>
      <p role="alert" className="text-sm text-slate-700">{t('Something went wrong. Please try again.')}</p>
    </CardShell>
  )
}

// The blood-bank list and its data are the least used part, so they load
// only when that card first opens.
const BloodBankCard = lazy(() =>
  import('./BloodBankCard.jsx').catch(() => ({ default: BloodBanksUnavailable })),
)

const ACTION_ICONS = {
  eligibility: HeartPulse,
  find_donors: Search,
  emergency_request: Droplet,
  blood_banks: Building2,
  request_status: ClipboardList,
  open_alerts: Bell,
  sign_in: LogIn,
  complete_profile: UserRound,
}

const headerButton =
  'flex h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600'
const pillButton = 'group inline-flex min-h-11 items-center rounded-full focus:outline-none'
const pillFace =
  'rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 transition group-hover:border-red-300 group-hover:text-red-700 group-focus-visible:ring-2 group-focus-visible:ring-red-600'
const REGISTERED_DONOR = 'Registered donor'
// Below this width the panel covers the page, so it steps aside when it opens one.
const COVERS_PAGE = '(max-width: 1023px)'

// Messages keep English keys (or a kind and its ids/numbers), never
// translated text, so switching language re-renders earlier messages too.
// Only typed questions and the server's answers are stored as `text`. The
// person's name is never stored: the greeting reads it from the profile.
const freshChat = () => [{ id: 'welcome', role: 'bot', kind: 'welcome' }]
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const matches = (query) => typeof window !== 'undefined' && Boolean(window.matchMedia?.(query)?.matches)

function eligibilityText(m, t) {
  const disclaimer = `\n\n${t(ELIGIBILITY_DISCLAIMER)}`
  if (!m.codes?.length) {
    return t('From what you’ve told me (age {age}, {weight} kg), you may be able to donate.', { age: m.age, weight: m.weight }) + disclaimer
  }
  const reasons = m.codes.filter((code) => ELIGIBILITY_REASONS[code]).map((code) => `\n• ${t(ELIGIBILITY_REASONS[code])}`).join('')
  return t('From what you’ve told me, you may need to wait or talk to a doctor first:') + reasons + disclaimer
}

function emergencyText(m, t) {
  if (m.mode === 'preview') return t('Please sign in to send requests to donors. If a life is at risk, call 112 or 108 now.')
  if (m.mode === 'no_donors') return t('I couldn’t find an available matching donor right now. Try a nearby blood bank, or call 112 or 108.')
  let text = t('I sent your request to {sent} matching donor(s). You’ll see each answer here and in your alerts.', { sent: m.sent })
  if (m.failed) text += `\n${t('{failed} of {total} could not be sent: {reason}', { failed: m.failed, total: m.total, reason: t(m.reason) })}`
  if (m.expandedRadius) text += `\n${t('There were no donors in that exact city, so I included nearby ones.')}`
  return text
}

/** What a stored message says, in the current language. */
function messageText(m, t, name) {
  if (m.kind === 'welcome') return name ? t(WELCOME_NAMED, { name }) : t(WELCOME_TEXT)
  if (m.kind === 'menu') return t(MENU_PROMPT)
  if (m.kind === 'nav') return NAV_TARGETS[m.nav] ? t('Opening {page}.', { page: t(NAV_TARGETS[m.nav].page) }) : ''
  if (m.kind === 'eligibility') return eligibilityText(m, t)
  if (m.kind === 'emergency') return emergencyText(m, t)
  if (m.answer) return localAnswer(m.answer) ? t(localAnswer(m.answer).text) : ''
  if (m.key) return t(m.key, m.vars)
  return m.text || ''
}

function ActionList({ ids, t, onAction }) {
  return (
    <ul aria-label={t('Quick actions')} className="space-y-1.5">
      {ids.map((actionId) => {
        const Icon = ACTION_ICONS[actionId] || CircleHelp
        return (
          <li key={actionId}>
            <button
              type="button"
              onClick={() => onAction(actionId)}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm font-medium text-slate-800 transition hover:border-red-200 hover:bg-red-50/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            >
              <Icon size={18} className="shrink-0 text-red-600" aria-hidden="true" />
              <span className="min-w-0 flex-1">{t(suggestionLabel(actionId))}</span>
              <ChevronRight size={16} className="shrink-0 text-slate-400" aria-hidden="true" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

// One message. Memoised, so a new message or a status change re-renders
// only the bubbles it touches.
const Message = memo(function Message({ m, t, name, hint, requests, actions, onAction, onGo }) {
  const fromUser = m.role === 'user'
  const go = m.answer ? localAnswer(m.answer)?.go : null
  const donorName = (label) => (!label || label === REGISTERED_DONOR ? t('Registered donor') : label)

  return (
    <div className="space-y-2">
      <div
        className={`w-fit max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed ${
          fromUser ? 'ml-auto rounded-br-md bg-red-600 text-white' : 'rounded-bl-md bg-slate-100 text-slate-800'
        }`}
      >
        <FormattedText text={messageText(m, t, name)} />
        {hint && <p className="mt-1.5 text-sm text-slate-600">{t(hint)}</p>}

        {Array.isArray(m.tracked) && m.tracked.length > 0 && (
          <ul className="mt-2 divide-y divide-slate-200 border-t border-slate-200">
            {m.tracked.map((item) => {
              const status = trackedStatus(item, requests)
              return (
                <li key={item.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                  <span className="min-w-0 text-slate-700">
                    {donorName(item.donorLabel)} ({item.donorGroup} · {item.donorCity})
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${status === 'ACCEPTED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
                    {REQUEST_STATUS_LABELS[status] ? t(REQUEST_STATUS_LABELS[status]) : status}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {go && (
        <button type="button" onClick={() => onGo(go)} className={pillButton}>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3.5 py-1.5 text-sm font-semibold text-white transition group-hover:bg-red-700 group-focus-visible:ring-2 group-focus-visible:ring-red-600 group-focus-visible:ring-offset-2">
            {t('Take me there')}
            <ArrowRight size={15} aria-hidden="true" />
          </span>
        </button>
      )}

      {actions && (
        <div className="space-y-1.5 pt-1">
          {m.kind === 'welcome' && <p className="text-sm text-slate-600">{t(MENU_PROMPT)}</p>}
          <ActionList ids={actions} t={t} onAction={onAction} />
        </div>
      )}
    </div>
  )
})

// The whole conversation. Its props do not change while the person types, so
// typing never re-renders the bubbles.
const MessageList = memo(function MessageList({ messages, t, name, hint, requests, actions, busy, onAction, onGo }) {
  const lastIndex = messages.length - 1
  return (
    <div role="log" aria-live="polite" aria-label={t('Chat messages')} className="space-y-4">
      {messages.map((m, idx) => {
        const isMenu = m.kind === 'welcome' || m.kind === 'menu'
        return (
          <Message
            key={m.id || idx}
            m={m}
            t={t}
            name={m.kind === 'welcome' ? name : undefined}
            hint={m.kind === 'welcome' ? hint : undefined}
            requests={m.tracked ? requests : undefined}
            actions={isMenu && idx === lastIndex && !busy ? actions : undefined}
            onAction={onAction}
            onGo={onGo}
          />
        )
      })}
    </div>
  )
})

// The question box keeps its own text, so typing re-renders only this form.
function Composer({ id, inputRef, busy, signedIn, onSend, t }) {
  const [input, setInput] = useState('')
  const hintId = `${id}-hint`
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (onSend(input)) setInput('')
      }}
      className="shrink-0 border-t border-slate-200 bg-white px-3 pb-3 pt-2"
    >
      {!signedIn && <p id={hintId} className="px-1 pb-1.5 text-xs text-slate-600">{t('Sign in to ask your own questions.')}</p>}
      <div className="flex items-center gap-2">
        <label htmlFor={`${id}-input`} className="sr-only">{t('Your question')}</label>
        <input
          id={`${id}-input`}
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('Ask a question…')}
          maxLength={MESSAGE_MAX}
          autoComplete="off"
          aria-describedby={signedIn ? undefined : hintId}
          className="min-h-11 min-w-0 flex-1 rounded-full border border-slate-300 bg-white px-4 py-2 text-base text-slate-900 outline-none transition focus:border-red-600 focus:ring-2 focus:ring-red-600/30 sm:text-[15px]"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          aria-label={t('Send message')}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-600 text-white transition hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          <Send size={16} aria-hidden="true" />
        </button>
      </div>
    </form>
  )
}

function AssistantSession({ id, open, onClose }) {
  const { user, session, profile, donors = [], requests = [], notifications = [], refreshRequests } = useContext(AuthContext) || {}
  const { language, setLanguage, t } = useLanguage()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const page = chatPageFor(pathname)
  const lang = language === 'ta' ? 'ta' : 'en'
  const titleId = useId()

  const [messages, setMessages] = useChatHistory(user?.id, freshChat)
  const [loading, setLoading] = useState(false)
  // 'eligibility' | 'emergency' | 'bloodbanks' | 'status' | null
  const [activeFlow, setActiveFlow] = useState(null)

  const dialogRef = useRef(null)
  const listRef = useRef(null)
  const inputRef = useRef(null)
  const sendingRef = useRef(false)

  const scrollToEnd = useCallback(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [])
  // A new chat starts at the greeting, not at the bottom of the action list.
  const freshStart = messages.length === 1

  useEffect(() => {
    if (freshStart && !activeFlow) listRef.current?.scrollTo?.(0, 0)
    else scrollToEnd()
  }, [messages, loading, activeFlow, freshStart, scrollToEnd])

  // On a phone, focusing the box would open the keyboard over the panel.
  useEffect(() => {
    if (!open) return undefined
    const timer = window.setTimeout(() => (matches('(min-width: 768px)') ? inputRef.current : dialogRef.current)?.focus(), 120)
    return () => window.clearTimeout(timer)
  }, [open])

  const appendMessage = useCallback((msg) => {
    const full = { id: newId(), ...msg }
    setMessages((prev) => [...prev, full])
    return full.id
  }, [setMessages])

  const goTo = useCallback((path) => {
    navigate(path)
    if (matches(COVERS_PAGE)) onClose()
  }, [navigate, onClose])

  const openFlow = useCallback((flow) => {
    setActiveFlow(flow)
    if (FLOW_INTROS[flow]) appendMessage({ role: 'bot', key: FLOW_INTROS[flow], suggestions: [] })
  }, [appendMessage])

  // Runs a row or pill. `typed` is the person's own words, shown instead of the label.
  const runAction = useCallback((actionId, typed = '') => {
    const action = SUGGESTION_ACTIONS[actionId]
    if (!action) return
    if (action.menu) {
      setActiveFlow(null)
      appendMessage({ role: 'bot', kind: 'menu' })
      return
    }
    appendMessage(typed ? { role: 'user', text: typed } : { role: 'user', key: suggestionLabel(actionId) })
    if (action.flow) {
      openFlow(action.flow)
      return
    }
    setActiveFlow(null)
    if (action.answer) {
      appendMessage({ role: 'bot', answer: action.answer, suggestions: localAnswer(action.answer).suggestions })
    } else if (action.nav) {
      appendMessage({ role: 'bot', kind: 'nav', nav: action.nav, suggestions: [] })
      goTo(NAV_TARGETS[action.nav].path)
    }
  }, [appendMessage, goTo, openFlow])

  const ask = useCallback(async (text) => {
    sendingRef.current = true
    // History is the conversation before this question.
    const history = buildHistory(messages)
    setActiveFlow(null)
    const questionId = appendMessage({ role: 'user', text, freeText: true })
    setLoading(true)
    try {
      const res = await askChatbot(text, { history, language: lang, page, accessToken: session?.access_token || '' })
      if (!res.ok) {
        // A question that got no answer is not sent again as context.
        setMessages((prev) => prev.map((m) => (m.id === questionId ? { ...m, freeText: false } : m)))
      }
      appendMessage(res.ok
        // The server's offline fallback is not an AI answer, so it is not context either.
        ? { role: 'bot', text: res.answer, freeText: !res.offline, suggestions: res.suggestions }
        // Failures are fixed English messages, translated when shown.
        : { role: 'bot', key: res.answer, suggestions: res.suggestions })
    } finally {
      sendingRef.current = false
      setLoading(false)
    }
  }, [appendMessage, lang, messages, page, session?.access_token, setMessages])

  // Returns true when the text was taken (so the box can be cleared).
  const send = useCallback((raw) => {
    const text = String(raw || '').trim().slice(0, MESSAGE_MAX)
    if (!text || sendingRef.current) return false
    const exact = matchExactIntent(text, t)
    if (exact) {
      runAction(exact)
      return true
    }
    const guide = matchGuideIntent(text)
    if (guide) {
      runAction(guide, text)
      return true
    }
    ask(text)
    return true
  }, [ask, runAction, t])

  const submitEligibility = (form) => {
    const result = evaluateDonationEligibility(form)
    setActiveFlow(null)
    appendMessage({
      role: 'bot',
      kind: 'eligibility',
      codes: result.codes,
      age: Number(form.age),
      weight: Number(form.weightKg),
      suggestions: FLOW_SUGGESTIONS.eligibility,
    })
  }

  // Throws when nothing was sent, so the card shows the error and keeps the form.
  const submitEmergency = async (form) => {
    const res = await submitEmergencyBloodRequest(form, { user, donors, accessToken: session?.access_token || '' })
    if (res.mode === 'failed') throw res.failures[0]?.error || new Error('')

    const sent = res.submittedRequests.length
    if (res.mode === 'submitted') refreshRequests?.()
    setActiveFlow(null)
    appendMessage({
      role: 'bot',
      kind: 'emergency',
      mode: res.mode,
      sent,
      failed: res.failures.length,
      total: sent + res.failures.length,
      // friendlyError gives an English message; it is translated when shown.
      reason: res.failures.length ? friendlyError(res.failures[0].error, 'Please try again later.') : '',
      expandedRadius: res.mode === 'submitted' && res.expandedRadius,
      tracked: sent ? res.submittedRequests : undefined,
      suggestions: FLOW_SUGGESTIONS.emergency,
    })
  }

  const resetChat = () => {
    setMessages(freshChat())
    setActiveFlow(null)
    inputRef.current?.focus()
  }

  const closeFlow = useCallback(() => {
    setActiveFlow(null)
    inputRef.current?.focus()
  }, [])

  const actions = useMemo(
    () => welcomeActions({ user, profile, requests, notifications }, page),
    [user, profile, requests, notifications, page],
  )
  const hint = welcomeHint({ user, profile, requests, notifications }, page)
  const name = firstName(profile)
  const busy = loading || Boolean(activeFlow)

  // At most 2 follow-ups after an answer, then "More options".
  const last = messages[messages.length - 1]
  const pills = useMemo(() => {
    if (!last || last.role !== 'bot' || busy || last.kind === 'welcome' || last.kind === 'menu') return []
    const ids = Array.isArray(last.suggestions) ? last.suggestions : []
    return [...ids.filter((sid) => sid !== 'more' && SUGGESTION_ACTIONS[sid]).slice(0, MAX_SUGGESTIONS), 'more']
  }, [last, busy])

  const nextLanguage = lang === 'ta' ? { code: 'en', label: 'English' } : { code: 'ta', label: 'தமிழ்' }

  return (
    <div
      id={id}
      ref={dialogRef}
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      hidden={!open}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
        }
      }}
      className={`${open ? 'flex' : 'hidden'} h-[560px] max-h-[calc(100dvh-12rem)] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl outline-none sm:w-[380px] md:max-h-[calc(100dvh-8rem)]`}
    >
      <header className="flex h-[52px] shrink-0 items-center gap-1 border-b border-slate-200 pl-3 pr-1">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-600 text-white" aria-hidden="true">
          <Droplet size={14} fill="currentColor" />
        </span>
        <h2 id={titleId} className="ml-1.5 min-w-0 flex-1 truncate text-[15px] font-semibold text-slate-900">{t('B Connect Assist')}</h2>
        {/* Names the language it switches to, in that language. */}
        <button
          type="button"
          onClick={() => setLanguage(nextLanguage.code)}
          aria-label={t('Change language to {language}', { language: nextLanguage.label })}
          className={`${headerButton} px-1.5 text-sm font-medium`}
        >
          <span lang={nextLanguage.code}>{nextLanguage.label}</span>
        </button>
        <button type="button" onClick={resetChat} className={headerButton} aria-label={t('New chat')}>
          <SquarePen size={17} aria-hidden="true" />
        </button>
        <button type="button" onClick={onClose} className={headerButton} aria-label={t('Minimize assistant')}>
          <ChevronDown size={20} aria-hidden="true" />
        </button>
      </header>

      <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto px-3.5 py-4">
        {/* Only the conversation is live; the cards below are forms, not news. */}
        <MessageList
          messages={messages}
          t={t}
          name={name}
          hint={hint}
          requests={requests}
          actions={actions}
          busy={busy}
          onAction={runAction}
          onGo={goTo}
        />

        {pills.length > 0 && (
          <ul aria-label={t('Suggested questions')} className="flex flex-wrap gap-x-2">
            {pills.map((sid) => (
              <li key={sid}>
                <button type="button" onClick={() => runAction(sid)} className={pillButton}>
                  <span className={pillFace}>{t(suggestionLabel(sid))}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {activeFlow === 'eligibility' && <EligibilityCard onSubmit={submitEligibility} onClose={closeFlow} />}
        {activeFlow === 'emergency' && (
          <EmergencyCard initialCity={profile?.city || ''} onSubmit={submitEmergency} onClose={closeFlow} onLayout={scrollToEnd} />
        )}
        {activeFlow === 'bloodbanks' && (
          <Suspense fallback={<p className="text-sm text-slate-600">{t('Loading…')}</p>}>
            <BloodBankCard initialQuery={profile?.city || ''} onClose={closeFlow} onLayout={scrollToEnd} />
          </Suspense>
        )}
        {activeFlow === 'status' && (
          <StatusCard user={user} requests={requests} onNavigate={goTo} onClose={closeFlow} />
        )}

        {loading && (
          <div className="w-fit rounded-2xl rounded-bl-md bg-slate-100 px-4 py-3" aria-hidden="true">
            <div className="flex items-center gap-1.5">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Always mounted, so "typing" is announced once each time an answer is awaited. */}
      <p role="status" className="sr-only">{loading ? t('The assistant is typing') : ''}</p>

      <Composer id={id} inputRef={inputRef} busy={loading} signedIn={Boolean(user)} onSend={send} t={t} />
    </div>
  )
}

// Keyed by account: signing out or switching accounts starts a fresh session
// (messages, open cards, half-filled forms), never the previous person's.
export default function ChatPanel({ id, open, onClose }) {
  const { user } = useContext(AuthContext) || {}
  return <AssistantSession key={user?.id || 'signed-out'} id={id} open={open} onClose={onClose} />
}
