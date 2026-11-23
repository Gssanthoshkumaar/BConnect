/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Routes, Route } from 'react-router-dom';
import { supabase, isSupabaseConfigured } from './lib/supabaseClient';
import Toast from './components/Toast';
import LocationPermissionModal from './components/LocationPermissionModal';
import { PROFILE_COLUMNS, isValidBloodGroup, locateCity, safeStorage } from './lib/utils';
import { markNotificationsRead } from './lib/pilotApi';
import { AuthContext } from './lib/auth.js';
import PageShell from './components/PageShell';
import BrandLogo from './components/BrandLogo';
import ProtectedRoute from './components/ProtectedRoute';
import ScrollToTop from './components/ScrollToTop';
import RouteTitle from './components/RouteTitle';

const HomePage = lazy(() => import('./pages/HomePage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const FindBloodPage = lazy(() => import('./pages/FindBloodPage'));
const RequestBloodPage = lazy(() => import('./pages/RequestBloodPage'));
const RequestDetailPage = lazy(() => import('./pages/RequestDetailPage'));
const DonorDetailPage = lazy(() => import('./pages/DonorDetailPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const CoordinatorPage = lazy(() => import('./pages/CoordinatorPage'));
const LegalPage = lazy(() => import('./pages/LegalPage'));
const PartnerApplicationPage = lazy(() => import('./pages/PartnerApplicationPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

const DIRECTORY_COLUMNS = 'user_id, display_name, blood_group, city, availability, donation_count, verified';
const REQUEST_COLUMNS = 'id, requester_id, assigned_donor_id, partner_organization_id, patient_name, blood_group, units, hospital_name, hospital_address, city, state, country, emergency_level, additional_notes, status, required_by, created_at, updated_at, reviewed_at, matched_at, confirmed_at, fulfilled_at, cancelled_at, escalation_owner';
// The directory is read in pages so it is never silently cut short.
const DIRECTORY_PAGE = 1000;
const DIRECTORY_MAX = 10000;
const idleResource = { loading: false, error: '' };

function readSavedLocation() {
  const saved = safeStorage.get('bconnect-location');
  if (!saved) return null;
  try {
    const { city = '', state = '', country = '', updatedAt = null } = JSON.parse(saved);
    return city ? { city, state, country, updatedAt, enabled: true } : null;
  } catch {
    safeStorage.remove('bconnect-location');
    return null;
  }
}

function profileFromMetadata(user) {
  const meta = user.user_metadata || {};
  return {
    id: user.id,
    email: user.email,
    full_name: meta.full_name || meta.name || '',
    phone_number: meta.phone_number || '',
    blood_group: isValidBloodGroup(meta.blood_group) ? meta.blood_group : null,
    date_of_birth: meta.date_of_birth || null,
    country: meta.country || 'India',
    state: meta.state || '',
    city: meta.city || '',
    availability: meta.availability === 'Available' ? 'Available' : 'Unavailable',
    donation_count: 0,
    verified: false,
    avatar_url: meta.avatar_url || meta.picture || '',
  };
}

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [requests, setRequests] = useState([]);
  const [donors, setDonors] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [dataStatus, setDataStatus] = useState({ donors: idleResource, requests: idleResource, notifications: idleResource });
  const [initializing, setInitializing] = useState(true);
  const [realtimeAlert, setRealtimeAlert] = useState(null);
  const [realtimeStatus, setRealtimeStatus] = useState('idle');
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [locationStatus, setLocationStatus] = useState(null);
  const [locationInfo, setLocationInfo] = useState(readSavedLocation);
  const alertTimerRef = useRef(null);
  const activeUserRef = useRef(null);
  const locationAttemptRef = useRef(0);
  // A response is applied only if the same user is still signed in, so a slow
  // load can never write the previous user's data after logout or a switch.
  const isCurrentUser = (userId) => activeUserRef.current === userId;

  const setResource = (key, value) => setDataStatus((current) => ({ ...current, [key]: value }));

  const loadDonors = useCallback(async (userId) => {
    if (!isSupabaseConfigured || !userId) {
      setDonors([]);
      setResource('donors', idleResource);
      return;
    }
    setResource('donors', { loading: true, error: '' });
    const rows = [];
    for (let from = 0; from < DIRECTORY_MAX; from += DIRECTORY_PAGE) {
      const { data, error } = await supabase
        .from('donor_directory')
        .select(DIRECTORY_COLUMNS)
        .eq('availability', 'Available')
        .order('verified', { ascending: false })
        .order('user_id', { ascending: true })
        .range(from, from + DIRECTORY_PAGE - 1);
      if (!isCurrentUser(userId)) return;
      if (error) {
        console.warn('Donor directory failed to load:', error);
        setResource('donors', { loading: false, error: 'The donor directory could not be loaded.' });
        return;
      }
      rows.push(...(data || []));
      if (!data || data.length < DIRECTORY_PAGE) break;
    }
    setDonors(rows.map((row) => ({
      id: row.user_id,
      name: row.display_name || 'Registered donor',
      blood_group: row.blood_group,
      city: row.city || '',
      availability: row.availability,
      donation_count: row.donation_count || 0,
      verified: Boolean(row.verified),
    })));
    setResource('donors', idleResource);
  }, []);

  const loadRequests = useCallback(async (userId) => {
    if (!isSupabaseConfigured || !userId) {
      setRequests([]);
      setResource('requests', idleResource);
      return;
    }
    setResource('requests', { loading: true, error: '' });
    const { data, error } = await supabase
      .from('blood_requests')
      .select(REQUEST_COLUMNS)
      .eq('requester_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (!isCurrentUser(userId)) return;
    if (error) {
      console.warn('Requests failed to load:', error);
      setResource('requests', { loading: false, error: 'Your requests could not be loaded.' });
      return;
    }
    setRequests(data || []);
    setResource('requests', idleResource);
  }, []);

  const loadNotifications = useCallback(async (userId) => {
    if (!isSupabaseConfigured || !userId) {
      setNotifications([]);
      setResource('notifications', idleResource);
      return;
    }
    setResource('notifications', { loading: true, error: '' });
    const { data, error } = await supabase
      .from('notifications')
      .select('id, title, body, request_id, severity, status, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (!isCurrentUser(userId)) return;
    if (error) {
      console.warn('Notifications failed to load:', error);
      setResource('notifications', { loading: false, error: 'Notifications could not be loaded.' });
      return;
    }
    setNotifications(data || []);
    setResource('notifications', idleResource);
  }, []);

  const refreshData = useCallback(async (userId = activeUserRef.current) => {
    await Promise.all([loadDonors(userId), loadRequests(userId), loadNotifications(userId)]);
  }, [loadDonors, loadRequests, loadNotifications]);

  const loadProfile = useCallback(async (user) => {
    const fallbackProfile = profileFromMetadata(user);
    if (!isSupabaseConfigured) {
      setProfile(fallbackProfile);
      return fallbackProfile;
    }

    try {
      const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', user.id).maybeSingle();
      if (!isCurrentUser(user.id)) return null;
      if (error) throw error;
      if (data) {
        setProfile(data);
        return data;
      }

      // First sign-in after email confirmation: provision the profile from the
      // registration details. The database binds the email to the identity.
      const { data: created, error: insertError } = await supabase.from('profiles').insert({
        id: user.id,
        email: user.email,
        full_name: fallbackProfile.full_name,
        phone_number: fallbackProfile.phone_number,
        blood_group: fallbackProfile.blood_group,
        date_of_birth: fallbackProfile.date_of_birth,
        country: fallbackProfile.country,
        state: fallbackProfile.state,
        city: fallbackProfile.city,
        availability: fallbackProfile.availability,
        avatar_url: fallbackProfile.avatar_url,
      }).select(PROFILE_COLUMNS).maybeSingle();

      if (insertError && insertError.code !== '23505') throw insertError;
      if (!isCurrentUser(user.id)) return null;
      const next = created || fallbackProfile;
      setProfile(next);
      return next;
    } catch (error) {
      console.warn('Profile sync failed:', error);
      if (!isCurrentUser(user.id)) return null;
      setProfile(fallbackProfile);
      return fallbackProfile;
    }
  }, []);

  const clearUserData = useCallback(() => {
    setProfile(null);
    setRequests([]);
    setNotifications([]);
    setDonors([]);
    setDataStatus({ donors: idleResource, requests: idleResource, notifications: idleResource });
  }, []);

  // Only the profile is awaited: pages show their own loading state for the
  // lists, so the app appears as soon as the user's profile is known.
  const applySession = useCallback(async (nextSession) => {
    const userId = nextSession?.user?.id ?? null;
    const userChanged = userId !== activeUserRef.current;
    activeUserRef.current = userId;
    setSession(nextSession);
    if (!userId) {
      clearUserData();
      return;
    }
    if (userChanged) {
      clearUserData();
      refreshData(userId).catch((error) => console.warn('Data refresh failed:', error));
      await loadProfile(nextSession.user);
    }
  }, [clearUserData, loadProfile, refreshData]);

  useEffect(() => {
    let cancelled = false;
    const initialise = async () => {
      try {
        if (isSupabaseConfigured) {
          const { data } = await supabase.auth.getSession();
          if (!cancelled) await applySession(data?.session ?? null);
        }
      } catch (error) {
        console.warn('Auth initialisation failed:', error);
      } finally {
        if (!cancelled) setInitializing(false);
      }
    };
    initialise();

    // Supabase recommends never awaiting other Supabase calls inside this
    // callback (it can deadlock the auth lock), so the work is deferred.
    const { data: authListener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'INITIAL_SESSION') return;
      setTimeout(() => { if (!cancelled) applySession(nextSession); }, 0);
    });

    return () => {
      cancelled = true;
      authListener.subscription.unsubscribe();
    };
  }, [applySession]);

  // Real-time notification subscription.
  const userId = session?.user?.id;
  useEffect(() => {
    if (!isSupabaseConfigured || !userId) {
      setRealtimeStatus('idle');
      return undefined;
    }

    let subscribedOnce = false;
    const channel = supabase
      .channel(`user-notifications-${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        (payload) => {
          const newNote = payload.new;
          setNotifications((current) => (current.some((n) => n.id === newNote.id) ? current : [newNote, ...current]));
          // An alert about a request usually means its status changed.
          if (newNote.request_id) loadRequests(userId);
          setRealtimeAlert(newNote);
          window.clearTimeout(alertTimerRef.current);
          alertTimerRef.current = window.setTimeout(() => setRealtimeAlert(null), 6000);

          if ('Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(newNote.title, { body: newNote.body, icon: '/b-connect-logo-192.png' });
            } catch {
              // Some mobile browsers only allow notifications from a service worker.
            }
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          // After a reconnect, fetch anything sent while the channel was down.
          if (subscribedOnce) {
            loadNotifications(userId);
            loadRequests(userId);
          }
          subscribedOnce = true;
          setRealtimeStatus('live');
        }
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setRealtimeStatus('error');
        else if (status === 'CLOSED') setRealtimeStatus('idle');
      });

    return () => {
      window.clearTimeout(alertTimerRef.current);
      setRealtimeAlert(null);
      supabase.removeChannel(channel);
    };
  }, [userId, loadNotifications, loadRequests]);

  const markRead = useCallback(async (ids) => {
    const targetIds = ids?.length ? ids : notifications.filter((n) => n.status === 'unread').map((n) => n.id);
    if (!targetIds.length) return;
    setNotifications((current) => current.map((n) => (targetIds.includes(n.id) ? { ...n, status: 'read' } : n)));
    if (!isSupabaseConfigured || !userId) return;
    try {
      await markNotificationsRead(userId, targetIds);
    } catch (error) {
      // Undo only these ids, keeping any alert that arrived meanwhile.
      setNotifications((current) => current.map((n) => (targetIds.includes(n.id) ? { ...n, status: 'unread' } : n)));
      throw error;
    }
  }, [notifications, userId]);

  // Always ends the session on this device. If the server cannot be reached
  // (offline), the local session is still removed so a shared phone is safe.
  const signOut = useCallback(async () => {
    if (isSupabaseConfigured) {
      const { error } = await supabase.auth.signOut();
      if (error) await supabase.auth.signOut({ scope: 'local' });
    }
    activeUserRef.current = null;
    setSession(null);
    clearUserData();
  }, [clearUserData]);

  const persistLocation = ({ city, state, country }) => {
    const privacySafeLocation = { city, state, country, updatedAt: new Date().toISOString(), enabled: true };
    setLocationInfo(privacySafeLocation);
    safeStorage.set('bconnect-location', JSON.stringify(privacySafeLocation));
  };

  const detectLocation = async () => {
    const attempt = ++locationAttemptRef.current;
    setLocationStatus({ type: 'loading', message: 'Finding your city…' });
    try {
      const place = await locateCity();
      if (attempt !== locationAttemptRef.current) return; // dialog was closed meanwhile
      persistLocation(place);
      setLocationStatus({ type: 'success', message: `Location set to ${place.city}.` });
      setShowLocationModal(false);
    } catch (error) {
      if (attempt !== locationAttemptRef.current) return;
      setLocationStatus({ type: 'error', message: error.message });
    }
  };

  // "Not now" in the dialog: close it and ignore any lookup still running,
  // but keep the city that is already saved.
  const closeLocationModal = () => {
    locationAttemptRef.current += 1;
    setLocationStatus(null);
    setShowLocationModal(false);
  };

  // "Forget" in the header or Settings: remove the saved city.
  const disableLocation = () => {
    locationAttemptRef.current += 1;
    safeStorage.remove('bconnect-location');
    safeStorage.remove('bconnect-location-preference');
    setLocationInfo(null);
    setLocationStatus(null);
    setShowLocationModal(false);
  };

  const openLocationModal = () => {
    setLocationStatus(null);
    setShowLocationModal(true);
  };

  const authValue = useMemo(() => ({
    session,
    user: session?.user,
    profile,
    setProfile,
    signOut,
    syncSession: applySession,
    requests,
    donors,
    notifications,
    dataStatus,
    realtimeStatus,
    refreshData,
    refreshRequests: () => loadRequests(activeUserRef.current),
    markRead,
    locationInfo,
    openLocationModal,
    disableLocation,
  }), [session, profile, signOut, applySession, requests, donors, notifications, dataStatus, realtimeStatus, refreshData, loadRequests, markRead, locationInfo]);

  if (initializing) {
    return (
      <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(254,242,242,0.95),_rgba(248,250,252,1))] px-4 text-slate-900 grid place-items-center">
        <div role="status" className="flex flex-col items-center gap-6 rounded-2xl border border-slate-200 bg-white/90 px-8 py-10 text-center shadow-[0_30px_80px_-25px_rgba(0,0,0,0.25)] backdrop-blur-sm">
          <BrandLogo size={72} showText={false} decorative />
          <div className="space-y-2">
            <p className="text-3xl font-black uppercase tracking-wider text-slate-900">B CONNECT</p>
            <p className="text-sm font-semibold uppercase tracking-wider text-red-700">Connect. Donate. Save Lives.</p>
          </div>
          <div className="flex items-center gap-2" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600 motion-safe:animate-pulse" />
            <span className="h-2.5 w-2.5 rounded-full bg-red-400 motion-safe:animate-pulse [animation-delay:150ms]" />
            <span className="h-2.5 w-2.5 rounded-full bg-red-300 motion-safe:animate-pulse [animation-delay:300ms]" />
          </div>
          <p className="text-sm text-slate-600">Preparing your emergency coordination dashboard…</p>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={authValue}>
      <BrowserRouter>
        <ScrollToTop />
        <RouteTitle />
        {realtimeAlert && (
          <Toast
            message={`${realtimeAlert.title}: ${realtimeAlert.body}`}
            type="info"
            onDismiss={() => setRealtimeAlert(null)}
          />
        )}
        <LocationPermissionModal
          open={showLocationModal}
          onAllow={detectLocation}
          onDecline={closeLocationModal}
          onClose={closeLocationModal}
          loading={locationStatus?.type === 'loading'}
          status={locationStatus}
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
            <Route path="/donors" element={<Navigate to="/find-blood" replace />} />
            <Route path="/requests" element={<Navigate to="/dashboard#requests" replace />} />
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
