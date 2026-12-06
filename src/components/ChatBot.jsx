/**
 * B Connect Assist — launcher.
 * Only this button is in the main bundle; the panel (content, request
 * sending, blood-bank data) is downloaded the first time it is opened.
 */
import { lazy, Suspense, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { MessageCircle, X } from 'lucide-react'
import { AuthContext } from '../lib/auth.js'
import { useT } from '../lib/i18n.js'
import { safeStorage } from '../lib/utils.js'
import { useForgetChatOnSignOut } from '../lib/useChatHistory.js'

const PANEL_ID = 'bconnect-assistant-panel'
// The previous version kept every account's chat under one shared key.
const LEGACY_CHAT_KEY = 'bconnect_ai_chat_v2'

// Where the launcher would cover a page's own sticky action bar. Chat
// composer: phones only. "Request selected donors" spans the full width
// until the page gets its side column at lg, so it stays hidden until then.
function launcherVisibility(pathname) {
  if (pathname.startsWith('/request-blood')) return 'hidden lg:flex'
  if (pathname.startsWith('/messages/')) return 'hidden md:flex'
  return 'flex'
}

function PanelUnavailable({ id, open, onClose }) {
  const t = useT()
  if (!open) return null
  return (
    <div id={id} role="alert" className="w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-800 shadow-2xl sm:w-[380px]">
      <p>{t('B Connect Assist could not load. Please refresh the page. If a life is at risk, call 112 or 108.')}</p>
      <button type="button" onClick={onClose} className="mt-3 min-h-11 rounded-xl border border-slate-300 px-4 font-semibold hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600">
        {t('Close')}
      </button>
    </div>
  )
}

// A failed download (offline, or an old build after a deployment) shows a
// short notice instead of crashing the page around it.
const ChatPanel = lazy(() =>
  import('./chat/ChatPanel.jsx').catch(() => ({ default: PanelUnavailable })),
)

export default function ChatBot() {
  const t = useT()
  const { user } = useContext(AuthContext) || {}
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const launcherRef = useRef(null)

  useForgetChatOnSignOut(user?.id)

  useEffect(() => {
    safeStorage.remove(LEGACY_CHAT_KEY)
  }, [])

  const toggle = () => {
    setLoaded(true)
    setOpen((prev) => !prev)
  }

  const close = useCallback(() => {
    setOpen(false)
    launcherRef.current?.focus()
  }, [])

  return (
    // Above the mobile bottom nav (PageShell: 3.5rem + safe-area padding), in the corner on md+.
    <div className={`fixed bottom-[calc(4.25rem+max(1rem,env(safe-area-inset-bottom)))] right-4 z-50 flex-col items-end gap-3 md:bottom-6 md:right-6 ${launcherVisibility(pathname)}`}>
      {loaded && (
        <Suspense fallback={null}>
          <ChatPanel id={PANEL_ID} open={open} onClose={close} />
        </Suspense>
      )}

      <button
        ref={launcherRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={loaded ? PANEL_ID : undefined}
        aria-label={open ? t('Close B Connect Assist') : t('Open B Connect Assist')}
        className="relative flex h-14 w-14 items-center justify-center rounded-full bg-red-600 text-white shadow-xl transition hover:scale-105 hover:bg-red-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-red-300 active:scale-95"
      >
        {/* No pulsing ring: a constantly blinking button distracts (owner's request). */}
        {open ? <X size={22} aria-hidden="true" /> : <MessageCircle size={22} aria-hidden="true" />}
      </button>
    </div>
  )
}
