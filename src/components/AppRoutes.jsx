import { lazy, Suspense, useContext } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import PageShell from './PageShell'
import Preloader from './Preloader'
import ProtectedRoute from './ProtectedRoute'
import { EnglishOnly } from './LanguageProvider'
import { useT } from '../lib/i18n.js'
import { AuthContext } from '../lib/auth'
import { COMPLETE_PROFILE_PATH, mustCompleteProfileFirst } from '../lib/profileCompletion.js'

const HomePage = lazy(() => import('../pages/HomePage'))
const LoginPage = lazy(() => import('../pages/LoginPage'))
const RegisterPage = lazy(() => import('../pages/RegisterPage'))
const ForgotPasswordPage = lazy(() => import('../pages/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('../pages/ResetPasswordPage'))
const DashboardPage = lazy(() => import('../pages/DashboardPage'))
const FindBloodPage = lazy(() => import('../pages/FindBloodPage'))
const RequestBloodPage = lazy(() => import('../pages/RequestBloodPage'))
const DonorDetailPage = lazy(() => import('../pages/DonorDetailPage'))
const NotificationsPage = lazy(() => import('../pages/NotificationsPage'))
const ProfilePage = lazy(() => import('../pages/ProfilePage'))
const SettingsPage = lazy(() => import('../pages/SettingsPage'))
const ConversationPage = lazy(() => import('../pages/ConversationPage'))
const CompleteProfilePage = lazy(() => import('../pages/CompleteProfilePage'))
const LegalPage = lazy(() => import('../pages/LegalPage'))
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'))

// While a page's code downloads, the header, navigation and footer stay on
// screen and the loading bars float over the page area (owner's request).
function PageLoading() {
  const t = useT()
  return <Preloader label={t('Loading B Connect…')} />
}
const withPageLoading = (page) => <Suspense fallback={<PageLoading />}>{page}</Suspense>
const shell = (page) => <PageShell>{withPageLoading(page)}</PageShell>

// The home page is open to everyone, but a signed-in account that has not
// completed its profile goes to the form first, as every signed-in page does.
// (Privacy, Terms and Safety stay readable: the form links to them.)
function CompleteProfileFirst({ children }) {
  const { profile } = useContext(AuthContext)
  const location = useLocation()
  if (mustCompleteProfileFirst(profile, location.pathname)) {
    return <Navigate to={COMPLETE_PROFILE_PATH} replace state={{ from: '/dashboard' }} />
  }
  return children
}
const signedIn = (page) => <ProtectedRoute><PageShell>{withPageLoading(page)}</PageShell></ProtectedRoute>

export default function AppRoutes() {
  const t = useT()
  return (
    <Suspense fallback={<Preloader label={t('Loading B Connect…')} />}>
      <Routes>
        <Route path="/" element={<CompleteProfileFirst>{shell(<HomePage />)}</CompleteProfileFirst>} />
        <Route path="/login" element={<EnglishOnly><LoginPage /></EnglishOnly>} />
        <Route path="/register" element={<EnglishOnly><RegisterPage /></EnglishOnly>} />
        <Route path="/forgot-password" element={<EnglishOnly><ForgotPasswordPage /></EnglishOnly>} />
        <Route path="/reset-password" element={<EnglishOnly><ResetPasswordPage /></EnglishOnly>} />
        <Route path="/complete-profile" element={<ProtectedRoute><EnglishOnly><CompleteProfilePage /></EnglishOnly></ProtectedRoute>} />
        <Route path="/dashboard" element={signedIn(<DashboardPage />)} />
        <Route path="/find-blood" element={signedIn(<FindBloodPage />)} />
        <Route path="/request-blood" element={signedIn(<RequestBloodPage />)} />
        <Route path="/donors" element={<Navigate to="/find-blood" replace />} />
        <Route path="/requests" element={<Navigate to="/dashboard#requests" replace />} />
        {/* Hospital approval was replaced by person-to-person requests (owner's
            choice); its old addresses lead to the dashboard. */}
        <Route path="/request/:id" element={<Navigate to="/dashboard" replace />} />
        <Route path="/coordinator" element={<Navigate to="/dashboard" replace />} />
        <Route path="/partner-apply" element={<Navigate to="/dashboard" replace />} />
        <Route path="/donor/:id" element={signedIn(<DonorDetailPage />)} />
        <Route path="/notifications" element={signedIn(<NotificationsPage />)} />
        <Route path="/messages/:personId" element={signedIn(<ConversationPage />)} />
        <Route path="/profile" element={signedIn(<ProfilePage />)} />
        <Route path="/settings" element={signedIn(<SettingsPage />)} />
        <Route path="/privacy" element={shell(<LegalPage />)} />
        <Route path="/terms" element={shell(<LegalPage />)} />
        <Route path="/safety" element={shell(<LegalPage />)} />
        <Route path="*" element={shell(<NotFoundPage />)} />
      </Routes>
    </Suspense>
  )
}
