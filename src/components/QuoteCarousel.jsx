import { useEffect, useState } from 'react'
import { Quote } from 'lucide-react'
import { QUOTES } from '../data/quotes.js'
import { useT } from '../lib/i18n.js'


const ROTATE_MS = 6000

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

export default function QuoteCarousel() {
  const t = useT()
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused || prefersReducedMotion()) return undefined
    const timer = setInterval(() => setIndex((i) => (i + 1) % QUOTES.length), ROTATE_MS)
    return () => clearInterval(timer)
  }, [paused])

  const quote = QUOTES[index]

  return (
    <section
      aria-roledescription={t('carousel')}
      aria-label={t('Words on giving blood')}
      className="mx-auto max-w-3xl rounded-2xl bg-strip px-6 py-6 text-center text-white sm:px-10"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Quote size={22} className="mx-auto text-red-300" aria-hidden="true" />
      <figure className="mt-2 min-h-[5.5rem]" aria-live="off">
        <blockquote>
          <p lang="ta" className="font-tamil text-lg font-semibold leading-relaxed sm:text-xl">{quote.ta}</p>
          <p className="mt-1 text-sm text-slate-200">{quote.en}</p>
        </blockquote>
      </figure>
      <div className="mt-3 flex justify-center gap-1" role="group" aria-label={t('Choose a quote')}>
        {QUOTES.map((item, i) => (
          <button
            key={item.en}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={t('Quote {number} of {total}', { number: i + 1, total: QUOTES.length })}
            aria-current={i === index ? 'true' : undefined}
            className="flex h-6 w-6 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span className={`block h-2 rounded-full transition-all ${i === index ? 'w-5 bg-red-300' : 'w-2 bg-white/40'}`} aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  )
}
