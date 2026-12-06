/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
import { lazy, Suspense, useMemo } from 'react';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { AuthContext } from './lib/auth.js';
import { useAppData } from './lib/useAppData';
import { useLocationSetting } from './lib/useLocationSetting';
import Toast from './components/Toast';
import LocationPermissionModal from './components/LocationPermissionModal';
import ScrollToTop from './components/ScrollToTop';
import RouteTitle from './components/RouteTitle';
import SplashScreen from './components/SplashScreen';
import PageShell from './components/PageShell';
import ErrorBoundary from './components/ErrorBoundary';
import AppRoutes from './components/AppRoutes';
import LanguageProvider, { EnglishOnly } from './components/LanguageProvider';
import ChatBot from './components/ChatBot';
import { useForgetChatOnSignOut } from './lib/useChatHistory.js';
import { useT } from './lib/i18n.js';
import { alertToastText } from './lib/alertText.js';

const TwoStepPrompt = lazy(() => import('./components/TwoStepPrompt'));

// Clears a crashed page as soon as the user navigates somewhere else.
function GuardedRoutes() {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary resetKey={pathname}>
      <AppRoutes />
    </ErrorBoundary>
  );
}

// Rendered inside LanguageProvider so the alert is shown in the chosen language.
function AlertToast({ note, onDismiss }) {
  const t = useT();
  if (!note) return null;
  return <Toast message={alertToastText(t, note)} type="info" onDismiss={onDismiss} />;
}

function App() {
  const data = useAppData();
  const location = useLocationSetting();
  const { initializing, authReady, mfaPending, realtimeAlert, dismissAlert, ...account } = data;
  // App is mounted even on the two-step code screen, where the assistant is not:
  // signing out from there must still delete that account's saved chat.
  useForgetChatOnSignOut(account.session?.user?.id);

  const authValue = useMemo(() => ({
    ...account,
    user: account.session?.user,
    locationInfo: location.locationInfo,
    openLocationModal: location.openLocationModal,
    disableLocation: location.disableLocation,
  // The spread values are listed individually so the context changes only when one does.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [account.session, account.profile, account.requests, account.donors, account.notifications, account.dataStatus, account.realtimeStatus, account.refreshData, account.refreshRequests, account.markRead, account.signOut, account.syncSession, location.locationInfo]);

  // Only the session check (on the device, a few milliseconds) holds the site
  // back. While the profile is still loading, the site's frame is drawn and the
  // loading bars float over it, with no background of their own.
  if (!authReady) return <LanguageProvider><SplashScreen /></LanguageProvider>;

  return (
    <LanguageProvider>
    <AuthContext.Provider value={authValue}>
      <BrowserRouter>
        <ScrollToTop />
        <RouteTitle />
        <AlertToast note={realtimeAlert} onDismiss={dismissAlert} />
        <LocationPermissionModal
          open={location.showLocationModal}
          onAllow={location.detectLocation}
          onDecline={location.closeLocationModal}
          onClose={location.closeLocationModal}
          loading={location.locationStatus?.type === 'loading'}
          status={location.locationStatus}
        />
        {mfaPending ? (
          <Suspense fallback={<SplashScreen />}>
            <EnglishOnly><TwoStepPrompt /></EnglishOnly>
          </Suspense>
        ) : initializing ? (
          // While the profile loads: the real header, navigation and footer,
          // with the loading bars floating over the page area (no blank page).
          // The page itself mounts once loading is done, so no button is shown
          // before it works.
          <PageShell><div className="min-h-[50vh]" aria-hidden="true" /></PageShell>
        ) : (
          <GuardedRoutes />
        )}
        {initializing ? <SplashScreen /> : null}
        {/* Not shown until the two-step code is in, and kept in its own
            boundary so an assistant crash never blanks the app. */}
        {mfaPending ? null : (
          <ErrorBoundary fallback={null}>
            <ChatBot />
          </ErrorBoundary>
        )}
      </BrowserRouter>
    </AuthContext.Provider>
    </LanguageProvider>
  );
}

export default App;
