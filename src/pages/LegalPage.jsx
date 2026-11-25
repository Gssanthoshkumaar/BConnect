import { Link, useLocation } from 'react-router-dom'
import BloodGuide from '../components/BloodGuide.jsx'
import { useLanguage } from '../lib/i18n.js'

// English is the key; the Tamil text lives in src/data/i18n/ta/account.js.
// The language comes from the switch in the header (and Settings).
const content = {
  '/privacy': {
    title: 'Privacy and data use',
    paragraphs: [
      'B Connect stores only what is needed to connect patients’ families with donors: your account details, blood group, city, the requests you send or receive, and the messages in your conversations.',
      'Donor directory entries are pseudonymous. They show only a generated name, blood group, city, and whether a partner has reviewed the donor. They never display phone numbers, addresses, email addresses, dates of birth, donation dates, or clinical information. You choose whether to be listed and can hide yourself at any time from your profile.',
      'Contact details are shared only after a donor accepts a request, and only between the two people in that request: name, phone number and email, plus the address only if you turn on “Also share my address” in Settings. You can block anyone and report misuse from a conversation. If you use “Use my current city”, your coordinates are sent once to OpenStreetMap to find the city name; only the city is kept, on your device.',
      'Your rights under the Digital Personal Data Protection Act, 2023: in Settings → Your data you can download a copy of everything we hold about you, and permanently delete your account. Deletion erases your account, profile, donor listing, requests, consents and alerts. Close or cancel any request that is still waiting or accepted first, so that no patient is left without an answer. If a partner hospital has already reviewed one of your requests, it keeps that record; to close your account then, contact the partner or B Connect.',
    ],
  },
  '/terms': {
    title: 'Pilot terms',
    paragraphs: [
      'B Connect only connects people. It is not a blood bank, and it does not guarantee a donor, an emergency response, medical advice, or an eligibility decision.',
      'Every donation must happen at a licensed blood bank or hospital, which checks the donor’s eligibility and tests the blood. Never collect or transfuse blood privately.',
      'Buying or selling blood is illegal in India. Donation is voluntary and unpaid; accounts that offer or ask for money, or misuse contact details, are removed.',
      'To prevent misuse, you can have at most 3 requests waiting for an answer and send at most 5 requests a day. Send only accurate information you are authorised to share.',
    ],
  },
  '/safety': {
    title: 'Emergency and eligibility guidance',
    paragraphs: [
      'For a life-threatening emergency, contact local emergency services or the hospital immediately. Do not delay care while waiting for B Connect.',
      'Eligibility, screening, donation timing, and compatibility are confirmed by the blood bank or hospital where the donation happens, not by this website. Meet donors only there, and block and report anyone who asks for money.',
    ],
  },
}

export default function LegalPage() {
  const location = useLocation()
  const { language, t } = useLanguage()
  const isSafety = location.pathname === '/safety'
  const page = content[location.pathname] || content['/safety']
  const lang = language === 'ta' ? 'ta' : 'en'

  return (
    <div className={`mx-auto space-y-6 ${isSafety ? 'max-w-5xl' : 'max-w-3xl'}`}>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8" lang={lang}>
        <p className="text-xs font-semibold uppercase tracking-wider text-red-700">{isSafety ? t('Help & safety') : t('B Connect pilot')}</p>
        <h1 className="mt-3 text-2xl font-bold text-slate-900 sm:text-3xl">{t(page.title)}</h1>
        {lang === 'ta' && !isSafety ? (
          <p className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">{t('The English text is the authoritative version.')}</p>
        ) : null}
        <div className="mt-4 space-y-4">
          {page.paragraphs.map((text) => <p key={text} className="text-base leading-7 text-slate-700">{t(text)}</p>)}
        </div>
        {isSafety ? (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:max-w-md">
            <a href="tel:112" className="rounded-xl bg-strip px-4 py-3 text-white hover:opacity-95"><span className="block text-xs text-slate-200">{t('All emergencies')}</span><span className="text-xl font-extrabold">112</span></a>
            <a href="tel:108" className="rounded-xl bg-strip px-4 py-3 text-white hover:opacity-95"><span className="block text-xs text-slate-200">{t('Ambulance')}</span><span className="text-xl font-extrabold">108</span></a>
          </div>
        ) : null}
      </section>
      {isSafety ? <BloodGuide /> : null}
      <nav aria-label={t('Pilot policies')} className="flex flex-wrap gap-4 text-sm font-semibold text-red-700">
        <Link to="/privacy" className="underline-offset-4 hover:underline">{t('Privacy')}</Link>
        <Link to="/terms" className="underline-offset-4 hover:underline">{t('Terms')}</Link>
        <Link to="/safety" className="underline-offset-4 hover:underline">{t('Safety guidance')}</Link>
      </nav>
    </div>
  )
}
