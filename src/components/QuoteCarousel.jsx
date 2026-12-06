import { useEffect, useRef, useState } from 'react'
import { Pause, Play, Quote } from 'lucide-react'
import { QUOTES } from '../data/quotes.js'
import { useT } from '../lib/i18n.js'

const ROTATE_MS = 6000
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function prefersReducedMotion() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.(REDUCED_MOTION).matches)
}

export default function QuoteCarousel() {
  const t = useT()
  const [index, setIndex] = useState(0)
  // Moving content needs a way to stop it that works on touch screens too
  // (WCAG 2.2.2), so the visible Pause button is the main control. Hovering or
  // focusing a quote control also holds it still while it is being read.
  const [userPaused, setUserPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion)
  const toggleRef = useRef(null)

  useEffect(() => {
    const query = typeof window === 'undefined' ? null : window.matchMedia?.(REDUCED_MOTION)
    if (!query?.addEventListener) return undefined
    const update = () => setReducedMotion(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  const rotating = !reducedMotion && !userPaused && !hovered && !focused

  useEffect(() => {
    if (!rotating) return undefined
    const timer = setInterval(() => setIndex((i) => (i + 1) % QUOTES.length), ROTATE_MS)
    return () => clearInterval(timer)
  }, [rotating])

  const quote = QUOTES[index]

  return (
    <section
      aria-roledescription={t('carousel')}
      aria-label={t('Words on giving blood')}
      className="mx-auto max-w-3xl rounded-2xl bg-strip px-6 py-6 text-center text-white sm:px-10"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      // Focus on the Pause/Play button itself does not hold the quotes, or
      // pressing Play would appear to do nothing until focus moved away.
      onFocus={(event) => setFocused(event.target !== toggleRef.current)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) }}
    >
      <Quote size={22} className="mx-auto text-red-300" aria-hidden="true" />
      <figure className="mt-2 min-h-[5.5rem]" aria-live="off">
        <blockquote>
          <p lang="ta" className="font-tamil text-lg font-semibold leading-relaxed sm:text-xl">{quote.ta}</p>
          <p className="mt-1 text-sm text-slate-200">{quote.en}</p>
        </blockquote>
      </figure>
      <div className="mt-2 flex items-center justify-center gap-1">
        {/* With reduced motion the quotes never move, so there is nothing to pause. */}
        {!reducedMotion ? (
          <button
            ref={toggleRef}
            type="button"
            onClick={() => setUserPaused((current) => !current)}
            aria-label={userPaused ? t('Play quotes') : t('Pause quotes')}
            className="flex h-11 w-11 items-center justify-center rounded-full text-white/90 transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {userPaused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
          </button>
        ) : null}
        <div className="flex" role="group" aria-label={t('Choose a quote')}>
          {QUOTES.map((item, i) => (
            <button
              key={item.en}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={t('Quote {number} of {total}', { number: i + 1, total: QUOTES.length })}
              aria-current={i === index ? 'true' : undefined}
              className="flex h-11 w-11 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span className={`block h-2 rounded-full transition-all ${i === index ? 'w-5 bg-red-300' : 'w-2 bg-white/40'}`} aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
