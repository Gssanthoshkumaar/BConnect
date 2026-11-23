import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { safeStorage } from '../lib/utils.js'
import BloodGuide from '../components/BloodGuide.jsx'

const content = {
  '/privacy': {
    title: 'Privacy and data use',
    paragraphs: [
      'B Connect stores only the information needed to coordinate a reviewed request: your account details, blood group, city, and the requests you submit.',
      'Donor directory entries are pseudonymous. They show only a generated name, blood group, city, and whether a partner has reviewed the donor. They never display phone numbers, addresses, email addresses, dates of birth, donation dates, or clinical information. You choose whether to be listed and can hide yourself at any time from your profile.',
      'Direct contact details are released only after a verified coordinator approves a match. If you use “Use my current city”, your coordinates are sent once to OpenStreetMap to find the city name; only the city is kept, on your device.',
    ],
  },
  '/terms': {
    title: 'Pilot terms',
    paragraphs: [
      'This is a controlled coordination pilot, not a guarantee of a blood match, emergency response, medical advice, or clinical eligibility decision.',
      'A verified hospital or blood-bank partner makes all operational and clinical decisions. Submit only accurate information you are authorised to share.',
    ],
  },
  '/safety': {
    title: 'Emergency and eligibility guidance',
    paragraphs: [
      'For a life-threatening emergency, contact local emergency services or the hospital immediately. Do not delay care while waiting for B Connect.',
      'Eligibility, screening, donation timing, and compatibility are confirmed by the partner and medical team, not by this website.',
    ],
  },
}

const tamilSafety = {
  title: 'அவசர மற்றும் தகுதிச் சுட்டுரை',
  paragraphs: ['உயிருக்கு ஆபத்தான அவசரநிலையில் உடனே உள்ளூர் அவசர சேவையையோ மருத்துவமனையையோ தொடர்புகொள்ளுங்கள். B Connect க்காக காத்திருந்து சிகிச்சையை தாமதப்படுத்த வேண்டாம். தகுதி, பரிசோதனை மற்றும் பொருத்தத்தன்மையை கூட்டாளர் மற்றும் மருத்துவக் குழுவே உறுதிப்படுத்தும்.'],
}

export default function LegalPage() {
  const location = useLocation()
  const isSafety = location.pathname === '/safety'
  const [language, setLanguage] = useState(() => (safeStorage.get('bconnect-language') === 'ta' ? 'ta' : 'en'))
  const page = isSafety && language === 'ta' ? tamilSafety : (content[location.pathname] || content['/safety'])

  const chooseLanguage = (value) => {
    setLanguage(value)
    safeStorage.set('bconnect-language', value)
  }

  return (
    <div className={`mx-auto space-y-6 ${isSafety ? 'max-w-5xl' : 'max-w-3xl'}`}>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8" lang={isSafety && language === 'ta' ? 'ta' : 'en'}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-red-700">{isSafety ? 'Help & safety' : 'B Connect pilot'}</p>
          {isSafety ? (
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700" lang="en">
              Language
              <select value={language} onChange={(event) => chooseLanguage(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-red-200">
                <option value="en">English</option>
                <option value="ta" lang="ta">தமிழ்</option>
              </select>
            </label>
          ) : null}
        </div>
        <h1 className="mt-3 text-2xl font-bold text-slate-900 sm:text-3xl">{page.title}</h1>
        <div className="mt-4 space-y-4">
          {page.paragraphs.map((text) => <p key={text} className="text-base leading-7 text-slate-700">{text}</p>)}
        </div>
        {isSafety ? (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:max-w-md" lang="en">
            <a href="tel:112" className="rounded-xl bg-strip px-4 py-3 text-white hover:opacity-95"><span className="block text-xs text-slate-200">All emergencies</span><span className="text-xl font-extrabold">112</span></a>
            <a href="tel:108" className="rounded-xl bg-strip px-4 py-3 text-white hover:opacity-95"><span className="block text-xs text-slate-200">Ambulance</span><span className="text-xl font-extrabold">108</span></a>
          </div>
        ) : null}
      </section>
      {isSafety ? <BloodGuide /> : null}
      <nav aria-label="Pilot policies" className="flex flex-wrap gap-4 text-sm font-semibold text-red-700">
        <Link to="/privacy" className="underline-offset-4 hover:underline">Privacy</Link>
        <Link to="/terms" className="underline-offset-4 hover:underline">Terms</Link>
        <Link to="/safety" className="underline-offset-4 hover:underline">Safety guidance</Link>
      </nav>
    </div>
  )
}
