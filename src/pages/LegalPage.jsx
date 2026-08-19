import { useContext } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'

const content = {
  '/privacy': ['Privacy and data use', 'B Connect stores only the information needed to coordinate a reviewed request. Donor directory entries never display phone numbers, addresses, email addresses, dates of birth, or clinical information. Direct contact is released only after a verified coordinator approves a match.'],
  '/terms': ['Pilot terms', 'This is a controlled coordination pilot, not a guarantee of a blood match, emergency response, medical advice, or clinical eligibility decision. A verified hospital or blood-bank partner must make operational and clinical decisions.'],
  '/safety': ['Emergency and eligibility guidance', 'For a life-threatening emergency, contact local emergency services or the hospital immediately. Do not delay care while waiting for B Connect. Eligibility, screening, donation timing, and compatibility are confirmed by the partner and medical team, not by this website.'],
}

const tamilSafety = ['அவசர மற்றும் தகுதிச் சுட்டுரை', 'உயிருக்கு ஆபத்தான அவசரநிலையில் உடனே உள்ளூர் அவசர சேவையையோ மருத்துவமனையையோ தொடர்புகொள்ளுங்கள். B Connect க்காக காத்திருந்து சிகிச்சையை தாமதப்படுத்த வேண்டாம். தகுதி, பரிசோதனை மற்றும் பொருத்தத்தன்மையை கூட்டாளர் மற்றும் மருத்துவக் குழுவே உறுதிப்படுத்தும்.']

export default function LegalPage() {
  const location = useLocation()
  const { language } = useContext(AuthContext)
  const [title, body] = language === 'ta' && location.pathname === '/safety' ? tamilSafety : (content[location.pathname] || content['/safety'])
  return <div className="mx-auto max-w-3xl space-y-6"><section className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm"><p className="text-xs font-bold uppercase tracking-[0.28em] text-red-600">B Connect pilot</p><h1 className="mt-3 text-3xl font-bold text-slate-900">{title}</h1><p className="mt-5 text-sm leading-7 text-slate-700">{body}</p></section><nav aria-label="Pilot policies" className="flex flex-wrap gap-3 text-sm font-semibold text-red-700"><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link><Link to="/safety">Safety guidance</Link></nav></div>
}
