/**
 * B Connect Assist — the chat panel (loaded only when first opened).
 * - a one-line greeting and up to 4 quick actions chosen from where the person
 *   is and what is waiting for them (unfinished profile, alerts, open requests)
 * - short text answers; a card only when it helps: a how-to with a button to
 *   the page, a safety note with the numbers to call, the request to confirm,
 *   request status and blood banks
 * - two conversations instead of forms (src/lib/chatFlows.js): "Can I
 *   donate?" asks one question at a time; "I need blood" asks only what is
 *   missing and sends nothing until the person taps Send
 * - plain requests it acts on (src/lib/chatAgent.js): "find O+ donors in
 *   Trichy", "open settings", "switch to Tamil"
 * - other typed questions go to the server (/api/chatbot) with only the page
 *   name as context; a health risk always gets the safety note
 *
 * A non-modal dialog: the page stays usable behind it, Escape closes it and
 * focus returns to the launcher.
 */
import { Suspense, lazy, memo, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronDown, Droplet, Search, Send, SquarePen } from 'lucide-react'
import { AuthContext } from '../../lib/auth.js'
import { useLanguage } from '../../lib/i18n.js'
import { friendlyError } from '../../lib/utils.js'
import {
  ACTION_LABELS,
  ELIGIBILITY_DISCLAIMER,
  ELIGIBILITY_REASONS,
  FLOW_INTROS,
  FLOW_SUGGESTIONS,
  FLOW_TEXT,
  MENU_PROMPT,
  NAV_TARGETS,
  REQUEST_STATUS_LABELS,
  SAFETY_TEXT,
  WELCOME_NAMED,
  WELCOME_TEXT,
} from '../../data/chatbotContent.js'
import { MAX_SUGGESTIONS, chatPageFor } from '../../data/chatbotSuggestions.js'
import { MESSAGE_MAX, askChatbot, buildHistory, submitEmergencyBloodRequest } from '../../lib/chatbotApi.js'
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
import { detectIntent, findBloodPath, safetyLevel } from '../../lib/chatAgent.js'
import { continueFlow, startEligibility, startRequest } from '../../lib/chatFlows.js'
import { useChatHistory } from '../../lib/useChatHistory.js'
import FormattedText from './FormattedText.jsx'
import StatusCard from './StatusCard.jsx'
import CardShell from './CardShell.jsx'
import SafetyCard from './SafetyCard.jsx'
import GuideCard from './GuideCard.jsx'
import ConfirmCard from './ConfirmCard.jsx'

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

const headerButton =
  'flex h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600'
const pillButton = 'group inline-flex min-h-11 items-center rounded-full focus:outline-none'
const pillFace =
  'rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 transition group-hover:border-red-300 group-hover:text-red-700 group-focus-visible:ring-2 group-focus-visible:ring-red-600'
const replyFace =
  'rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-800 transition group-hover:border-red-400 group-hover:bg-red-100 group-focus-visible:ring-2 group-focus-visible:ring-red-600'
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

// Kept for conversations saved before the eligibility check became questions.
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
  if (m.key) {
    const prefix = m.prefix ? `${t(m.prefix, m.prefixVars)} ` : ''
    return prefix + t(m.key, m.vars)
  }
  return m.text || ''
}

function QuickActions({ ids, t, onAction }) {
  return (
    <ul aria-label={t('Quick actions')} className="flex flex-wrap gap-x-2">
      {ids.map((actionId) => (
        <li key={actionId}>
          <button type="button" onClick={() => onAction(actionId)} className={pillButton}>
            <span className={pillFace}>{t(suggestionLabel(actionId))}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

// A button for an action the server offered ("Find donors · O+ · Trichy").
// Nothing happens until the person taps it.
function ActionButton({ action, t, onRun }) {
  const Icon = action.id === 'find_donors' ? Search : Droplet
  const detail = [action.bloodGroup, action.city].filter(Boolean).join(' · ')
  return (
    <button type="button" onClick={() => onRun(action)} className={pillButton}>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3.5 py-1.5 text-sm font-semibold text-white transition group-hover:bg-red-700 group-focus-visible:ring-2 group-focus-visible:ring-red-600 group-focus-visible:ring-offset-2">
        <Icon size={15} aria-hidden="true" />
        {t(ACTION_LABELS[action.id])}
        {detail && <span className="font-normal">· {detail}</span>}
        <ArrowRight size={15} aria-hidden="true" />
      </span>
    </button>
  )
}

// One message. Memoised, so a new message or a status change re-renders
// only the bubbles it touches.
const Message = memo(function Message({ m, t, name, hint, requests, actions, active, onAction, onGo, onRunAction, confirm }) {
  const fromUser = m.role === 'user'
  const guide = m.answer ? localAnswer(m.answer) : null
  const donorName = (label) => (!label || label === REGISTERED_DONOR ? t('Registered donor') : label)

  if (m.kind === 'confirm') return <ConfirmCard m={m} active={active} {...confirm} />
  if (guide?.go) return <GuideCard text={guide.text} go={guide.go} onGo={onGo} />
  // The safety note says it all; the same words are not repeated in a bubble.
  const noteOnly = Boolean(m.safety) && m.key === SAFETY_TEXT[m.safety]

  return (
    <div className="space-y-2">
      {!noteOnly && <div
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
      </div>}

      {(m.safety === 'doctor' || m.safety === 'emergency') && <SafetyCard level={m.safety} />}
      {m.action && <ActionButton action={m.action} t={t} onRun={onRunAction} />}

      {actions && (
        <div className="pt-0.5">
          <QuickActions ids={actions} t={t} onAction={onAction} />
        </div>
      )}
    </div>
  )
})

// The whole conversation. Its props do not change while the person types, so
// typing never re-renders the bubbles.
const MessageList = memo(function MessageList({ messages, t, name, hint, requests, actions, busy, onAction, onGo, onRunAction, confirm }) {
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
            active={idx === lastIndex}
            onAction={onAction}
            onGo={onGo}
            onRunAction={onRunAction}
            confirm={m.kind === 'confirm' ? confirm : undefined}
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
  // A card that takes over the bottom of the chat: 'bloodbanks' | 'status' | null
  const [activeFlow, setActiveFlow] = useState(null)
  const [bankQuery, setBankQuery] = useState('')
  // The conversation in progress (eligibility or request questions), or null.
  const [convo, setConvo] = useState(null)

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

  // Adds one or more messages; returns the id of the last one.
  const appendMessage = useCallback((...list) => {
    const full = list.filter(Boolean).map((msg) => ({ id: newId(), ...msg }))
    setMessages((prev) => [...prev, ...full])
    return full.at(-1)?.id
  }, [setMessages])

  const goTo = useCallback((path) => {
    navigate(path)
    if (matches(COVERS_PAGE)) onClose()
  }, [navigate, onClose])

  // What the request questions need to know. Used only here, never sent.
  const flowContext = useMemo(() => ({ user, profile, donors, requests }), [user, profile, donors, requests])

  const begin = useCallback(({ convo: next, messages: said }) => {
    setActiveFlow(null)
    setConvo(next)
    appendMessage(...said)
  }, [appendMessage])

  const openFlow = useCallback((flow, query = '') => {
    setConvo(null)
    setBankQuery(query)
    setActiveFlow(flow)
    if (FLOW_INTROS[flow]) appendMessage({ role: 'bot', key: FLOW_INTROS[flow], suggestions: [] })
  }, [appendMessage])

  // Something the person asked for in plain words ("find O+ donors in Trichy").
  const runIntent = useCallback((intent) => {
    if (intent.type === 'request') return begin(startRequest(intent, flowContext))
    if (intent.type === 'eligibility') return begin(startEligibility())
    if (intent.type === 'status') return openFlow('status')
    if (intent.type === 'bloodbanks') return openFlow('bloodbanks', intent.city || profile?.city || '')
    setConvo(null)
    setActiveFlow(null)
    if (intent.type === 'find') {
      appendMessage({ role: 'bot', kind: 'nav', nav: 'find_donors', suggestions: [] })
      goTo(findBloodPath(intent))
    } else if (intent.type === 'nav' && NAV_TARGETS[intent.target]) {
      appendMessage({ role: 'bot', kind: 'nav', nav: intent.target, suggestions: [] })
      goTo(NAV_TARGETS[intent.target].path)
    } else if (intent.type === 'language') {
      setLanguage(intent.code)
      appendMessage({ role: 'bot', key: FLOW_TEXT.languageChanged, suggestions: [] })
    }
    return undefined
  }, [appendMessage, begin, flowContext, goTo, openFlow, profile?.city, setLanguage])

  // Runs a quick action or a pill. `typed` is the person's own words, shown instead of the label.
  const runAction = useCallback((actionId, typed = '') => {
    const action = SUGGESTION_ACTIONS[actionId]
    if (!action) return undefined
    if (action.menu) {
      setActiveFlow(null)
      setConvo(null)
      appendMessage({ role: 'bot', kind: 'menu' })
      return undefined
    }
    appendMessage(typed ? { role: 'user', text: typed } : { role: 'user', key: suggestionLabel(actionId) })
    if (action.convo === 'eligibility') return begin(startEligibility())
    if (action.convo === 'request') return begin(startRequest({}, flowContext))
    if (action.flow) return openFlow(action.flow, action.flow === 'bloodbanks' ? profile?.city || '' : '')
    setActiveFlow(null)
    setConvo(null)
    if (action.answer) {
      appendMessage({ role: 'bot', answer: action.answer, suggestions: localAnswer(action.answer).suggestions })
    } else if (action.nav) {
      appendMessage({ role: 'bot', kind: 'nav', nav: action.nav, suggestions: [] })
      goTo(NAV_TARGETS[action.nav].path)
    }
    return undefined
  }, [appendMessage, begin, flowContext, goTo, openFlow, profile?.city])

  // A button the server offered; tapping it is the person's choice.
  const runServerAction = useCallback((action) => {
    appendMessage({ role: 'user', key: ACTION_LABELS[action.id] })
    runIntent({ type: action.id === 'find_donors' ? 'find' : 'request', bloodGroup: action.bloodGroup, city: action.city })
  }, [appendMessage, runIntent])

  // `safety` forces the safety note (a health question), whatever the answer says.
  const ask = useCallback(async (text, { safety } = {}) => {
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
        ? { role: 'bot', text: res.answer, freeText: !res.offline, suggestions: res.suggestions, safety: safety || res.safety, action: res.action }
        // Failures are fixed English messages, translated when shown.
        : { role: 'bot', key: res.answer, suggestions: res.suggestions, safety })
    } finally {
      sendingRef.current = false
      setLoading(false)
    }
  }, [appendMessage, lang, messages, page, session?.access_token, setMessages])

  /**
   * Everything the person types (or a quick reply they tap) comes here.
   * Returns true when the text was taken, so the box can be cleared.
   * Order: danger first, then the conversation in progress, then actions the
   * assistant can take itself, and only then the server. A health question
   * ("Am I eligible after malaria?") goes to the server for a general answer
   * and always shows the note to ask a doctor.
   */
  const send = useCallback((raw, { key } = {}) => {
    const text = String(raw || '').trim().slice(0, MESSAGE_MAX)
    if (!text || sendingRef.current) return false
    const said = key ? { role: 'user', key } : { role: 'user', text }
    // The request questions already began with "call 112 or 108".
    const level = convo?.flow === 'request' ? null : safetyLevel(text)
    const intent = detectIntent(text)

    if (level === 'emergency') {
      appendMessage(said, { role: 'bot', key: SAFETY_TEXT.emergency, safety: 'emergency', suggestions: [] })
      if (intent?.type === 'request') begin(startRequest(intent, flowContext))
      else setConvo(null)
      return true
    }
    if (convo) {
      if (level === 'doctor') {
        setConvo(null)
        appendMessage(said, { role: 'bot', key: FLOW_TEXT.checkWithDoctor, safety: 'doctor', suggestions: ['blood_banks'] })
        return true
      }
      const result = continueFlow(convo, text, flowContext, t)
      if (!result.leave) {
        setConvo(result.convo)
        appendMessage(said, ...result.messages)
        return true
      }
      setConvo(null)
    }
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
    if (intent && !(level === 'doctor' && intent.type === 'eligibility')) {
      appendMessage(said)
      runIntent(intent)
      return true
    }
    ask(text, { safety: level === 'doctor' ? 'doctor' : undefined })
    return true
  }, [appendMessage, ask, begin, convo, flowContext, runAction, runIntent, t])

  // Sends the confirmed request. Throws when nothing was sent, so the card
  // shows the error and keeps its buttons.
  const sendConfirmed = useCallback(async (messageId, form) => {
    const res = await submitEmergencyBloodRequest(form, { user, donors, requests, accessToken: session?.access_token || '' })
    if (res.mode === 'failed') throw res.failures[0]?.error || new Error('')
    const sent = res.submittedRequests.length
    if (res.mode === 'submitted') refreshRequests?.()
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, status: 'sent' } : m)))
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
  }, [appendMessage, donors, refreshRequests, requests, session?.access_token, setMessages, user])

  const confirm = useMemo(() => ({
    onSend: sendConfirmed,
    onCancel: (messageId) => {
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, status: 'cancelled' } : m)))
      appendMessage({ role: 'bot', key: FLOW_TEXT.notSent, suggestions: ['open_request_blood'] })
    },
    onChooseMyself: () => goTo('/request-blood'),
  }), [appendMessage, goTo, sendConfirmed, setMessages])

  const resetChat = () => {
    setMessages(freshChat())
    setActiveFlow(null)
    setConvo(null)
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

  // Quick replies to the current question, or at most 2 follow-ups after an answer, then "More options".
  const last = messages[messages.length - 1]
  const replies = !busy && convo && last?.role === 'bot' && Array.isArray(last.replies) ? last.replies : []
  const pills = useMemo(() => {
    if (!last || last.role !== 'bot' || busy || convo || last.kind === 'welcome' || last.kind === 'menu') return []
    if (last.kind === 'confirm' && last.status === 'open') return []
    const ids = Array.isArray(last.suggestions) ? last.suggestions : []
    return [...ids.filter((sid) => sid !== 'more' && SUGGESTION_ACTIONS[sid]).slice(0, MAX_SUGGESTIONS), 'more']
  }, [last, busy, convo])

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
          onRunAction={runServerAction}
          confirm={confirm}
        />

        {replies.length > 0 && (
          <ul aria-label={t('Quick replies')} className="flex flex-wrap gap-x-2">
            {replies.map((reply) => (
              <li key={reply}>
                <button type="button" onClick={() => send(t(reply), { key: reply })} className={pillButton}>
                  <span className={replyFace}>{t(reply)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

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

        {activeFlow === 'bloodbanks' && (
          <Suspense fallback={<p className="text-sm text-slate-600">{t('Loading…')}</p>}>
            <BloodBankCard initialQuery={bankQuery} onClose={closeFlow} onLayout={scrollToEnd} />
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
// (messages, open cards, conversations), never the previous person's.
export default function ChatPanel({ id, open, onClose }) {
  const { user } = useContext(AuthContext) || {}
  return <AssistantSession key={user?.id || 'signed-out'} id={id} open={open} onClose={onClose} />
}
