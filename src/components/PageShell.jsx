/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
import { useContext, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { AuthContext } from '../lib/auth'
import { Bell, ChevronDown, Home, LayoutDashboard, LifeBuoy, LogOut, MapPin, Phone, PlusCircle, Search, Settings, User } from 'lucide-react'
import BrandLogo from './BrandLogo'
import ConnectionStatus from './ConnectionStatus.jsx'
import LanguageSwitch from './LanguageSwitch.jsx'
import { useT } from '../lib/i18n.js'

// Kept deliberately short: requests live in the Dashboard, help lives in the
// account menu / Settings, and partner links live in the footer.
const primaryLinks = [
  { to: '/', label: 'Home', end: true },
  { to: '/find-blood', label: 'Find blood' },
  { to: '/request-blood', label: 'Request blood' },
]
const memberLinks = [
  { to: '/dashboard', label: 'Dashboard' },
]

const mobileNavItems = [
  { label: 'Home', path: '/', icon: Home },
  { label: 'Find blood', path: '/find-blood', icon: Search },
  { label: 'Request', path: '/request-blood', icon: PlusCircle, isEmergency: true },
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Account', path: '/profile', icon: User },
]

const navLinkClass = ({ isActive }) =>
  `relative inline-flex h-11 items-center whitespace-nowrap px-1 text-sm transition ${isActive
    ? 'font-semibold text-slate-900 after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-t after:bg-red-400'
    : 'font-medium text-slate-600 hover:text-slate-900'}`

function useDismiss(open, setOpen, ref) {
  useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (event.type === 'keydown' && event.key !== 'Escape') return
      if (event.type === 'mousedown' && ref.current?.contains(event.target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open, setOpen, ref])
}

export default function PageShell({ children }) {
  const { user, profile, signOut, locationInfo, openLocationModal, disableLocation, notifications } = useContext(AuthContext)
  const signedIn = Boolean(user || profile)
  const unreadCount = notifications ? notifications.filter((n) => n.status === 'unread').length : 0
  const location = useLocation()
  const t = useT()
  const [showLocationMenu, setShowLocationMenu] = useState(false)
  const [showAccountMenu, setShowAccountMenu] = useState(false)
  const locationRef = useRef(null)
  const accountRef = useRef(null)
  useDismiss(showLocationMenu, setShowLocationMenu, locationRef)
  useDismiss(showAccountMenu, setShowAccountMenu, accountRef)

  useEffect(() => {
    setShowAccountMenu(false)
    setShowLocationMenu(false)
  }, [location.pathname])

  const navLinks = [...primaryLinks, ...(signedIn ? memberLinks : [])]
  const initial = profile?.full_name?.charAt(0)?.toUpperCase() || 'U'

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-red-700 focus:shadow-lg">
        {t('Skip to main content')}
      </a>
      <ConnectionStatus />

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        {/* Phones get a shorter header (56px, smaller logo); laptops keep 64px. */}
        <div className="mx-auto flex h-14 max-w-site items-center gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 sm:gap-2.5">
            <span className="[--logo:32px] sm:[--logo:36px]"><BrandLogo size="var(--logo)" showText={false} decorative /></span>
            <span className="leading-tight">
              <span className="block text-base font-extrabold tracking-tight text-slate-900 sm:text-lg"><span className="text-red-600">B</span> Connect</span>
              <span lang="en" className="hidden text-[11px] font-medium text-slate-600 sm:block">Blood donation, coordinated</span>
            </span>
          </Link>

          {/* The city picker stays in English in every language, by the owner's choice. */}
          <div lang="en" className="relative ml-1 sm:ml-4" ref={locationRef}>
            <button
              type="button"
              data-location-trigger
              aria-expanded={showLocationMenu}
              aria-controls="location-menu"
              onClick={() => setShowLocationMenu((current) => !current)}
              className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <MapPin size={18} className="text-red-400" aria-hidden="true" />
              {/* Icon-only on phones so the header fits a 360px screen. */}
              <span className="sr-only sm:not-sr-only sm:max-w-[10rem] sm:truncate"><span className="sr-only">City: </span>{locationInfo?.city || 'Select city'}</span>
              <ChevronDown size={14} className="hidden text-slate-500 sm:block" aria-hidden="true" />
            </button>
            {showLocationMenu && (
              <div id="location-menu" className="absolute left-0 z-50 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-4 shadow-lift">
                <p className="text-sm font-semibold text-slate-900">Your city</p>
                <p className="mt-1 text-xs leading-5 text-slate-600">Used to show nearby donors first. Only the city name is kept, on this device.</p>
                <button
                  type="button"
                  onClick={() => { setShowLocationMenu(false); openLocationModal() }}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700"
                >
                  <MapPin size={15} aria-hidden="true" /> {locationInfo?.city ? 'Update my city' : 'Detect my city'}
                </button>
                {locationInfo?.city ? (
                  <button
                    type="button"
                    onClick={() => { disableLocation(); setShowLocationMenu(false) }}
                    className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    Forget my city
                  </button>
                ) : null}
              </div>
            )}
          </div>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-3">
            <LanguageSwitch compact />
            <Link to="/request-blood" className="hidden items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 md:inline-flex">
              <PlusCircle size={16} aria-hidden="true" /> {t('Request blood')}
            </Link>

            {signedIn ? (
              <>
                <Link
                  to="/notifications"
                  aria-label={unreadCount ? t('Notifications, {count} unread', { count: unreadCount }) : t('Notifications')}
                  className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
                >
                  <Bell size={21} aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span aria-hidden="true" className="absolute right-0.5 top-0.5 min-w-[18px] rounded-full border-2 border-white bg-red-600 px-1 text-center text-[10px] font-bold leading-[14px] text-white">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </Link>
                <div className="relative" ref={accountRef}>
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={showAccountMenu}
                    onClick={() => setShowAccountMenu((current) => !current)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg pl-1 pr-2 transition hover:bg-slate-50"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-red-600 text-sm font-bold text-white" aria-hidden="true">{initial}</span>
                    <span className="sr-only">{t('Account menu')}</span>
                    <ChevronDown size={14} className="hidden text-slate-500 sm:block" aria-hidden="true" />
                  </button>
                  {showAccountMenu && (
                    <div role="menu" className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lift">
                      <div className="border-b border-slate-100 px-4 py-3">
                        <p className="truncate text-sm font-semibold text-slate-900">{profile?.full_name || t('Your account')}</p>
                        {profile?.email ? <p className="truncate text-xs text-slate-600">{profile.email}</p> : null}
                      </div>
                      {/* Dashboard is in the main navigation and notifications are on the bell. */}
                      <MenuLink to="/profile" icon={User}>{t('Profile & availability')}</MenuLink>
                      <MenuLink to="/settings" icon={Settings}>{t('Settings')}</MenuLink>
                      <MenuLink to="/settings#help" icon={LifeBuoy}>{t('Help & safety')}</MenuLink>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => { setShowAccountMenu(false); signOut().catch((error) => console.warn('Sign-out failed:', error)) }}
                        className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-2.5 text-left text-sm font-medium text-red-700 hover:bg-red-50"
                      >
                        <LogOut size={16} aria-hidden="true" /> {t('Log out')}
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              // On phones the bottom bar already has "Sign in", and the header must fit 360px.
              <Link to="/login" className="hidden rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 sm:inline-block">
                {t('Sign in')}
              </Link>
            )}
          </div>
        </div>

        <nav aria-label={t('Main')} className="hidden border-t border-slate-200 bg-slate-50 md:block">
          <div className="mx-auto flex max-w-site items-center gap-7 overflow-x-auto px-6">
            {navLinks.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} className={navLinkClass}>{t(link.label)}</NavLink>
            ))}
          </div>
        </nav>
      </header>

      <div className="bg-strip text-white">
        <div className="mx-auto flex max-w-site flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-1.5 text-xs sm:justify-between sm:px-6 sm:py-2 sm:text-sm">
          {/* On phones only the two numbers show, so the strip stays one line. */}
          <p className="hidden font-medium sm:block">{t("Medical emergency? Don't wait for this site.")}</p>
          <p className="flex items-center gap-4">
            <a href="tel:112" className="inline-flex items-center gap-1.5 font-semibold underline-offset-4 hover:underline"><Phone size={14} aria-hidden="true" /> {t('Emergency')} 112</a>
            <a href="tel:108" className="inline-flex items-center gap-1.5 font-semibold underline-offset-4 hover:underline"><Phone size={14} aria-hidden="true" /> {t('Ambulance')} 108</a>
          </p>
        </div>
      </div>

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-site flex-1 space-y-6 px-4 pb-24 pt-5 sm:pt-6 focus:outline-none sm:px-6 md:pb-12">
        {children}
      </main>

      {/* Compact footer: the main pages are already in the header, so only
          help, partner and policy links live here. */}
      {/* The footer stays in English in every language, by the owner's choice. */}
      <footer lang="en" className="bg-footer pb-20 text-footer-text md:pb-0">
        <div className="mx-auto flex max-w-site flex-col items-center gap-3 px-4 py-5 text-center text-xs sm:gap-2 sm:px-6 sm:py-4 sm:text-sm md:flex-row md:justify-between md:py-5 md:text-left">
          {/* Phones: brand, then the note, then the links in a tidy grid. */}
          <p>
            <span className="block text-sm font-extrabold text-white sm:inline sm:text-[length:inherit]"><span className="text-red-300">B</span> Connect</span>
            <span className="mx-2 hidden sm:inline" aria-hidden="true">·</span>
            <span className="mt-1 block sm:mt-0 sm:inline">Not an emergency service. In an emergency, call <a href="tel:112" className="font-semibold text-white hover:underline">112</a>.</span>
          </p>
          <nav aria-label="Footer" className="w-full border-t border-white/10 pt-3 sm:w-auto sm:border-0 sm:pt-0">
            <ul className="mx-auto grid max-w-xs grid-cols-2 gap-x-4 gap-y-1 sm:flex sm:max-w-none sm:flex-wrap sm:justify-center sm:gap-x-5 sm:gap-y-0">
              {[['/safety', 'Help & safety'], ['/partner-apply', 'Become a partner'], ['/coordinator', 'For hospitals'], ['/privacy', 'Privacy'], ['/terms', 'Terms']].map(([to, label]) => (
                <li key={to}><Link to={to} className="inline-block py-1.5 transition hover:text-white sm:py-1">{label}</Link></li>
              ))}
            </ul>
          </nav>
        </div>
      </footer>

      <nav aria-label={t('Mobile')} className="pb-safe fixed bottom-0 left-0 right-0 z-50 border-t border-slate-200 bg-white px-1 pt-1.5 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] md:hidden">
        <div className="mx-auto flex max-w-md items-end justify-around">
          {mobileNavItems.map((item) => {
            const Icon = item.icon
            const path = (item.path === '/profile' || item.path === '/dashboard') && !signedIn ? '/login' : item.path
            const active = item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path)
            if (item.isEmergency) {
              return (
                <Link key={item.path} to={path} aria-current={active ? 'page' : undefined} className="-mt-5 flex min-w-[60px] flex-1 flex-col items-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-600 text-white shadow-lift ring-4 ring-white" aria-hidden="true">
                    <PlusCircle size={24} />
                  </span>
                  <span className="sr-only">{t(item.label)}</span>
                </Link>
              )
            }
            return (
              <Link
                key={item.path}
                to={path}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-[48px] min-w-[60px] flex-1 flex-col items-center justify-center rounded-lg px-2 ${active ? 'text-red-700' : 'text-slate-600'}`}
              >
                <Icon size={23} strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
                {/* Icons only on the bar; the name is still read out by screen readers. */}
                <span className="sr-only">{item.path === '/profile' && !signedIn ? t('Sign in') : t(item.label)}</span>
                {active ? <span aria-hidden="true" className="absolute bottom-1 h-1 w-1 rounded-full bg-red-600" /> : null}
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}

function MenuLink(props) {
  const { to, children } = props
  const Icon = props.icon
  return (
    <Link role="menuitem" to={to} className="flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
      <Icon size={16} className="text-slate-500" aria-hidden="true" /> {children}
    </Link>
  )
}
