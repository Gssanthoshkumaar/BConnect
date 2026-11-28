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
import ErrorBoundary from './components/ErrorBoundary';
import AppRoutes from './components/AppRoutes';
import LanguageProvider, { EnglishOnly } from './components/LanguageProvider';
import ChatBot from './components/ChatBot';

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

function App() {
  const data = useAppData();
  const location = useLocationSetting();
  const { initializing, mfaPending, realtimeAlert, dismissAlert, ...account } = data;

  const authValue = useMemo(() => ({
    ...account,
    user: account.session?.user,
    locationInfo: location.locationInfo,
    openLocationModal: location.openLocationModal,
    disableLocation: location.disableLocation,
  // The spread values are listed individually so the context changes only when one does.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [account.session, account.profile, account.requests, account.donors, account.notifications, account.dataStatus, account.realtimeStatus, account.refreshData, account.refreshRequests, account.markRead, account.signOut, account.syncSession, location.locationInfo]);

  if (initializing) return <LanguageProvider><SplashScreen /></LanguageProvider>;

  return (
    <LanguageProvider>
    <AuthContext.Provider value={authValue}>
      <BrowserRouter>
        <ScrollToTop />
        <RouteTitle />
        {realtimeAlert && (
          <Toast message={`${realtimeAlert.title}: ${realtimeAlert.body}`} type="info" onDismiss={dismissAlert} />
        )}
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
        ) : (
          <GuardedRoutes />
        )}
        <ChatBot />
      </BrowserRouter>
    </AuthContext.Provider>
    </LanguageProvider>
  );
}

export default App;
