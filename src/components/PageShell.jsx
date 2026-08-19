import { useContext, useState, useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { AuthContext } from '../lib/auth'
import { Bell, Home, HeartPulse, MapPin, User, Smartphone, Monitor, Sparkles, PlusCircle } from 'lucide-react'
import BrandLogo from './BrandLogo'
import ConnectionStatus from './ConnectionStatus.jsx'

export default function PageShell({ children }) {
  const { user, profile, signOut, locationInfo, setLocationInfo, setLocationPreference, notifications, language, setLanguage } = useContext(AuthContext)
  const unreadCount = notifications ? notifications.filter(n => n.status === 'unread').length : 0
  const [showTempBadge, setShowTempBadge] = useState(false)
  const prevCountRef = useRef(unreadCount)

  useEffect(() => {
    if (unreadCount > prevCountRef.current) {
      setShowTempBadge(true)
      const timer = setTimeout(() => {
        setShowTempBadge(false)
      }, 8000)
      return () => clearTimeout(timer)
    }
    prevCountRef.current = unreadCount
  }, [unreadCount])

  const location = useLocation()
  const [showLocationMenu, setShowLocationMenu] = useState(false)
  const [perspective, setPerspective] = useState(() => {
    if (typeof window === 'undefined') return 'auto'
    return window.localStorage.getItem('bconnect-perspective') || 'auto'
  })

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('bconnect-perspective', perspective)
    }
  }, [perspective])

  const mobileNavItems = [
    { label: 'Home', path: '/', icon: Home },
    { label: 'Find Blood', path: '/find-blood', icon: MapPin },
    { label: 'Request', path: '/request-blood', icon: PlusCircle, isEmergency: true },
    { label: 'Donors', path: '/donors', icon: HeartPulse },
    { label: 'Profile', path: '/profile', icon: User },
  ]

  const isMobileFrame = perspective === 'mobile'
  const isForceDesktop = perspective === 'desktop'

  const mainContent = (
    <div className={`min-h-screen bg-slate-50 text-slate-900 ${isMobileFrame ? 'pb-24' : 'pb-20 md:pb-8'}`}>
      <ConnectionStatus />
      <div className="max-w-[1500px] mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-4">
        {/* Header */}
        <header className="flex flex-col gap-4 border-b border-slate-200/80 pb-4">
          <div className="flex items-start justify-between">
            {/* Brand Logo & Subtitle */}
            <div className="flex items-center gap-3">
              <BrandLogo size={42} className="shrink-0" showText={false} />
              <div>
                <h1 className="text-xl sm:text-2xl font-black tracking-wider text-slate-900">
                  <span className="text-red-600">B</span> CONNECT
                </h1>
                <p className="text-[9px] sm:text-[10px] font-bold tracking-widest text-slate-500 uppercase mt-0.5">
                  Connect • Donate • Save Lives
                </p>
              </div>
            </div>

            {/* Quick Actions: Bell with centered count badge & Profile Avatar */}
            <div className="flex items-center gap-3 sm:gap-4 mt-1">
              <Link to="/notifications" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} className="relative flex flex-col items-center">
                <div className="p-2 text-slate-700 hover:text-red-655 hover:bg-slate-100 rounded-full transition">
                  <Bell size={24} className="stroke-[2.2]" />
                </div>
                {showTempBadge && unreadCount > 0 && (
                  <span className="absolute bottom-[-10px] bg-red-600 text-white text-[9px] font-black px-1.5 py-0.5 rounded-md min-w-[20px] text-center border border-white shadow-xs animate-bounce">
                    {unreadCount}
                  </span>
                )}
              </Link>

              {user ? (
                <div className="flex items-center gap-2 sm:gap-3">
                  <Link to="/profile" className="flex h-10 w-10 items-center justify-center rounded-full bg-red-600 text-sm font-extrabold text-white shadow-sm hover:bg-red-750 transition">
                    {profile?.full_name?.charAt(0) || 'U'}
                  </Link>
                  <button
                    type="button"
                    onClick={signOut}
                    className="hidden sm:inline-flex rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                  >
                    Logout
                  </button>
                </div>
              ) : (
                <Link to="/login" className="rounded-full bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-700 transition">
                  Login
                </Link>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {/* Location Pill */}
            <div className="relative inline-block self-start">
              <button
                type="button"
                onClick={() => setShowLocationMenu((current) => !current)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                <MapPin size={13} className="text-red-600" />
                {locationInfo?.city ? locationInfo.city : 'Location'}
              </button>
              {showLocationMenu && (
                <div className="absolute left-0 z-50 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-400">Location Privacy</p>
                  <p className="mt-2 text-xs text-slate-600">Your exact location is private and is never shared publicly.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setLocationPreference('denied')
                      if (typeof window !== 'undefined') window.localStorage.setItem('bconnect-location-preference', 'denied')
                      setLocationInfo(null)
                      setShowLocationMenu(false)
                    }}
                    className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    Disable location
                  </button>
                </div>
              )}
            </div>

            <label className="inline-flex items-center gap-2 self-start text-xs font-semibold text-slate-600">Language
              <select value={language} onChange={(event) => setLanguage(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-red-200">
                <option value="en">English</option>
                <option value="ta">தமிழ்</option>
              </select>
            </label>

            {/* Navigation links for Desktop */}
            <nav className={`hidden ${isForceDesktop ? 'flex' : 'md:flex'} items-center gap-5 text-xs sm:text-sm font-bold text-slate-600`}>
              <Link to="/" className={location.pathname === '/' ? 'text-red-650 font-bold' : 'hover:text-red-650 transition'}>Home</Link>
              <Link to="/find-blood" className={location.pathname === '/find-blood' ? 'text-red-650 font-bold' : 'hover:text-red-650 transition'}>Find Blood</Link>
              <Link to="/request-blood" className={location.pathname === '/request-blood' ? 'text-red-650 font-bold' : 'hover:text-red-650 transition'}>Request Blood</Link>
              <Link to="/donors" className={location.pathname === '/donors' ? 'text-red-650 font-bold' : 'hover:text-red-650 transition'}>Donors</Link>
              <Link to="/dashboard" className={location.pathname === '/dashboard' ? 'text-red-650 font-bold' : 'hover:text-red-650 transition'}>Dashboard</Link>
              <Link to="/coordinator" className={location.pathname === '/coordinator' ? 'text-red-650 font-bold' : 'hover:text-red-650 transition'}>Coordinator</Link>
            </nav>
          </div>
        </header>

        {/* Content Layout */}
        <div className={`mt-5 grid gap-5 ${isForceDesktop ? 'lg:grid-cols-[280px_1fr]' : isMobileFrame ? 'grid-cols-1' : 'lg:grid-cols-[280px_1fr]'}`}>
          {/* Sidebar Navigation for Desktop */}
          <aside className={`space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm ${isMobileFrame ? 'hidden' : 'hidden lg:block'}`}>
            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-[0.24em] text-slate-400">Quick Actions</p>
              <Link to="/request-blood" className="block w-full rounded-2xl bg-red-600 px-4 py-3 text-center text-xs font-bold text-white shadow-sm transition hover:bg-red-700">
                🚨 Create Emergency Request
              </Link>
              <Link to="/donors" className="block w-full rounded-2xl border border-red-100 bg-red-50/50 px-4 py-2.5 text-center text-xs font-semibold text-red-600 transition hover:bg-red-50">
                View Nearby Donors
              </Link>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">Emergency Helpline</p>
              <p className="text-xs text-slate-600 leading-relaxed">For life-threatening medical emergencies, please call local ambulance services immediately.</p>
            </div>
          </aside>

          {/* Main View Area */}
          <main className="space-y-6 min-w-0">{children}</main>
        </div>
        <footer className="mt-8 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-200 pt-5 text-xs font-semibold text-slate-500"><Link to="/safety" className="hover:text-red-600">Emergency guidance</Link><Link to="/privacy" className="hover:text-red-600">Privacy</Link><Link to="/terms" className="hover:text-red-600">Pilot terms</Link><Link to="/partner-apply" className="hover:text-red-600">Partner application</Link></footer>
      </div>

      {/* Touch Mobile App Bottom Navigation Bar */}
      <nav className={`fixed bottom-0 left-0 right-0 z-50 border-t border-slate-200 bg-white/95 backdrop-blur-md px-2 py-2 pb-safe shadow-[0_-10px_25px_-5px_rgba(0,0,0,0.08)] ${isForceDesktop ? 'hidden' : 'block md:hidden'}`}>
        <div className="flex items-center justify-around max-w-md mx-auto">
          {mobileNavItems.map((item) => {
            const Icon = item.icon
            const active = location.pathname === item.path
            if (item.isEmergency) {
              return (
                <Link key={item.path} to={item.path} className="flex flex-col items-center -mt-5">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-600 text-white shadow-lg ring-4 ring-white transition hover:scale-105 active:scale-95">
                    <PlusCircle size={24} />
                  </div>
                  <span className="mt-1 text-[10px] font-bold text-red-600">Request</span>
                </Link>
              )
            }

            return (
              <Link
                key={item.path}
                to={item.path}
                className={`flex flex-col items-center py-1 px-2 rounded-xl transition ${active ? 'text-red-600 font-semibold' : 'text-slate-500 hover:text-slate-900'}`}
              >
                <Icon size={20} className={active ? 'text-red-600' : ''} />
                <span className="mt-1 text-[10px] tracking-tight">{item.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )

  // If perspective === 'mobile', wrap in smartphone device mockup frame on larger screens
  if (isMobileFrame) {
    return (
      <div className="min-h-screen bg-slate-900 py-6 px-2 flex flex-col items-center justify-center">
        {/* Device Mode Status Bar Header */}
        <div className="mb-4 text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
            <Smartphone size={14} className="text-red-400" />
            <span>Mobile App View Perspective Simulated</span>
            <button type="button" onClick={() => setPerspective('auto')} className="ml-2 underline hover:text-red-300">
              Exit
            </button>
          </span>
        </div>

        {/* Smartphone Frame */}
        <div className="mobile-device-frame w-full">
          {/* Simulated Notch */}
          <div className="absolute top-0 left-1/2 z-50 -translate-x-1/2 h-5 w-32 rounded-b-2xl bg-slate-900 flex items-center justify-center">
            <div className="h-2 w-12 rounded-full bg-slate-800" />
          </div>
          <div className="pt-5">{mainContent}</div>
        </div>
      </div>
    )
  }

  return mainContent
}
