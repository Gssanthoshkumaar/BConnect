import { Link } from 'react-router-dom'
import BrandLogo from './BrandLogo'

export default function AuthLayout({ children }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-slate-100 to-white py-12 px-4 sm:px-6 lg:px-8">
      <div className="relative mx-auto w-full max-w-4xl overflow-hidden rounded-[2rem] bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="px-8 py-10 sm:px-12 sm:py-14">
            <div className="mb-10">
              <div className="mb-4"><BrandLogo size={52} /></div>
              <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">Emergency coordination designed for speed and trust.</h1>
              <p className="mt-4 text-sm leading-6 text-slate-600 sm:text-base">Register as a donor or request emergency blood support from your city. We help connect you with nearby verified donors and active requests.</p>
            </div>
            {children}
          </div>
          <div className="hidden overflow-hidden rounded-bl-[2rem] rounded-tr-[2rem] bg-red-600 px-8 py-10 text-white lg:block">
            <div className="space-y-6">
              <div className="rounded-3xl bg-white/10 p-6 shadow-lg backdrop-blur-sm">
                <p className="text-sm uppercase tracking-[0.28em] text-red-100">Emergency dashboard</p>
                <h2 className="mt-3 text-3xl font-semibold">Stay prepared when every minute matters.</h2>
              </div>
              <div className="rounded-3xl bg-white/10 p-6 shadow-lg backdrop-blur-sm">
                <p className="text-sm uppercase tracking-[0.28em] text-red-100">Verified support</p>
                <p className="mt-3 text-sm leading-6 text-white/90">Donor and request data is secured, privacy-safe, and designed to help connect people without exposing exact addresses.</p>
              </div>
              <div className="rounded-3xl bg-white/10 p-6 shadow-lg backdrop-blur-sm">
                <p className="text-sm uppercase tracking-[0.28em] text-red-100">Medical disclaimer</p>
                <p className="mt-3 text-sm leading-6 text-white/90">B Connect does not provide medical advice. Eligibility must be confirmed by qualified medical professionals.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="mx-auto mt-6 w-full max-w-4xl text-center text-sm text-slate-500">
        <Link to="/" className="text-red-600 hover:text-red-700">Back to home</Link>
      </div>
    </div>
  )
}
