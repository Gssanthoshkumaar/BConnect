import { Fragment, useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, ChevronRight, FileText, Languages, LifeBuoy, LogOut, MapPin, Phone, ShieldCheck } from 'lucide-react'
import { AuthContext } from '../lib/auth.js'
import YourDataSettings from '../components/YourDataSettings.jsx'
import TwoStepSettings from '../components/TwoStepSettings.jsx'
import SharingSettings from '../components/SharingSettings.jsx'
import LanguageSwitch from '../components/LanguageSwitch.jsx'
import { useT } from '../lib/i18n.js'

function currentPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  return Notification.permission
}

// Puts elements (links) into the {slots} of a translated sentence, so each
// language can place them where its word order needs them.
function fillSlots(text, slots) {
  return text.split(/\{(\w+)\}/).map((part, index) => (index % 2 ? <Fragment key={index}>{slots[part]}</Fragment> : part))
}

export default function SettingsPage() {
  const { locationInfo, openLocationModal, disableLocation, signOut } = useContext(AuthContext)
  const [permission, setPermission] = useState(currentPermission)
  const [message, setMessage] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)
  const t = useT()

  const enableBrowserAlerts = async () => {
    try {
      const result = await Notification.requestPermission()
      setPermission(result)
      setMessage(result === 'granted' ? 'Browser alerts are on while B Connect is open.' : 'Browser alerts were not allowed. You can change this in your browser settings.')
    } catch {
      setMessage('This browser could not enable alerts.')
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{t('Settings')}</h1>
        <p className="mt-1 text-sm text-slate-600">
          {fillSlots(t('Alerts, location, contact sharing, your data and help. Donor availability is on your {profile}.'), {
            profile: <Link to="/profile" className="font-semibold text-red-700 underline">{t('profile')}</Link>,
          })}
        </p>
      </div>
      {message ? <p role="status" className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-800">{t(message)}</p> : null}

      <section aria-labelledby="prefs-heading" className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
        <h2 id="prefs-heading" className="sr-only">{t('Preferences')}</h2>
        <Row icon={Bell} title={t('Browser alerts')} text={t('Show a notification when a request update arrives while B Connect is open. Donor contact details are never included.')}>
          {permission === 'unsupported' ? (
            <span className="text-sm text-slate-600">{t('Not supported')}</span>
          ) : permission === 'granted' ? (
            <span className="rounded-md bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-800">{t('On')}</span>
          ) : permission === 'denied' ? (
            <span className="text-sm text-slate-600">{t('Blocked in browser settings')}</span>
          ) : (
            <button type="button" onClick={enableBrowserAlerts} className="min-h-[44px] rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700">{t('Turn on')}</button>
          )}
        </Row>
        <Row icon={MapPin} title={t('Your city')} text={locationInfo?.city ? t('{city} — stored only on this device.', { city: locationInfo.city }) : t('Not set. Used to show nearby donors first.')}>
          <div className="flex gap-2">
            <button type="button" onClick={openLocationModal} className="min-h-[44px] rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50">{locationInfo?.city ? t('Change') : t('Set city')}</button>
            {locationInfo?.city ? <button type="button" onClick={disableLocation} className="min-h-[44px] rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">{t('Forget')}</button> : null}
          </div>
        </Row>
        <Row icon={Languages} title={t('Language')} text={t('Choose the language of the app. Saved on this device.')}>
          <LanguageSwitch />
        </Row>
        <Row icon={LogOut} title={t('Session')} text={t('Sign out of B Connect on this device.')}>
          <button
            type="button"
            disabled={loggingOut}
            onClick={() => { setLoggingOut(true); signOut().catch(() => { setLoggingOut(false); setMessage('Signing out failed. Check your connection.') }) }}
            className="min-h-[44px] rounded-lg border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
          >
            {loggingOut ? t('Logging out…') : t('Log out')}
          </button>
        </Row>
      </section>

      <SharingSettings />

      <TwoStepSettings />

      <YourDataSettings />

      <section id="help" aria-labelledby="help-heading" className="scroll-mt-32 space-y-4">
        <h2 id="help-heading" className="flex items-center gap-2 text-xl font-bold text-slate-900"><LifeBuoy size={20} className="text-red-400" aria-hidden="true" /> {t('Help & safety')}</h2>

        <div className="rounded-2xl bg-strip p-5 text-white sm:p-6">
          <p className="font-semibold">{t('In a medical emergency, call first.')}</p>
          <p className="mt-1 text-sm text-slate-200">{t('B Connect is not an emergency or ambulance service.')}</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <a href="tel:112" className="flex items-center justify-between rounded-xl bg-white/10 px-4 py-3 hover:bg-white/15"><span><span className="block text-xs text-slate-200">{t('All emergencies')}</span><span className="text-xl font-extrabold">112</span></span><Phone size={20} aria-hidden="true" /></a>
            <a href="tel:108" className="flex items-center justify-between rounded-xl bg-white/10 px-4 py-3 hover:bg-white/15"><span><span className="block text-xs text-slate-200">{t('Ambulance')}</span><span className="text-xl font-extrabold">108</span></span><Phone size={20} aria-hidden="true" /></a>
          </div>
        </div>

        <nav aria-label={t('Help topics')} className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
          <HelpLink to="/safety" icon={ShieldCheck} title={t('Emergency and eligibility guidance')} text={t('Who can donate and what to do in an emergency (English / தமிழ்)')} />
          <HelpLink to="/privacy" icon={FileText} title={t('Privacy and data use')} text={t('What we store and who can see it')} />
          <HelpLink to="/terms" icon={FileText} title={t('Pilot terms')} text={t('How B Connect works and the rules for using it')} />
        </nav>
      </section>
    </div>
  )
}

function Row(props) {
  const { title, text, children } = props
  const Icon = props.icon
  return (
    <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex gap-3">
        <Icon size={20} className="mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="mt-0.5 text-sm text-slate-600">{text}</p>
        </div>
      </div>
      <div className="shrink-0 pl-8 sm:pl-0">{children}</div>
    </div>
  )
}

function HelpLink(props) {
  const { to, title, text } = props
  const Icon = props.icon
  return (
    <Link to={to} className="flex items-center gap-3 p-5 transition hover:bg-slate-50">
      <Icon size={20} className="shrink-0 text-red-400" aria-hidden="true" />
      <span className="flex-1">
        <span className="block text-sm font-semibold text-slate-900">{title}</span>
        <span className="block text-sm text-slate-600">{text}</span>
      </span>
      <ChevronRight size={18} className="text-slate-500" aria-hidden="true" />
    </Link>
  )
}
