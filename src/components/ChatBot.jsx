/**
 * B Connect — Smart AI Blood Assistant
 * Healthcare-grade, bilingual (English + Tamil) guided chatbot with:
 * 1. Educational donation eligibility screening
 * 2. B Connect app guide
 * 3. Secure Emergency Blood Request + donor matching + Supabase Realtime status
 * 4. Verified Nearby Blood Banks lookup (GPS or city/district/PIN)
 * 5. Dynamic AI suggested actions powered by server-side Gemini (/api/chatbot)
 */
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  Compass,
  Droplets,
  ExternalLink,
  HelpCircle,
  HeartPulse,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { AuthContext } from '../lib/auth.js'
import { useLanguage } from '../lib/i18n.js'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient.js'
import { BLOOD_GROUPS, fetchReverseGeocode, safeStorage } from '../lib/utils.js'
import { findVerifiedBloodBanks } from '../data/bloodBanks.js'
import {
  DYNAMIC_SUGGESTIONS,
  HOW_TO_TOPICS,
  QUICK_ACTIONS,
} from '../data/chatbotContent.js'
import {
  askChatbot,
  evaluateDonationEligibility,
  submitEmergencyBloodRequest,
  validateEmergencyRequest,
} from '../lib/chatbotApi.js'
import BrandLogo from './BrandLogo.jsx'

const STORAGE_KEY = 'bconnect_ai_chat_v2'

const ACTION_ICONS = {
  eligibility: HeartPulse,
  guide: HelpCircle,
  emergency: AlertTriangle,
  bloodbanks: Building2,
}

const URGENCY_OPTIONS = [
  'Immediate (within 2 hours)',
  'Urgent (within 6 hours)',
  'Today (within 24 hours)',
]

function makeWelcome(lang) {
  return {
    id: 'welcome',
    role: 'bot',
    text:
      lang === 'ta'
        ? 'வணக்கம்! நான் **B Connect Smart AI Blood Assistant**. இரத்த தானம், அவசர உதவி அல்லது அருகிலுள்ள இரத்த வங்கிகள் பற்றி கீழே உள்ள விருப்பங்களைத் தேர்வு செய்யவும் அல்லது கேள்வி கேட்கவும்.'
        : "Hello! I'm your **B Connect Smart AI Blood Assistant**. Choose a quick action below or ask me anything about blood donation.",
    suggestions: DYNAMIC_SUGGESTIONS.welcome[lang === 'ta' ? 'ta' : 'en'],
    showQuickActions: true,
  }
}

function FormattedText({ text }) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g)
  return (
    <span>
      {parts.map((part, i) =>
        part.startsWith('**') && part.endsWith('**') ? (
          <strong key={i} className="font-semibold">
            {part.slice(2, -2)}
          </strong>
        ) : (
          part.split('\n').map((line, j, arr) => (
            <span key={`${i}-${j}`}>
              {line}
              {j < arr.length - 1 && <br />}
            </span>
          ))
        ),
      )}
    </span>
  )
}

function TypingDots() {
  return (
    <div className="flex items-end gap-2">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
        <Droplets size={14} />
      </div>
      <div className="rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center gap-1.5">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="h-2 w-2 animate-bounce rounded-full bg-red-500"
              style={{ animationDelay: `${i * 0.15}s` }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

export default function ChatBot() {
  const { user, session, profile, donors = [], requests = [], refreshData } = useContext(AuthContext)
  const { language, setLanguage } = useLanguage()
  const navigate = useNavigate()
  const lang = language === 'ta' ? 'ta' : 'en'
  const tr = useCallback((en, ta) => (lang === 'ta' ? ta : en), [lang])

  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState(() => {
    try {
      const saved = safeStorage.get(STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
    } catch {
      // Ignore storage parse error
    }
    return [makeWelcome(lang)]
  })
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [activeFlow, setActiveFlow] = useState(null) // 'eligibility' | 'guide' | 'emergency' | 'bloodbanks' | null

  // Flow A: Eligibility screening state
  const [eligForm, setEligForm] = useState({
    age: '',
    weightKg: '',
    daysSinceLastDonation: 'never',
    hasHealthRisk: false,
  })
  const [eligError, setEligError] = useState('')

  // Flow B: Guide topic state
  const [guideTopic, setGuideTopic] = useState('summary')

  // Flow C: Emergency blood request state
  const [emForm, setEmForm] = useState({
    bloodGroup: '',
    city: profile?.city || '',
    hospitalName: '',
    units: '1',
    urgency: URGENCY_OPTIONS[0],
    contactInfo: profile?.phone_number || '',
    verificationNote: '',
  })
  const [emStep, setEmStep] = useState('form') // 'form' | 'confirm'
  const [emError, setEmError] = useState('')
  const [emSubmitting, setEmSubmitting] = useState(false)
  const [trackedRequests, setTrackedRequests] = useState([])

  // Flow D: Nearby blood banks state
  const [bankQuery, setBankQuery] = useState(profile?.city || '')
  const [bankResults, setBankResults] = useState(null)
  const [bankLoading, setBankLoading] = useState(false)
  const [bankError, setBankError] = useState('')

  const bottomRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    try {
      safeStorage.set(STORAGE_KEY, JSON.stringify(messages.slice(-30)))
    } catch {
      // Ignore storage quota issues
    }
  }, [messages])

  useEffect(() => {
    if (profile?.city && !emForm.city) {
      setEmForm((f) => ({ ...f, city: profile.city }))
    }
    if (profile?.phone_number && !emForm.contactInfo) {
      setEmForm((f) => ({ ...f, contactInfo: profile.phone_number }))
    }
  }, [profile?.city, profile?.phone_number, emForm.city, emForm.contactInfo])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading, activeFlow, emStep, bankResults])

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 120)
  }, [open])

  // Subscribe to Supabase Realtime updates for emergency requests submitted via chatbot
  useEffect(() => {
    if (!isSupabaseConfigured || !user?.id || trackedRequests.length === 0) return undefined
    const trackedIds = new Set(trackedRequests.map((r) => r.id))
    const channel = supabase
      .channel(`chatbot-requests-${user.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'donation_requests', filter: `requester_id=eq.${user.id}` },
        (payload) => {
          const updated = payload.new
          if (!updated || !trackedIds.has(updated.id)) return
          setTrackedRequests((prev) =>
            prev.map((item) => (item.id === updated.id ? { ...item, status: updated.status } : item)),
          )
          setMessages((prev) => [
            ...prev,
            {
              id: `rt-${updated.id}-${Date.now()}`,
              role: 'bot',
              text:
                updated.status === 'ACCEPTED'
                  ? tr(
                      `Good news! A donor accepted your **${updated.blood_group}** request for **${updated.hospital_name}**. Open Notifications/Conversation to view contact details.`,
                      `நல்ல செய்தி! **${updated.hospital_name}**-க்கான உங்கள் **${updated.blood_group}** கோரிக்கையை ஒரு தானியர் ஏற்றுக்கொண்டார். தொடர்பு விவரங்களைப் பார்க்க Notifications-ஐத் திறக்கவும்.`,
                    )
                  : tr(
                      `Request status updated to **${updated.status}** for **${updated.hospital_name}**.`,
                      `**${updated.hospital_name}** கோரிக்கையின் நிலை **${updated.status}** எனப் புதுப்பிக்கப்பட்டது.`,
                    ),
              suggestions: DYNAMIC_SUGGESTIONS.emergency[lang],
            },
          ])
          if (refreshData) refreshData()
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [user?.id, trackedRequests, tr, lang, refreshData])

  const appendMessage = useCallback((msg) => {
    setMessages((prev) => [...prev, { id: `${Date.now()}-${Math.random()}`, ...msg }])
  }, [])

  const handleQuickAction = useCallback(
    (actionId) => {
      const action = QUICK_ACTIONS.find((a) => a.id === actionId)
      if (!action) return
      const label = lang === 'ta' ? action.ta : action.en
      appendMessage({ role: 'user', text: label })
      setActiveFlow(actionId)

      if (actionId === 'eligibility') {
        setEligError('')
        appendMessage({
          role: 'bot',
          text: tr(
            'Let’s do a quick educational eligibility check. Please enter your details below.',
            'பொதுவான இரத்த தானத் தகுதியைச் சரிபார்ப்போம். கீழே உங்கள் விவரங்களை உள்ளிடவும்.',
          ),
          suggestions: DYNAMIC_SUGGESTIONS.eligibility[lang],
        })
      } else if (actionId === 'guide') {
        setGuideTopic('summary')
        appendMessage({
          role: 'bot',
          text: tr(
            'Here is your complete B Connect guide. Select a topic below to jump right in:',
            'B Connect செயலியைப் பயன்படுத்துவதற்கான முழு வழிகாட்டி கீழே உள்ளது:',
          ),
          suggestions: DYNAMIC_SUGGESTIONS.guide[lang],
        })
      } else if (actionId === 'emergency') {
        setEmStep('form')
        setEmError('')
        appendMessage({
          role: 'bot',
          text: tr(
            'For a life-threatening emergency, call **112** or **108** first. To alert compatible B Connect donors, fill in the patient request details below.',
            'உயிருக்கு ஆபத்தான அவசர நிலையில் முதலில் **112** அல்லது **108**-ஐ அழைக்கவும். B Connect தானியர்களுக்குத் தெரிவிக்க கீழே உள்ள விவரங்களைப் பூர்த்தி செய்யவும்.',
          ),
          suggestions: DYNAMIC_SUGGESTIONS.emergency[lang],
        })
      } else if (actionId === 'bloodbanks') {
        setBankError('')
        setBankResults(null)
        appendMessage({
          role: 'bot',
          text: tr(
            'Share your current location or enter a city, district, or 6-digit PIN code to find verified blood banks.',
            'சரிபார்க்கப்பட்ட இரத்த வங்கிகளைக் காண உங்கள் இருப்பிடத்தைப் பகிரவும் அல்லது நகரம்/மாவட்டம்/PIN குறியீட்டை உள்ளிடவும்.',
          ),
          suggestions: DYNAMIC_SUGGESTIONS.bloodbanks[lang],
        })
      }
    },
    [appendMessage, lang, tr],
  )

  const handleSendText = useCallback(
    async (rawText) => {
      const text = String(rawText ?? input).trim()
      if (!text || loading) return

      // Route known quick-action phrases directly into their guided flows
      const lower = text.toLowerCase()
      if (lower.includes('eligible') || lower.includes('தகுதியானவரா')) {
        setInput('')
        handleQuickAction('eligibility')
        return
      }
      if (lower.includes('how to use') || lower.includes('பயன்படுத்துவது எப்படி')) {
        setInput('')
        handleQuickAction('guide')
        return
      }
      if (lower.includes('emergency blood request') || lower.includes('அவசர இரத்தக் கோரிக்கை')) {
        setInput('')
        handleQuickAction('emergency')
        return
      }
      if (lower.includes('nearby blood bank') || lower.includes('contact a blood bank') || lower.includes('இரத்த வங்கி')) {
        setInput('')
        handleQuickAction('bloodbanks')
        return
      }
      if (lower.includes('find nearby donors') || lower.includes('தானியர்களைக் காண்க')) {
        setInput('')
        appendMessage({ role: 'user', text })
        appendMessage({
          role: 'bot',
          text: tr(
            'Opening **Find blood** where you can filter opted-in compatible donors by city and blood group.',
            'நகரம் மற்றும் இரத்த வகையின் அடிப்படையில் தானியர்களைத் தேட **Find blood** பக்கத்தைத் திறக்கிறேன்.',
          ),
          suggestions: DYNAMIC_SUGGESTIONS.guide[lang],
        })
        navigate('/find-blood')
        return
      }
      if (lower.includes('check my request status') || lower.includes('கோரிக்கை நிலை')) {
        setInput('')
        appendMessage({ role: 'user', text })
        const openCount = requests.filter((r) => ['PENDING', 'ACCEPTED'].includes(r.status)).length
        appendMessage({
          role: 'bot',
          text: user
            ? tr(
                `You currently have **${openCount}** active blood request(s). You can view live updates in Dashboard.`,
                `உங்களிடம் தற்போது **${openCount}** செயலில் உள்ள இரத்தக் கோரிக்கை(கள்) உள்ளன. டாஷ்போர்டில் நேரடி நிலையைப் பார்க்கலாம்.`,
              )
            : tr(
                'Please sign in to check your blood request status on your Dashboard.',
                'உங்கள் கோரிக்கை நிலையைப் பார்க்க தயவுசெய்து உள்நுழையவும்.',
              ),
          suggestions: DYNAMIC_SUGGESTIONS.emergency[lang],
        })
        if (user) navigate('/dashboard')
        return
      }

      setInput('')
      setActiveFlow(null)
      appendMessage({ role: 'user', text })
      setLoading(true)

      const { answer, suggestions } = await askChatbot(text, messages, lang)
      setLoading(false)
      appendMessage({ role: 'bot', text: answer, suggestions })
    },
    [input, loading, handleQuickAction, appendMessage, tr, lang, navigate, requests, user, messages],
  )

  const submitEligibility = (e) => {
    e.preventDefault()
    const ageNum = Number(eligForm.age)
    const weightNum = Number(eligForm.weightKg)
    if (!Number.isFinite(ageNum) || ageNum < 1 || ageNum > 120) {
      setEligError(tr('Please enter a valid age (1–120).', 'சரியான வயதை உள்ளிடவும் (1–120).'))
      return
    }
    if (!Number.isFinite(weightNum) || weightNum < 10 || weightNum > 300) {
      setEligError(tr('Please enter a valid weight in kg.', 'சரியான எடையை கிலோவில் உள்ளிடவும்.'))
      return
    }
    setEligError('')
    const result = evaluateDonationEligibility(eligForm)
    const summaryText = result.mayBeEligible
      ? tr(
          `Based on your inputs (Age ${ageNum}, ${weightNum} kg), you **may meet basic general guidelines** to donate blood.\n\n⚠️ *${result.disclaimer}*`,
          `நீங்கள் அளித்த தகவல்களின்படி (வயது ${ageNum}, ${weightNum} கிலோ), நீங்கள் **பொதுவான அடிப்படைத் தகுதிகளைப் பூர்த்தி செய்யலாம்**.\n\n⚠️ *இது கல்வி வழிகாட்டுதல் மட்டுமே — இரத்த வங்கியின் மருத்துவ பரிசோதனைக்கு மாற்றல்ல.*`,
        )
      : tr(
          `Based on your inputs, you may need to wait or check with a doctor:\n• ${result.reasons.join('\n• ')}\n\n⚠️ *${result.disclaimer}*`,
          `நீங்கள் அளித்த தகவல்களின்படி, நீங்கள் காத்திருக்க வேண்டும் அல்லது மருத்துவரை அணுக வேண்டும்.\n\n⚠️ *இது கல்வி வழிகாட்டுதல் மட்டுமே — இரத்த வங்கியின் மருத்துவ பரிசோதனைக்கு மாற்றல்ல.*`,
        )

    setActiveFlow(null)
    appendMessage({
      role: 'bot',
      text: summaryText,
      suggestions: DYNAMIC_SUGGESTIONS.eligibility[lang],
    })
  }

  const handleEmergencyReview = (e) => {
    e.preventDefault()
    const err = validateEmergencyRequest(emForm)
    if (err) {
      setEmError(err)
      return
    }
    setEmError('')
    setEmStep('confirm')
  }

  const handleEmergencyConfirm = async () => {
    setEmSubmitting(true)
    setEmError('')
    try {
      const res = await submitEmergencyBloodRequest(emForm, {
        user,
        donors,
        accessToken: session?.access_token || '',
      })
      setActiveFlow(null)
      setEmStep('form')
      if (res.submittedRequests?.length) {
        setTrackedRequests((prev) => [...res.submittedRequests, ...prev])
      }
      const radiusNote = res.expandedRadius
        ? tr(
            ' (Expanded search beyond your exact city to find compatible donors.)',
            ' (உங்கள் நகரத்தில் தானியர்கள் இல்லாததால் அருகிலுள்ள நகரங்களுக்கும் தேடல் விரிவுபடுத்தப்பட்டது.)',
          )
        : ''
      appendMessage({
        role: 'bot',
        text: `${res.message}${radiusNote}`,
        tracked: res.submittedRequests,
        suggestions: DYNAMIC_SUGGESTIONS.emergency[lang],
      })
      if (refreshData && res.mode === 'submitted') refreshData()
    } catch (error) {
      setEmError(error?.message || tr('Could not submit request. Please try again.', 'கோரிக்கையை அனுப்ப முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'))
    } finally {
      setEmSubmitting(false)
    }
  }

  const searchBanksByText = (e) => {
    e.preventDefault()
    const q = bankQuery.trim()
    if (q.length < 2) {
      setBankError(tr('Enter at least 2 characters (city, district, or 6-digit PIN).', 'குறைந்தது 2 எழுத்துகளை உள்ளிடவும் (நகரம், மாவட்டம் அல்லது PIN).'))
      return
    }
    setBankError('')
    const found = findVerifiedBloodBanks({ query: q, limit: 5 })
    setBankResults(found)
  }

  const searchBanksByGps = () => {
    if (!navigator.geolocation) {
      setBankError(tr('Geolocation is not supported on this device. Enter your city or PIN manually.', 'இந்தச் சாதனத்தில் இருப்பிட வசதி இல்லை. நகரம் அல்லது PIN-ஐ உள்ளிடவும்.'))
      return
    }
    setBankLoading(true)
    setBankError('')
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        const place = await fetchReverseGeocode(coords.lat, coords.lng).catch(() => null)
        const found = findVerifiedBloodBanks({ query: place?.city || '', coords, limit: 5 })
        setBankResults(found)
        setBankLoading(false)
      },
      () => {
        setBankLoading(false)
        setBankError(tr('Location permission denied. Please enter your city, district, or PIN code.', 'இருப்பிட அனுமதி மறுக்கப்பட்டது. நகரம், மாவட்டம் அல்லது PIN குறியீட்டை உள்ளிடவும்.'))
      },
      { enableHighAccuracy: false, timeout: 8000 },
    )
  }

  const resetChat = () => {
    setMessages([makeWelcome(lang)])
    setActiveFlow(null)
    setBankResults(null)
    setEmStep('form')
    setEmError('')
    setEligError('')
  }

  const lastBotIndex = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'bot') return i
    }
    return -1
  }, [messages])

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {open && (
        <section
          aria-label="B Connect Smart AI Blood Assistant"
          className="flex h-[560px] max-h-[84vh] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:w-[400px]"
        >
          {/* Header with B Connect Branding */}
          <header className="flex shrink-0 items-center justify-between bg-gradient-to-r from-red-600 to-red-700 px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl bg-white p-1 shadow-sm">
                <BrandLogo size={28} showText={false} decorative />
              </div>
              <div>
                <h2 className="text-sm font-bold leading-tight tracking-tight">B Connect AI Assistant</h2>
                <p className="flex items-center gap-1.5 text-[11px] text-red-100">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-300" />
                  {tr('Smart Blood Guide · Live', 'ஸ்மார்ட் இரத்த வழிகாட்டி')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setLanguage(lang === 'ta' ? 'en' : 'ta')}
                className="rounded-lg bg-white/15 px-2 py-1 text-[11px] font-semibold text-white transition hover:bg-white/25"
                title={tr('Switch to Tamil', 'Switch to English')}
              >
                {lang === 'ta' ? 'EN' : 'தமிழ்'}
              </button>
              <button
                type="button"
                onClick={resetChat}
                className="rounded-lg p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
                aria-label={tr('Clear chat history', 'அரட்டையை அழி')}
              >
                <RotateCcw size={15} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
                aria-label={tr('Minimize assistant', 'உதவியாளரைச் சுருக்கு')}
              >
                <ChevronDown size={18} />
              </button>
            </div>
          </header>

          {/* Scrollable Conversation & Guided Cards */}
          <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50 p-3.5">
            {messages.map((m, idx) => (
              <div key={m.id || idx} className="space-y-2.5">
                <div className={`flex items-end gap-2 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {m.role === 'bot' && (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
                      <Droplets size={14} />
                    </div>
                  )}
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
                      m.role === 'user'
                        ? 'rounded-br-sm bg-red-600 text-white'
                        : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    <FormattedText text={m.text} />

                    {/* Live tracked request status badges */}
                    {Array.isArray(m.tracked) && m.tracked.length > 0 && (
                      <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2">
                        {m.tracked.map((reqItem) => {
                          const live = trackedRequests.find((t) => t.id === reqItem.id) || reqItem
                          return (
                            <div
                              key={reqItem.id}
                              className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs"
                            >
                              <span className="font-medium text-slate-700">
                                {live.donorLabel} ({live.donorGroup} · {live.donorCity})
                              </span>
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                {live.status}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* 4 Default Quick-Action Cards (shown on welcome or when requested) */}
                {m.role === 'bot' && m.showQuickActions && (
                  <div className="ml-9 grid grid-cols-2 gap-2">
                    {QUICK_ACTIONS.map((action) => {
                      const Icon = ACTION_ICONS[action.id] || Sparkles
                      return (
                        <button
                          key={action.id}
                          type="button"
                          onClick={() => handleQuickAction(action.id)}
                          className="flex flex-col items-start gap-1 rounded-xl border border-slate-200 bg-white p-2.5 text-left shadow-sm transition hover:border-red-300 hover:bg-red-50/50 active:scale-[0.98]"
                        >
                          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-50 text-red-600">
                            <Icon size={15} />
                          </div>
                          <span className="text-xs font-bold leading-snug text-slate-900">
                            {lang === 'ta' ? action.ta : action.en}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {lang === 'ta' ? action.descTa : action.descEn}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}

                {/* Dynamic Suggested Action Chips (only on latest bot message when no modal flow is active) */}
                {m.role === 'bot' &&
                  idx === lastBotIndex &&
                  !loading &&
                  !activeFlow &&
                  Array.isArray(m.suggestions) &&
                  m.suggestions.length > 0 && (
                    <div className="ml-9 flex flex-wrap gap-1.5">
                      {m.suggestions.slice(0, 4).map((suggestion, sIdx) => (
                        <button
                          key={sIdx}
                          type="button"
                          onClick={() => handleSendText(suggestion)}
                          className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-white px-3 py-1 text-xs font-medium text-red-700 shadow-sm transition hover:border-red-400 hover:bg-red-50"
                        >
                          <Sparkles size={11} />
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  )}
              </div>
            ))}

            {/* ── Flow A: Donation Eligibility Screening Card ── */}
            {activeFlow === 'eligibility' && (
              <form
                onSubmit={submitEligibility}
                className="ml-9 space-y-2.5 rounded-2xl border border-red-200 bg-white p-3.5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">
                    {tr('Eligibility Screening (Educational)', 'தகுதிச் சரிபார்ப்பு (கல்வி வழிகாட்டி)')}
                  </span>
                  <button type="button" onClick={() => setActiveFlow(null)} className="text-slate-400 hover:text-slate-600">
                    <X size={14} />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="1"
                    max="120"
                    placeholder={tr('Age (years)', 'வயது')}
                    value={eligForm.age}
                    onChange={(e) => setEligForm((f) => ({ ...f, age: e.target.value }))}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-red-500"
                    required
                  />
                  <input
                    type="number"
                    min="10"
                    max="300"
                    placeholder={tr('Weight (kg)', 'எடை (கிலோ)')}
                    value={eligForm.weightKg}
                    onChange={(e) => setEligForm((f) => ({ ...f, weightKg: e.target.value }))}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-red-500"
                    required
                  />
                </div>
                <select
                  value={eligForm.daysSinceLastDonation}
                  onChange={(e) => setEligForm((f) => ({ ...f, daysSinceLastDonation: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-red-500"
                >
                  <option value="never">{tr('Never donated before', 'இதற்கு முன் தானம் செய்ததில்லை')}</option>
                  <option value="45">{tr('Donated less than 90 days ago', '90 நாட்களுக்குள் தானம் செய்தேன்')}</option>
                  <option value="120">{tr('Donated 90+ days ago', '90 நாட்களுக்கு முன் தானம் செய்தேன்')}</option>
                </select>
                <label className="flex items-start gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={eligForm.hasHealthRisk}
                    onChange={(e) => setEligForm((f) => ({ ...f, hasHealthRisk: e.target.checked }))}
                    className="mt-0.5 accent-red-600"
                  />
                  <span>
                    {tr(
                      'Recent fever, infection, surgery, pregnancy, or tattoo/piercing (<6 months)',
                      'சமீபத்திய காய்ச்சல், தொற்று, அறுவை சிகிச்சை, கர்ப்பம் அல்லது பச்சை குத்தல் (<6 மாதம்)',
                    )}
                  </span>
                </label>
                {eligError && <p className="text-xs text-red-600">{eligError}</p>}
                <button
                  type="submit"
                  className="w-full rounded-xl bg-red-600 py-2 text-xs font-semibold text-white transition hover:bg-red-700"
                >
                  {tr('Check Educational Guidance', 'வழிகாட்டுதலைப் பார்')}
                </button>
              </form>
            )}

            {/* ── Flow B: How to Use B Connect Guide Card ── */}
            {activeFlow === 'guide' && (
              <div className="ml-9 space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">
                    {tr('B Connect Guides', 'B Connect வழிகாட்டிகள்')}
                  </span>
                  <button type="button" onClick={() => setActiveFlow(null)} className="text-slate-400 hover:text-slate-600">
                    <X size={14} />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(HOW_TO_TOPICS).map(([key, item]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setGuideTopic(key)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                        guideTopic === key
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {lang === 'ta' ? item.titleTa : item.titleEn}
                    </button>
                  ))}
                </div>
                {HOW_TO_TOPICS[guideTopic] && (
                  <div className="rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                    <p className="font-bold text-slate-900">
                      {lang === 'ta' ? HOW_TO_TOPICS[guideTopic].titleTa : HOW_TO_TOPICS[guideTopic].titleEn}
                    </p>
                    <p className="mt-1">
                      {lang === 'ta' ? HOW_TO_TOPICS[guideTopic].bodyTa : HOW_TO_TOPICS[guideTopic].bodyEn}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate(HOW_TO_TOPICS[guideTopic].route)}
                      className="mt-2 inline-flex items-center gap-1 font-semibold text-red-600 hover:underline"
                    >
                      {lang === 'ta' ? HOW_TO_TOPICS[guideTopic].ctaTa : HOW_TO_TOPICS[guideTopic].ctaEn}
                      <ExternalLink size={12} />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* ── Flow C: Emergency Blood Request Card ── */}
            {activeFlow === 'emergency' && (
              <div className="ml-9 space-y-2.5 rounded-2xl border border-red-200 bg-white p-3.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-red-700">
                    <AlertTriangle size={14} />
                    {tr('Emergency Blood Request', 'அவசர இரத்தக் கோரிக்கை')}
                  </span>
                  <button type="button" onClick={() => setActiveFlow(null)} className="text-slate-400 hover:text-slate-600">
                    <X size={14} />
                  </button>
                </div>

                {emStep === 'form' ? (
                  <form onSubmit={handleEmergencyReview} className="space-y-2">
                    <div className="grid grid-cols-4 gap-1">
                      {BLOOD_GROUPS.map((bg) => (
                        <button
                          key={bg}
                          type="button"
                          onClick={() => setEmForm((f) => ({ ...f, bloodGroup: bg }))}
                          className={`rounded-lg border py-1 text-xs font-bold transition ${
                            emForm.bloodGroup === bg
                              ? 'border-red-600 bg-red-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-red-300'
                          }`}
                        >
                          {bg}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      placeholder={tr('City or district (e.g. Chennai)', 'நகரம் / மாவட்டம்')}
                      value={emForm.city}
                      onChange={(e) => setEmForm((f) => ({ ...f, city: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-red-500"
                      required
                    />
                    <input
                      type="text"
                      placeholder={tr('Hospital name', 'மருத்துவமனை பெயர்')}
                      value={emForm.hospitalName}
                      onChange={(e) => setEmForm((f) => ({ ...f, hospitalName: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-red-500"
                      required
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min="1"
                        max="10"
                        placeholder={tr('Units (1-10)', 'யூனிட்கள்')}
                        value={emForm.units}
                        onChange={(e) => setEmForm((f) => ({ ...f, units: e.target.value }))}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-red-500"
                        required
                      />
                      <select
                        value={emForm.urgency}
                        onChange={(e) => setEmForm((f) => ({ ...f, urgency: e.target.value }))}
                        className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs outline-none focus:border-red-500"
                      >
                        {URGENCY_OPTIONS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="tel"
                      placeholder={tr('Contact phone (+919876543210)', 'தொலைபேசி எண் (+91...)')}
                      value={emForm.contactInfo}
                      onChange={(e) => setEmForm((f) => ({ ...f, contactInfo: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-red-500"
                      required
                    />
                    <input
                      type="text"
                      placeholder={tr('Verification note (ward / patient case ID)', 'சரிபார்ப்பு விவரம் (வார்டு / நோயாளி குறிப்பு)')}
                      value={emForm.verificationNote}
                      onChange={(e) => setEmForm((f) => ({ ...f, verificationNote: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-red-500"
                      required
                    />
                    {emError && <p className="text-xs text-red-600">{emError}</p>}
                    <button
                      type="submit"
                      className="w-full rounded-xl bg-red-600 py-2 text-xs font-semibold text-white transition hover:bg-red-700"
                    >
                      {tr('Review Summary', 'சுருக்கத்தைச் சரிபார்')}
                    </button>
                  </form>
                ) : (
                  <div className="space-y-2 text-xs">
                    <div className="rounded-xl bg-slate-50 p-2.5 text-slate-700">
                      <p><strong>{tr('Blood group:', 'இரத்த வகை:')}</strong> {emForm.bloodGroup}</p>
                      <p><strong>{tr('City:', 'நகரம்:')}</strong> {emForm.city}</p>
                      <p><strong>{tr('Hospital:', 'மருத்துவமனை:')}</strong> {emForm.hospitalName}</p>
                      <p><strong>{tr('Units:', 'யூனிட்கள்:')}</strong> {emForm.units}</p>
                      <p><strong>{tr('Urgency:', 'அவசரம்:')}</strong> {emForm.urgency}</p>
                      <p><strong>{tr('Contact:', 'தொடர்பு:')}</strong> {emForm.contactInfo}</p>
                      <p><strong>{tr('Verification:', 'சரிபார்ப்பு:')}</strong> {emForm.verificationNote}</p>
                    </div>
                    <p className="flex items-center gap-1 text-[11px] text-slate-500">
                      <ShieldCheck size={13} className="text-emerald-600" />
                      {tr('Donor contacts stay private until a donor accepts.', 'தானியர் ஏற்கும் வரை தொடர்பு விவரம் பாதுகாக்கப்படும்.')}
                    </p>
                    {emError && <p className="text-xs text-red-600">{emError}</p>}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEmStep('form')}
                        className="flex-1 rounded-xl border border-slate-300 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {tr('Edit', 'திருத்து')}
                      </button>
                      <button
                        type="button"
                        disabled={emSubmitting}
                        onClick={handleEmergencyConfirm}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-red-600 py-2 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        <CheckCircle2 size={13} />
                        {emSubmitting ? tr('Sending…', 'அனுப்புகிறது…') : tr('Confirm & Send', 'உறுதிசெய்து அனுப்பு')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── Flow D: Nearby Blood Banks Card ── */}
            {activeFlow === 'bloodbanks' && (
              <div className="ml-9 space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Building2 size={14} className="text-red-600" />
                    {tr('Verified Blood Banks', 'சரிபார்க்கப்பட்ட இரத்த வங்கிகள்')}
                  </span>
                  <button type="button" onClick={() => setActiveFlow(null)} className="text-slate-400 hover:text-slate-600">
                    <X size={14} />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={bankLoading}
                  onClick={searchBanksByGps}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                >
                  <Compass size={14} />
                  {bankLoading ? tr('Detecting location…', 'இருப்பிடத்தைக் கண்டறிகிறது…') : tr('Use Current Location (GPS)', 'தற்போதைய இருப்பிடத்தைப் பயன்படுத்து')}
                </button>

                <form onSubmit={searchBanksByText} className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder={tr('City, district or 6-digit PIN', 'நகரம், மாவட்டம் அல்லது PIN')}
                    value={bankQuery}
                    onChange={(e) => setBankQuery(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-red-500"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    {tr('Find', 'தேடு')}
                  </button>
                </form>

                {bankError && <p className="text-xs text-red-600">{bankError}</p>}

                {bankResults && (
                  <div className="space-y-2">
                    {bankResults.banks.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        {tr('No verified blood banks found for that location.', 'அந்த இடத்திற்கு சரிபார்க்கப்பட்ட இரத்த வங்கிகள் கிடைக்கவில்லை.')}
                      </p>
                    ) : (
                      bankResults.banks.map((bank) => (
                        <div key={bank.id} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-bold text-slate-900">{bank.name}</p>
                            {bank.distanceKm != null && (
                              <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                                {bank.distanceKm.toFixed(1)} km
                              </span>
                            )}
                          </div>
                          <p className="mt-1 flex items-start gap-1 text-slate-600">
                            <MapPin size={12} className="mt-0.5 shrink-0 text-slate-400" />
                            <span>{bank.address}</span>
                          </p>
                          {bank.contact && (
                            <p className="mt-1 flex items-center gap-1 text-slate-700">
                              <Phone size={12} className="text-emerald-600" />
                              <a href={`tel:${bank.contact}`} className="font-semibold hover:underline">
                                {bank.contact}
                              </a>
                            </p>
                          )}
                          <p className="mt-1 text-[11px] text-slate-500">
                            {bank.stockVerifiedAt
                              ? `${tr('Available stock:', 'இருப்பு:')} ${bank.stock}`
                              : tr('Stock: Not recently verified — call blood bank directly', 'இருப்பு: சமீபத்தில் சரிபார்க்கப்படவில்லை — நேரடியாக அழைக்கவும்')}
                          </p>
                          <div className="mt-2 flex gap-3">
                            <a
                              href={bank.directionsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-red-600 hover:underline"
                            >
                              <Navigation size={11} />
                              {tr('Directions', 'வழி')}
                            </a>
                            <a
                              href={bank.mapUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:underline"
                            >
                              <ExternalLink size={11} />
                              {tr('Map', 'வரைபடம்')}
                            </a>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {loading && <TypingDots />}
            <div ref={bottomRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleSendText()
            }}
            className="flex shrink-0 items-center gap-2 border-t border-slate-200 bg-white p-3"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={tr('Ask in English or தமிழ்…', 'தமிழ் அல்லது ஆங்கிலத்தில் கேளுங்கள்…')}
              maxLength={800}
              disabled={loading}
              className="flex-1 rounded-full border border-slate-300 bg-slate-50 px-4 py-2 text-sm text-slate-900 outline-none transition focus:border-red-500 focus:bg-white focus:ring-2 focus:ring-red-100 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label={tr('Send message', 'செய்தி அனுப்பு')}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-600 text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send size={16} />
            </button>
          </form>
        </section>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? tr('Close AI Assistant', 'AI உதவியாளரை மூடு') : tr('Open B Connect AI Assistant', 'B Connect AI உதவியாளரைத் திற')}
        className="relative flex h-14 w-14 items-center justify-center rounded-full bg-red-600 text-white shadow-xl transition hover:scale-105 hover:bg-red-700 active:scale-95"
      >
        {open ? <X size={22} /> : <MessageCircle size={22} />}
        {!open && <span className="absolute inset-0 animate-ping rounded-full bg-red-600 opacity-20" />}
      </button>
    </div>
  )
}
