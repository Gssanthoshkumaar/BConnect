import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <div className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm text-center">
      <p className="text-sm uppercase tracking-[0.3em] text-red-600">Page not found</p>
      <h1 className="mt-3 text-3xl font-semibold text-slate-900">This route doesn&apos;t exist yet</h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">Try heading back to the dashboard or the home page to continue exploring B Connect.</p>
      <div className="mt-8 flex justify-center gap-4">
        <Link to="/" className="rounded-full bg-red-600 px-6 py-3 text-sm font-semibold text-white">Go home</Link>
        <Link to="/dashboard" className="rounded-full border border-slate-200 px-6 py-3 text-sm font-semibold text-slate-700">Go to dashboard</Link>
      </div>
    </div>
  )
}
