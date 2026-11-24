import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import PageShell from './PageShell'
import ProtectedRoute from './ProtectedRoute'
import { EnglishOnly } from './LanguageProvider'
import { useT } from '../lib/i18n.js'

const HomePage = lazy(() => import('../pages/HomePage'))
const LoginPage = lazy(() => import('../pages/LoginPage'))
const RegisterPage = lazy(() => import('../pages/RegisterPage'))
const ForgotPasswordPage = lazy(() => import('../pages/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('../pages/ResetPasswordPage'))
const DashboardPage = lazy(() => import('../pages/DashboardPage'))
const FindBloodPage = lazy(() => import('../pages/FindBloodPage'))
const RequestBloodPage = lazy(() => import('../pages/RequestBloodPage'))
const RequestDetailPage = lazy(() => import('../pages/RequestDetailPage'))
const DonorDetailPage = lazy(() => import('../pages/DonorDetailPage'))
const NotificationsPage = lazy(() => import('../pages/NotificationsPage'))
const ProfilePage = lazy(() => import('../pages/ProfilePage'))
const SettingsPage = lazy(() => import('../pages/SettingsPage'))
const CoordinatorPage = lazy(() => import('../pages/CoordinatorPage'))
const LegalPage = lazy(() => import('../pages/LegalPage'))
const PartnerApplicationPage = lazy(() => import('../pages/PartnerApplicationPage'))
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'))

const shell = (page) => <PageShell>{page}</PageShell>
const signedIn = (page) => <ProtectedRoute><PageShell>{page}</PageShell></ProtectedRoute>

export default function AppRoutes() {
  const t = useT()
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center bg-slate-50 text-sm font-semibold text-slate-600" role="status">{t('Loading B Connect…')}</div>}>
      <Routes>
        <Route path="/" element={shell(<HomePage />)} />
        <Route path="/login" element={<EnglishOnly><LoginPage /></EnglishOnly>} />
        <Route path="/register" element={<EnglishOnly><RegisterPage /></EnglishOnly>} />
        <Route path="/forgot-password" element={<EnglishOnly><ForgotPasswordPage /></EnglishOnly>} />
        <Route path="/reset-password" element={<EnglishOnly><ResetPasswordPage /></EnglishOnly>} />
        <Route path="/dashboard" element={signedIn(<DashboardPage />)} />
        <Route path="/find-blood" element={signedIn(<FindBloodPage />)} />
        <Route path="/request-blood" element={signedIn(<RequestBloodPage />)} />
        <Route path="/donors" element={<Navigate to="/find-blood" replace />} />
        <Route path="/requests" element={<Navigate to="/dashboard#requests" replace />} />
        <Route path="/request/:id" element={signedIn(<RequestDetailPage />)} />
        <Route path="/donor/:id" element={signedIn(<DonorDetailPage />)} />
        <Route path="/notifications" element={signedIn(<NotificationsPage />)} />
        <Route path="/profile" element={signedIn(<ProfilePage />)} />
        <Route path="/settings" element={signedIn(<SettingsPage />)} />
        <Route path="/coordinator" element={signedIn(<CoordinatorPage />)} />
        <Route path="/privacy" element={shell(<LegalPage />)} />
        <Route path="/terms" element={shell(<LegalPage />)} />
        <Route path="/safety" element={shell(<LegalPage />)} />
        <Route path="/partner-apply" element={signedIn(<PartnerApplicationPage />)} />
        <Route path="*" element={shell(<NotFoundPage />)} />
      </Routes>
    </Suspense>
  )
}
