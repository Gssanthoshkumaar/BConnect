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
        Skip to main content
      </a>
      <ConnectionStatus />

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-site items-center gap-3 px-4 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400">
            <BrandLogo size={36} showText={false} decorative />
            <span className="leading-tight">
              <span className="block text-lg font-extrabold tracking-tight text-slate-900"><span className="text-red-600">B</span> Connect</span>
              <span className="hidden text-[11px] font-medium text-slate-600 sm:block">Blood donation, coordinated</span>
            </span>
          </Link>

          <div className="relative ml-1 sm:ml-4" ref={locationRef}>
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
            <Link to="/request-blood" className="hidden items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 md:inline-flex">
              <PlusCircle size={16} aria-hidden="true" /> Request blood
            </Link>

            {signedIn ? (
              <>
                <Link
                  to="/notifications"
                  aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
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
                    <span className="sr-only">Account menu</span>
                    <ChevronDown size={14} className="hidden text-slate-500 sm:block" aria-hidden="true" />
                  </button>
                  {showAccountMenu && (
                    <div role="menu" className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lift">
                      <div className="border-b border-slate-100 px-4 py-3">
                        <p className="truncate text-sm font-semibold text-slate-900">{profile?.full_name || 'Your account'}</p>
                        {profile?.email ? <p className="truncate text-xs text-slate-600">{profile.email}</p> : null}
                      </div>
                      {/* Dashboard is in the main navigation and notifications are on the bell. */}
                      <MenuLink to="/profile" icon={User}>Profile &amp; availability</MenuLink>
                      <MenuLink to="/settings" icon={Settings}>Settings</MenuLink>
                      <MenuLink to="/settings#help" icon={LifeBuoy}>Help &amp; safety</MenuLink>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => { setShowAccountMenu(false); signOut().catch((error) => console.warn('Sign-out failed:', error)) }}
                        className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-2.5 text-left text-sm font-medium text-red-700 hover:bg-red-50"
                      >
                        <LogOut size={16} aria-hidden="true" /> Log out
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <Link to="/login" className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700">
                Sign in
              </Link>
            )}
          </div>
        </div>

        <nav aria-label="Main" className="hidden border-t border-slate-200 bg-slate-50 md:block">
          <div className="mx-auto flex max-w-site items-center gap-7 overflow-x-auto px-6">
            {navLinks.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} className={navLinkClass}>{link.label}</NavLink>
            ))}
          </div>
        </nav>
      </header>

      <div className="bg-strip text-white">
        <div className="mx-auto flex max-w-site flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-2 text-xs sm:justify-between sm:px-6 sm:text-sm">
          <p className="font-medium">Medical emergency? Don&apos;t wait for this site.</p>
          <p className="flex items-center gap-4">
            <a href="tel:112" className="inline-flex items-center gap-1.5 font-semibold underline-offset-4 hover:underline"><Phone size={14} aria-hidden="true" /> Emergency 112</a>
            <a href="tel:108" className="inline-flex items-center gap-1.5 font-semibold underline-offset-4 hover:underline"><Phone size={14} aria-hidden="true" /> Ambulance 108</a>
          </p>
        </div>
      </div>

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-site flex-1 space-y-6 px-4 pb-28 pt-6 focus:outline-none sm:px-6 md:pb-12">
        {children}
      </main>

      {/* Compact footer: the main pages are already in the header, so only
          help, partner and policy links live here. */}
      <footer className="bg-footer pb-20 text-footer-text md:pb-0">
        <div className="mx-auto flex max-w-site flex-col items-center gap-2 px-4 py-4 text-center text-xs sm:px-6 sm:text-sm md:flex-row md:justify-between md:py-5 md:text-left">
          <p>
            <span className="font-extrabold text-white"><span className="text-red-300">B</span> Connect</span>
            <span className="mx-2" aria-hidden="true">·</span>
            Not an emergency service. Call <a href="tel:112" className="font-semibold text-white hover:underline">112</a> in an emergency.
          </p>
          <nav aria-label="Footer">
            <ul className="flex flex-wrap justify-center gap-x-4 gap-y-0 sm:gap-x-5">
              {[['/safety', 'Help & safety'], ['/partner-apply', 'Become a partner'], ['/coordinator', 'For hospitals'], ['/privacy', 'Privacy'], ['/terms', 'Terms']].map(([to, label]) => (
                <li key={to}><Link to={to} className="inline-block py-1 transition hover:text-white">{label}</Link></li>
              ))}
            </ul>
          </nav>
        </div>
      </footer>

      <nav aria-label="Mobile" className="pb-safe fixed bottom-0 left-0 right-0 z-50 border-t border-slate-200 bg-white px-1 pt-1.5 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] md:hidden">
        <div className="mx-auto flex max-w-md items-end justify-around">
          {mobileNavItems.map((item) => {
            const Icon = item.icon
            const path = (item.path === '/profile' || item.path === '/dashboard') && !signedIn ? '/login' : item.path
            const active = item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path)
            if (item.isEmergency) {
              return (
                <Link key={item.path} to={path} aria-current={active ? 'page' : undefined} className="-mt-4 flex min-w-[64px] flex-col items-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-600 text-white shadow-lift ring-4 ring-white" aria-hidden="true">
                    <PlusCircle size={24} />
                  </span>
                  <span className="mt-1 text-[11px] font-semibold text-red-700">{item.label}</span>
                </Link>
              )
            }
            return (
              <Link
                key={item.path}
                to={path}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[52px] min-w-[64px] flex-col items-center justify-center rounded-lg px-2 ${active ? 'text-red-700' : 'text-slate-600'}`}
              >
                <Icon size={21} aria-hidden="true" />
                <span className={`mt-1 text-[11px] ${active ? 'font-semibold' : 'font-medium'}`}>{item.path === '/profile' && !signedIn ? 'Sign in' : item.label}</span>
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
