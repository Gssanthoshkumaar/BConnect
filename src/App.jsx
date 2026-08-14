import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { supabase, isSupabaseConfigured } from './lib/supabaseClient';
import IntroSplash from './components/IntroSplash';
import GlobalLoading from './components/GlobalLoading';
import Toast from './components/Toast';
import LocationPermissionModal from './components/LocationPermissionModal';
import { matchRequestToDonors, fetchReverseGeocode } from './lib/utils';
import { AuthContext } from './lib/auth.js';
import PageShell from './components/PageShell';
import BrandLogo from './components/BrandLogo';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import DashboardPage from './pages/DashboardPage';
import FindBloodPage from './pages/FindBloodPage';
import RequestBloodPage from './pages/RequestBloodPage';
import DonorsPage from './pages/DonorsPage.jsx';
import RequestsPage from './pages/RequestsPage';
import RequestDetailPage from './pages/RequestDetailPage';
import DonorDetailPage from './pages/DonorDetailPage';
import NotificationsPage from './pages/NotificationsPage';
import DonationHistoryPage from './pages/DonationHistoryPage';
import LeaderboardPage from './pages/LeaderboardPage';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';
import AdminPage from './pages/AdminPage';
import AdminUsersPage from './pages/AdminUsersPage';
import AdminRequestsPage from './pages/AdminRequestsPage';
import AdminReportsPage from './pages/AdminReportsPage';
import NotFoundPage from './pages/NotFoundPage';

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [requests, setRequests] = useState([]);
  const [donors, setDonors] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [history, setHistory] = useState([]);
  const [stats, setStats] = useState({ totalDonors: 0, activeRequests: 0, livesSaved: 0, citiesCovered: 0 });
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
    return saved ? JSON.parse(saved) : null;
  });

  const fetchRealData = async (userId = session?.user?.id) => {
    if (!isSupabaseConfigured) return;
    try {
      const { data: profilesList, error: profilesErr } = await supabase
        .from('profiles')
        .select('*');
      if (profilesErr) throw profilesErr;

      if (profilesList) {
        const formattedDonors = profilesList.map(p => ({
          id: p.id,
          name: p.full_name || p.email?.split('@')[0] || 'Registered Donor',
          blood_group: p.blood_group || 'O+',
          city: p.city || 'Unknown',
          state: p.state || '',
          country: p.country || 'India',
          availability: p.availability || 'Available',
          donation_count: p.donation_count || 0,
          points: p.points || 0,
          verified: p.verified || false,
          phone: p.phone_number || '',
          distance_km: 1.2
        }));
        setDonors(formattedDonors);
      }

      const { data: requestsList, error: requestsErr } = await supabase
        .from('blood_requests')
        .select('*')
        .order('created_at', { ascending: false });
      if (requestsErr) throw requestsErr;

      if (requestsList) {
        setRequests(requestsList);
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

      const { data: historyList } = await supabase
        .from('donation_history')
        .select('*')
        .order('donation_date', { ascending: false });
      if (historyList) {
        setHistory(historyList);
      }

      setStats({
        totalDonors: profilesList ? profilesList.length : 0,
        activeRequests: requestsList ? requestsList.filter(r => r.status === 'OPEN').length : 0,
        livesSaved: historyList ? historyList.length * 3 : 0,
        citiesCovered: profilesList ? new Set(profilesList.map(p => p.city).filter(Boolean)).size : 0
      });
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
      points: user.user_metadata?.points || 0,
      badges: user.user_metadata?.badges || [],
      is_admin: user.user_metadata?.is_admin || false,
      avatar_url: user.user_metadata?.avatar_url || user.user_metadata?.picture || '',
    };

    if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) {
      setProfile(fallbackProfile);
      return fallbackProfile;
    }

    try {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (error) {
        throw error;
      }

      if (data) {
        setProfile(data);
        return data;
      }

      const { error: upsertError } = await supabase.from('profiles').upsert({
        id: user.id,
        email: user.email,
        ...fallbackProfile,
      }, { onConflict: 'id' });

      if (upsertError) {
        throw upsertError;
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
    setLocationInfo(locObj);
    setLocationPreference('enabled');
    window.localStorage.setItem('bconnect-location', JSON.stringify(locObj));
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
          lat,
          lon,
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
          lat, lon,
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

  const addRequest = async (payload) => {
    let finalRequest = {
      id: `req_${Date.now()}`,
      ...payload,
      requester_name: profile?.full_name || 'Anonymous Requester',
      status: 'OPEN',
      created_at: new Date().toISOString(),
    };

    if (session?.user && isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.from('blood_requests').insert({
          requester_id: session.user.id,
          requester_name: profile?.full_name || 'Anonymous Requester',
          patient_name: payload.patient_name,
          blood_group: payload.blood_group,
          units: Number(payload.units) || 1,
          hospital_name: payload.hospital_name,
          city: payload.city,
          required_date: payload.required_date,
          emergency_level: payload.emergency_level,
          contact_number: payload.phone_number || payload.contact_number,
          additional_notes: payload.additional_info || payload.additional_notes,
          status: 'OPEN',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }).select().single();

        if (error) throw error;
        if (data) {
          finalRequest = data;
        }
      } catch (insertErr) {
        console.error('Supabase request insertion error:', insertErr);
        throw insertErr;
      }
    }

    setRequests((current) => [finalRequest, ...current]);
    setStats((current) => ({ ...current, activeRequests: current.activeRequests + 1 }));

    const matchedDonors = matchRequestToDonors(payload, donors).slice(0, 4);
    const notification = {
      id: `note_${Date.now()}`,
      title: '🚨 Emergency Blood Request',
      body: `${payload.blood_group} blood is needed near ${payload.city}. Hospital: ${payload.hospital_name}. ${payload.units} units required.`,
      request_id: finalRequest.id,
      time: 'Just now',
      severity: payload.emergency_level,
      status: 'unread',
      matched_donors: matchedDonors.map((donor) => ({ name: donor.name, distance_km: donor.distance_km })),
    };

    setNotifications((current) => [notification, ...current]);

    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('B Connect Alert', {
        body: `${payload.blood_group} blood needed at ${payload.hospital_name}.`,
      });
    }

    return finalRequest;
  };

  const authValue = {
    session,
    user: session?.user,
    profile,
    signOut,
    createProfile: loadProfile,
    addRequest,
    requests,
    donors,
    notifications,
    history,
    stats,
    setProfile,
    locationInfo,
    setLocationInfo,
    locationPreference,
    setLocationPreference,
    updateLocation,
    showLocationModal,
    setShowLocationModal,
    setGlobalLoading,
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
          <Route path="/donation-history" element={<ProtectedRoute><PageShell><DonationHistoryPage /></PageShell></ProtectedRoute>} />
          <Route path="/leaderboard" element={<ProtectedRoute><PageShell><LeaderboardPage /></PageShell></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><PageShell><ProfilePage /></PageShell></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><PageShell><SettingsPage /></PageShell></ProtectedRoute>} />
          <Route path="/admin" element={<AdminRoute><PageShell><AdminPage /></PageShell></AdminRoute>} />
          <Route path="/admin/users" element={<AdminRoute><PageShell><AdminUsersPage /></PageShell></AdminRoute>} />
          <Route path="/admin/requests" element={<AdminRoute><PageShell><AdminRequestsPage /></PageShell></AdminRoute>} />
          <Route path="/admin/reports" element={<AdminRoute><PageShell><AdminReportsPage /></PageShell></AdminRoute>} />
          <Route path="*" element={<PageShell><NotFoundPage /></PageShell>} />
        </Routes>
      </BrowserRouter>
    </AuthContext.Provider>
  );
}

export default App;
