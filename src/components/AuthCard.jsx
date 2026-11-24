/**
 * Shared frame for authentication pages: a paper card with the pointillist
 * artwork beside the form, on a calm, softly blended neutral background
 * (no blurred copy of the artwork, by the owner's choice).
 * On mobile (<768px) the card is form only.
 * Short windows (most Windows laptops) get tighter spacing via `short:`.
 */

import '@fontsource-variable/source-serif-4/wght.css'

import loginAvif1x from '../assets/auth/login-560w.avif'
import loginAvif2x from '../assets/auth/login-1120w.avif'
import loginWebp1x from '../assets/auth/login-560w.webp'
import loginWebp2x from '../assets/auth/login-1120w.webp'

import registerAvif1x from '../assets/auth/register-560w.avif'
import registerAvif2x from '../assets/auth/register-1120w.avif'
import registerWebp1x from '../assets/auth/register-560w.webp'
import registerWebp2x from '../assets/auth/register-1120w.webp'

import recoveryAvif1x from '../assets/auth/recovery-560w.avif'
import recoveryAvif2x from '../assets/auth/recovery-1120w.avif'
import recoveryWebp1x from '../assets/auth/recovery-560w.webp'
import recoveryWebp2x from '../assets/auth/recovery-1120w.webp'

const ART_MAP = {
  login: {
    avif1x: loginAvif1x,
    avif2x: loginAvif2x,
    webp1x: loginWebp1x,
    webp2x: loginWebp2x,
  },
  register: {
    avif1x: registerAvif1x,
    avif2x: registerAvif2x,
    webp1x: registerWebp1x,
    webp2x: registerWebp2x,
  },
  recovery: {
    avif1x: recoveryAvif1x,
    avif2x: recoveryAvif2x,
    webp1x: recoveryWebp1x,
    webp2x: recoveryWebp2x,
  },
}

export default function AuthCard({ children, art = 'login' }) {
  const artData = ART_MAP[art] || ART_MAP.login

  return (
    // Always English: the pages using this card are wrapped in <EnglishOnly>.
    <div lang="en" className="relative min-h-screen overflow-hidden bg-[#E3E1DD] font-sans">
      {/* A soft neutral blend: a light glow behind the card fading to a
          gentle edge, so the card and its artwork are the only colour. */}
      <div
        className="fixed inset-0 bg-[radial-gradient(ellipse_75%_65%_at_50%_45%,#F4F2EE_0%,#E8E6E2_55%,#D9D7D2_100%)]"
        aria-hidden="true"
      />

      <main id="main-content" className="relative flex min-h-screen items-center justify-center px-3 py-3 sm:px-8 sm:py-6 short:py-2">
        <div className="grid w-full max-w-[440px] gap-2.5 rounded-[28px] bg-paper p-2.5 shadow-[0_28px_70px_-24px_rgba(51,65,85,0.35),0_2px_6px_rgba(51,65,85,0.06)] md:max-w-[1040px] md:grid-cols-2">
          <div className="relative hidden overflow-hidden rounded-[20px] md:block">
            <picture className="absolute inset-0 h-full w-full">
              <source
                media="(min-width: 768px)"
                type="image/avif"
                srcSet={`${artData.avif1x} 1x, ${artData.avif2x} 2x`}
              />
              <source
                media="(min-width: 768px)"
                type="image/webp"
                srcSet={`${artData.webp1x} 1x, ${artData.webp2x} 2x`}
              />
              <source
                media="(max-width: 767px)"
                srcSet="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
              />
              <img
                src={artData.webp1x}
                alt=""
                aria-hidden="true"
                width="560"
                height="700"
                decoding="async"
                fetchPriority={art === 'login' ? 'high' : 'auto'}
                className="h-full w-full object-cover rounded-[20px]"
              />
            </picture>
          </div>
          <section className="relative flex flex-col px-3.5 pb-3 pt-3 sm:px-6 md:px-10 md:py-6 short:md:py-4">
            {children}
          </section>
        </div>
      </main>
    </div>
  )
}
