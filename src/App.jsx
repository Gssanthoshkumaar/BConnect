import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { supabase, isSupabaseConfigured } from './lib/supabaseClient';
import IntroSplash from './components/IntroSplash';
import GlobalLoading from './components/GlobalLoading';
import Toast from './components/Toast';
import LocationPermissionModal from './components/LocationPermissionModal';
import { fetchReverseGeocode } from './lib/utils';
import { AuthContext } from './lib/auth.js';
import PageShell from './components/PageShell';
import BrandLogo from './components/BrandLogo';
import ProtectedRoute from './components/ProtectedRoute';

const HomePage = lazy(() => import('./pages/HomePage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const FindBloodPage = lazy(() => import('./pages/FindBloodPage'));
const RequestBloodPage = lazy(() => import('./pages/RequestBloodPage'));
const DonorsPage = lazy(() => import('./pages/DonorsPage.jsx'));
const RequestsPage = lazy(() => import('./pages/RequestsPage'));
const RequestDetailPage = lazy(() => import('./pages/RequestDetailPage'));
const DonorDetailPage = lazy(() => import('./pages/DonorDetailPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const CoordinatorPage = lazy(() => import('./pages/CoordinatorPage'));
const LegalPage = lazy(() => import('./pages/LegalPage'));
const PartnerApplicationPage = lazy(() => import('./pages/PartnerApplicationPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [requests, setRequests] = useState([]);
  const [donors, setDonors] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [initializing, setInitializing] = useState(true);
  const [showSplash, setShowSplash] = useState(false);
  const [globalLoading, setGlobalLoading] = useState({ isVisible: false, message: '' });
  const [realtimeAlert, setRealtimeAlert] = useState(null);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [locationStatus, setLocationStatus] = useState(null);
  const [locationPreference, setLocationPreference] = useState(() => {
    if (typeof window === 'undefined') return 'unknown';
    return window.localStorage.getItem('bconnect-location-preference') || 'unknown';
  });
  const [locationInfo, setLocationInfo] = useState(() => {
    if (typeof window === 'undefined') return null;
    const saved = window.localStorage.getItem('bconnect-location');
    if (!saved) return null;
    try {
      const { city = '', state = '', country = '', updatedAt = null, enabled = true } = JSON.parse(saved);
      return { city, state, country, updatedAt, enabled };
    } catch {
      window.localStorage.removeItem('bconnect-location');
      return null;
    }
  });
  const [language, setLanguage] = useState(() => {
    if (typeof window === 'undefined') return 'en'
    return window.localStorage.getItem('bconnect-language') || 'en'
  });

  useEffect(() => {
    document.documentElement.lang = language
    window.localStorage.setItem('bconnect-language', language)
  }, [language])

  const fetchRealData = async (userId = session?.user?.id) => {
    if (!isSupabaseConfigured) return;
    try {
      const { data: profilesList, error: profilesErr } = await supabase
        .from('donor_directory')
        .select('user_id, display_name, blood_group, city, availability, donation_count, verified, last_donation_date')
        .eq('availability', 'Available');
      if (profilesErr) throw profilesErr;

      if (profilesList) {
        const formattedDonors = profilesList.map(p => ({
          id: p.user_id,
          name: p.display_name || 'Registered Donor',
          blood_group: p.blood_group || 'O+',
          city: p.city || 'Unknown',
          availability: p.availability || 'Available',
          donation_count: p.donation_count || 0,
          verified: p.verified || false,
          last_donation_date: p.last_donation_date || null,
        }));
        setDonors(formattedDonors);
      }

      let requestsList = [];
      if (userId) {
        const { data, error: requestsErr } = await supabase
          .from('blood_requests')
          .select('*')
          .or(`requester_id.eq.${userId},assigned_donor_id.eq.${userId}`)
          .order('created_at', { ascending: false });
        if (requestsErr) throw requestsErr;
        requestsList = data || [];
        setRequests(requestsList);
      } else {
        setRequests([]);
      }

      if (userId) {
        const { data: notesList } = await supabase
          .from('notifications')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });
        if (notesList) {
          setNotifications(notesList);
        }
      } else {
        setNotifications([]);
      }

    } catch (error) {
      console.warn('Real data fetch skipped/failed:', error);
    }
  };

  useEffect(() => {
    const initializeAuth = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        const currentSession = data?.session ?? null;
        setSession(currentSession);
        if (currentSession?.user) {
          await loadProfile(currentSession.user);
        }
        await fetchRealData(currentSession?.user?.id);
      } catch (error) {
        console.warn('Auth initialization skipped:', error);
      } finally {
        setInitializing(false);
        setGlobalLoading({ isVisible: false, message: '' });
      }
    };

    let timer;
    if (typeof window !== 'undefined' && locationPreference !== 'unknown') {
      setShowLocationModal(false);
    } else if (typeof window !== 'undefined') {
      timer = window.setTimeout(() => setShowLocationModal(true), 450);
    }

    initializeAuth();
    const { data: authListener } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setSession(session);
      if (session?.user) {
        await loadProfile(session.user);
      } else {
        setProfile(null);
      }
      await fetchRealData(session?.user?.id);
    });

    return () => {
      if (timer) {
        window.clearTimeout(timer);
      }
      authListener.subscription.unsubscribe();
    };
  // Auth is subscribed once; its callback always reads the session supplied by Supabase.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real-time notification subscription hook
  useEffect(() => {
    if (!isSupabaseConfigured || !session?.user?.id) return;

    const channel = supabase
      .channel(`user-notifications-${session.user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${session.user.id}`
        },
        (payload) => {
          const newNote = payload.new;
          // Prepend new notification to state
          setNotifications((current) => {
            if (current.some(n => n.id === newNote.id)) return current;
            return [newNote, ...current];
          });
          
          setRealtimeAlert(newNote);
          
          setTimeout(() => {
            setRealtimeAlert(null);
          }, 5000);
          
          // Show browser notification popup
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification(newNote.title, {
              body: newNote.body,
              icon: '/favicon.png'
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session?.user?.id]);

  const loadProfile = async (user) => {
    const fallbackProfile = {
      id: user.id,
      email: user.email,
      full_name: user.user_metadata?.full_name || user.user_metadata?.name || '',
      phone_number: user.user_metadata?.phone_number || '',
      blood_group: user.user_metadata?.blood_group || 'O+',
      country: user.user_metadata?.country || 'India',
      state: user.user_metadata?.state || '',
      city: user.user_metadata?.city || 'Unknown',
      availability: user.user_metadata?.availability || 'Available',
      donation_count: user.user_metadata?.donation_count || 0,
      avatar_url: user.user_metadata?.avatar_url || user.user_metadata?.picture || '',
    };

    if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) {
      setProfile(fallbackProfile);
      return fallbackProfile;
    }

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, full_name, phone_number, blood_group, date_of_birth, last_donation_date, country, state, city, availability, donation_count, verified, avatar_url, address_line1, additional_info, created_at, updated_at')
        .eq('id', user.id)
        .maybeSingle();
      if (error) {
        throw error;
      }

      if (data) {
        setProfile(data);
        return data;
      }

      const { error: insertError } = await supabase.from('profiles').insert({
        id: user.id,
        email: user.email,
        full_name: fallbackProfile.full_name,
        phone_number: fallbackProfile.phone_number,
        blood_group: fallbackProfile.blood_group,
        country: fallbackProfile.country,
        state: fallbackProfile.state,
        city: fallbackProfile.city,
        availability: fallbackProfile.availability,
        avatar_url: fallbackProfile.avatar_url,
      });

      if (insertError && insertError.code !== '23505') {
        throw insertError;
      }

      setProfile(fallbackProfile);
      return fallbackProfile;
    } catch (error) {
      console.warn('Profile sync skipped:', error);
      setProfile(fallbackProfile);
      return fallbackProfile;
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
  };

  const persistLocation = (locObj) => {
    const { city = '', state = '', country = '', updatedAt = new Date().toISOString() } = locObj;
    const privacySafeLocation = { city, state, country, updatedAt, enabled: true };
    setLocationInfo(privacySafeLocation);
    setLocationPreference('enabled');
    window.localStorage.setItem('bconnect-location', JSON.stringify(privacySafeLocation));
    window.localStorage.setItem('bconnect-location-preference', 'enabled');
  };

  const handleLocationAllow = () => {
    if (!navigator.geolocation) {
      setLocationStatus({ type: 'error', message: 'Location could not be detected on this device. Please select your city manually.' });
      return;
    }

    setLocationStatus({ type: 'loading', message: 'Finding your location...' });
    setGlobalLoading({ isVisible: true, message: 'Detecting your location...' });
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        setLocationStatus({ type: 'loading', message: 'Determining your city...' });
        const geo = await fetchReverseGeocode(lat, lon);
        const nextLocation = {
          city: geo.city,
          state: geo.state,
          country: geo.country,
          enabled: true,
          updatedAt: new Date().toISOString(),
        };
        persistLocation(nextLocation);
        setLocationStatus({ type: 'success', message: `📍 Location set to ${geo.city}` });
        setGlobalLoading({ isVisible: false, message: '' });
        setShowLocationModal(false);
      },
      (err) => {
        const msg = err.code === 1
          ? 'Location permission was denied. You can enable it from browser settings.'
          : 'Could not determine your location. Please try again.';
        setLocationStatus({ type: 'error', message: msg });
        setGlobalLoading({ isVisible: false, message: '' });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const updateLocation = async () => {
    if (!navigator.geolocation) return;
    setLocationStatus({ type: 'loading', message: 'Refreshing location...' });
    setGlobalLoading({ isVisible: true, message: 'Detecting your location...' });
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        const geo = await fetchReverseGeocode(lat, lon);
        const nextLocation = {
          city: geo.city, state: geo.state, country: geo.country,
          enabled: true, updatedAt: new Date().toISOString(),
        };
        persistLocation(nextLocation);
        setLocationStatus({ type: 'success', message: `📍 Updated to ${geo.city}` });
        setGlobalLoading({ isVisible: false, message: '' });
      },
      () => { 
        setLocationStatus({ type: 'error', message: 'Could not refresh location.' }); 
        setGlobalLoading({ isVisible: false, message: '' });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleLocationDecline = () => {
    setLocationPreference('denied');
    window.localStorage.setItem('bconnect-location-preference', 'denied');
    setLocationStatus(null);
    setShowLocationModal(false);
  };

  const authValue = {
    session,
    user: session?.user,
    profile,
    signOut,
    createProfile: loadProfile,
    requests,
    donors,
    notifications,
    setProfile,
    locationInfo,
    setLocationInfo,
    locationPreference,
    setLocationPreference,
    updateLocation,
    showLocationModal,
    setShowLocationModal,
    setGlobalLoading,
    language,
    setLanguage,
  };

  if (initializing) {
    return (
      <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(254,242,242,0.95),_rgba(248,250,252,1))] px-4 text-slate-900 grid place-items-center">
        <div className="flex flex-col items-center gap-6 rounded-[2rem] border border-slate-200 bg-white/90 px-8 py-10 text-center shadow-[0_30px_80px_-25px_rgba(0,0,0,0.25)] backdrop-blur-sm">
          <BrandLogo size={72} />
          <div className="space-y-2">
            <p className="text-3xl font-black uppercase tracking-[0.36em] text-slate-900">B CONNECT</p>
            <p className="text-sm font-semibold uppercase tracking-[0.28em] text-red-600">Connect. Donate. Save Lives.</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600 animate-pulse" />
            <span className="h-2.5 w-2.5 rounded-full bg-red-400 animate-pulse [animation-delay:150ms]" />
            <span className="h-2.5 w-2.5 rounded-full bg-red-300 animate-pulse [animation-delay:300ms]" />
          </div>
          <p className="text-sm text-slate-500">Preparing your emergency coordination dashboard…</p>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={authValue}>
      <BrowserRouter>
        {showSplash ? <IntroSplash onFinish={() => setShowSplash(false)} /> : null}
        <GlobalLoading isVisible={globalLoading.isVisible} message={globalLoading.message} />
        {realtimeAlert && (
          <Toast
            message={`${realtimeAlert.title}: ${realtimeAlert.body}`}
            type="success"
            onDismiss={() => setRealtimeAlert(null)}
          />
        )}
        <LocationPermissionModal
          open={showLocationModal}
          onAllow={handleLocationAllow}
          onDecline={handleLocationDecline}
          onClose={() => setShowLocationModal(false)}
          loading={locationStatus?.type === 'loading'}
          status={locationStatus}
          error={locationStatus?.type === 'error' ? locationStatus.message : null}
        />
        <Suspense fallback={<div className="grid min-h-screen place-items-center bg-slate-50 text-sm font-semibold text-slate-600" role="status">Loading B Connect…</div>}>
        <Routes>
          <Route path="/" element={<PageShell><HomePage /></PageShell>} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/dashboard" element={<ProtectedRoute><PageShell><DashboardPage /></PageShell></ProtectedRoute>} />
          <Route path="/find-blood" element={<ProtectedRoute><PageShell><FindBloodPage /></PageShell></ProtectedRoute>} />
          <Route path="/request-blood" element={<ProtectedRoute><PageShell><RequestBloodPage /></PageShell></ProtectedRoute>} />
          <Route path="/donors" element={<ProtectedRoute><PageShell><DonorsPage /></PageShell></ProtectedRoute>} />
          <Route path="/requests" element={<ProtectedRoute><PageShell><RequestsPage /></PageShell></ProtectedRoute>} />
          <Route path="/request/:id" element={<ProtectedRoute><PageShell><RequestDetailPage /></PageShell></ProtectedRoute>} />
          <Route path="/donor/:id" element={<ProtectedRoute><PageShell><DonorDetailPage /></PageShell></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute><PageShell><NotificationsPage /></PageShell></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><PageShell><ProfilePage /></PageShell></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><PageShell><SettingsPage /></PageShell></ProtectedRoute>} />
          <Route path="/coordinator" element={<ProtectedRoute><PageShell><CoordinatorPage /></PageShell></ProtectedRoute>} />
          <Route path="/privacy" element={<PageShell><LegalPage /></PageShell>} />
          <Route path="/terms" element={<PageShell><LegalPage /></PageShell>} />
          <Route path="/safety" element={<PageShell><LegalPage /></PageShell>} />
          <Route path="/partner-apply" element={<ProtectedRoute><PageShell><PartnerApplicationPage /></PageShell></ProtectedRoute>} />
          <Route path="*" element={<PageShell><NotFoundPage /></PageShell>} />
        </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthContext.Provider>
  );
}

export default App;
