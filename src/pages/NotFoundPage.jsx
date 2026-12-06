import { useContext } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'
import { useT } from '../lib/i18n.js'

export default function NotFoundPage() {
  const { user, profile } = useContext(AuthContext)
  const t = useT()
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <p className="text-sm uppercase tracking-wider text-red-700">{t('Page not found')}</p>
      <h1 className="mt-3 text-3xl font-semibold text-slate-900">{t("This page doesn't exist")}</h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">{t('Check the address, or head back to continue using B Connect.')}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-4">
        <Link to="/" className="inline-flex min-h-[44px] items-center rounded-lg bg-red-600 px-6 py-3 text-sm font-semibold text-white hover:bg-red-700">{t('Go home')}</Link>
        {user || profile ? <Link to="/dashboard" className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">{t('Go to dashboard')}</Link> : null}
      </div>
    </div>
  )
}
