import { useEffect, useRef, useState } from 'react'
import { captchaEnabled, captchaSiteKey, loadTurnstile } from '../lib/captcha.js'
import { useT } from '../lib/i18n.js'

// The Turnstile check. "interaction-only" keeps it invisible for most people,
// so the sign-in card still fits the screen; it appears only when Cloudflare
// needs a click. Each token works once: bump `resetKey` after every submit.
export default function CaptchaField({ onToken, resetKey = 0 }) {
  const t = useT()
  const box = useRef(null)
  const widget = useRef(null)
  const tokenHandler = useRef(onToken)
  const [failed, setFailed] = useState(false)

  useEffect(() => { tokenHandler.current = onToken }, [onToken])

  useEffect(() => {
    if (!captchaEnabled) return undefined
    let cancelled = false
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !box.current) return
        widget.current = turnstile.render(box.current, {
          sitekey: captchaSiteKey,
          appearance: 'interaction-only',
          size: 'flexible',
          theme: 'light',
          callback: (token) => tokenHandler.current(token),
          'expired-callback': () => tokenHandler.current(''),
          'error-callback': () => tokenHandler.current(''),
        })
      })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => {
      cancelled = true
      if (widget.current !== null && window.turnstile) window.turnstile.remove(widget.current)
      widget.current = null
    }
  }, [])

  useEffect(() => {
    if (resetKey && widget.current !== null && window.turnstile) {
      tokenHandler.current('')
      window.turnstile.reset(widget.current)
    }
  }, [resetKey])

  if (!captchaEnabled) return null
  return (
    <div>
      <div ref={box} />
      {failed ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-800">
          {t('The security check could not load. Check your connection or turn off content blockers for this site, then reload.')}
        </p>
      ) : null}
    </div>
  )
}
