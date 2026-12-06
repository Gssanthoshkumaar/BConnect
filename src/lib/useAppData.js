import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase, isSupabaseConfigured } from './supabaseClient'
import { PROFILE_COLUMNS, isValidBloodGroup } from './utils'
import { withContactDetails } from './profileApi'
import { markNotificationsRead } from './pilotApi'

const DIRECTORY_COLUMNS = 'user_id, display_name, blood_group, city, availability, donation_count, verified'
// Person-to-person requests the user sent or received (never contact details).
const REQUEST_COLUMNS = 'id, requester_id, donor_id, requester_name, donor_name, blood_group, units, hospital_name, city, needed_by, safe_message, status, created_at, updated_at, responded_at'
// The directory is read in pages so it is never silently cut short.
const DIRECTORY_PAGE = 1000
const DIRECTORY_MAX = 10000
const ALERT_MS = 6000
export const idleResource = { loading: false, error: '' }
// Longest the loading screen waits for the profile at start-up (owner: 3 s).
export const STARTUP_WAIT_MS = 3000

// The session is signed in with a password only, but the account has an
// authenticator app set up: the code must be entered before anything loads.
async function needsSecondStep() {
  if (!isSupabaseConfigured) return false
  try {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (error) throw error
    return data?.nextLevel === 'aal2' && data?.currentLevel !== 'aal2'
  } catch (error) {
    console.warn('Two-step status could not be read:', error)
    return false
  }
}

export function profileFromMetadata(user) {
  const meta = user.user_metadata || {}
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
  }
}

// Session, profile, the three lists and live alerts for the signed-in user.
export function useAppData() {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [requests, setRequests] = useState([])
  const [donors, setDonors] = useState([])
  const [notifications, setNotifications] = useState([])
  const [dataStatus, setDataStatus] = useState({ donors: idleResource, requests: idleResource, notifications: idleResource })
  const [initializing, setInitializing] = useState(true)
  // True once the session (kept on the device) is known: the site can be shown.
  // `initializing` stays true a little longer, while the profile loads.
  const [authReady, setAuthReady] = useState(false)
  const [realtimeAlert, setRealtimeAlert] = useState(null)
  const [realtimeStatus, setRealtimeStatus] = useState('idle')
  // True while a signed-in account with two-step verification still needs
  // its 6-digit code: nothing of the account is loaded until it is entered.
  const [mfaPending, setMfaPending] = useState(false)
  const alertTimerRef = useRef(null)
  const activeUserRef = useRef(null)
  // Each list keeps only the result of its newest load: an older load that
  // finishes late (slow network, a refresh right after an action) must never
  // overwrite fresher data, e.g. turn an accepted request back to "waiting".
  const loadSeqRef = useRef({ donors: 0, requests: 0, notifications: 0 })
  const startLoad = (key) => ++loadSeqRef.current[key]
  const isLatest = (key, seq) => loadSeqRef.current[key] === seq
  const loadedUserRef = useRef(null)
  // A response is applied only if the same user is still signed in, so a slow
  // load can never write the previous user's data after logout or a switch.
  const isCurrentUser = (userId) => activeUserRef.current === userId

  const setResource = (key, value) => setDataStatus((current) => ({ ...current, [key]: value }))

  const loadDonors = useCallback(async (userId) => {
    if (!isSupabaseConfigured || !userId) {
      setDonors([])
      setResource('donors', idleResource)
      return
    }
    setResource('donors', { loading: true, error: '' })
    const seq = startLoad('donors')
    const rows = []
    for (let from = 0; from < DIRECTORY_MAX; from += DIRECTORY_PAGE) {
      const { data, error } = await supabase
        .from('donor_directory')
        .select(DIRECTORY_COLUMNS)
        .eq('availability', 'Available')
        .order('verified', { ascending: false })
        .order('user_id', { ascending: true })
        .range(from, from + DIRECTORY_PAGE - 1)
      if (!isCurrentUser(userId) || !isLatest('donors', seq)) return
      if (error) {
        console.warn('Donor directory failed to load:', error)
        setResource('donors', { loading: false, error: 'The donor directory could not be loaded.' })
        return
      }
      rows.push(...(data || []))
      if (!data || data.length < DIRECTORY_PAGE) break
    }
    setDonors(rows.map((row) => ({
      id: row.user_id,
      name: row.display_name || 'Registered donor',
      blood_group: row.blood_group,
      city: row.city || '',
      availability: row.availability,
      donation_count: row.donation_count || 0,
      verified: Boolean(row.verified),
    })))
    setResource('donors', idleResource)
  }, [])

  const loadRequests = useCallback(async (userId) => {
    if (!isSupabaseConfigured || !userId) {
      setRequests([])
      setResource('requests', idleResource)
      return
    }
    setResource('requests', { loading: true, error: '' })
    const seq = startLoad('requests')
    const { data, error } = await supabase
      .from('donation_requests')
      .select(REQUEST_COLUMNS)
      .or(`requester_id.eq.${userId},donor_id.eq.${userId}`)
      .order('created_at', { ascending: false })
      .limit(200)
    if (!isCurrentUser(userId) || !isLatest('requests', seq)) return
    if (error) {
      console.warn('Requests failed to load:', error)
      setResource('requests', { loading: false, error: 'Your requests could not be loaded.' })
      return
    }
    setRequests(data || [])
    setResource('requests', idleResource)
  }, [])

  const loadNotifications = useCallback(async (userId) => {
    if (!isSupabaseConfigured || !userId) {
      setNotifications([])
      setResource('notifications', idleResource)
      return
    }
    setResource('notifications', { loading: true, error: '' })
    const seq = startLoad('notifications')
    const { data, error } = await supabase
      .from('notifications')
      .select('id, title, body, kind, actor_id, donation_request_id, severity, status, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100)
    if (!isCurrentUser(userId) || !isLatest('notifications', seq)) return
    if (error) {
      console.warn('Notifications failed to load:', error)
      setResource('notifications', { loading: false, error: 'Notifications could not be loaded.' })
      return
    }
    setNotifications(data || [])
    setResource('notifications', idleResource)
  }, [])

  const refreshData = useCallback(async (userId = activeUserRef.current) => {
    await Promise.all([loadDonors(userId), loadRequests(userId), loadNotifications(userId)])
  }, [loadDonors, loadRequests, loadNotifications])

  const loadProfile = useCallback(async (user) => {
    const fallbackProfile = profileFromMetadata(user)
    if (!isSupabaseConfigured) {
      setProfile(fallbackProfile)
      return fallbackProfile
    }

    try {
      const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', user.id).maybeSingle()
      if (!isCurrentUser(user.id)) return null
      if (error) throw error
      if (data) {
        const full = await withContactDetails(data, fallbackProfile)
        if (!isCurrentUser(user.id)) return null
        setProfile(full)
        return full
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
      }).select(PROFILE_COLUMNS).maybeSingle()

      if (insertError && insertError.code !== '23505') throw insertError
      const next = created ? await withContactDetails(created, fallbackProfile) : fallbackProfile
      if (!isCurrentUser(user.id)) return null
      setProfile(next)
      return next
    } catch (error) {
      console.warn('Profile sync failed:', error)
      if (!isCurrentUser(user.id)) return null
      setProfile(fallbackProfile)
      return fallbackProfile
    }
  }, [])

  const clearUserData = useCallback(() => {
    setProfile(null)
    setRequests([])
    setNotifications([])
    setDonors([])
    setDataStatus({ donors: idleResource, requests: idleResource, notifications: idleResource })
  }, [])

  // Only the profile is awaited: pages show their own loading state for the
  // lists, so the app appears as soon as the user's profile is known.
  const applySession = useCallback(async (nextSession) => {
    const userId = nextSession?.user?.id ?? null
    if (userId !== activeUserRef.current) clearUserData()
    activeUserRef.current = userId
    if (!userId) {
      loadedUserRef.current = null
      setMfaPending(false)
      setSession(null)
      setAuthReady(true)
      return
    }
    const pending = await needsSecondStep()
    if (!isCurrentUser(userId)) return
    setMfaPending(pending)
    setSession(nextSession)
    setAuthReady(true)
    if (pending) {
      loadedUserRef.current = null
      return
    }
    if (loadedUserRef.current !== userId) {
      loadedUserRef.current = userId
      refreshData(userId).catch((error) => console.warn('Data refresh failed:', error))
      await loadProfile(nextSession.user)
    }
  }, [clearUserData, loadProfile, refreshData])

  useEffect(() => {
    let cancelled = false
    const initialise = async () => {
      try {
        if (isSupabaseConfigured) {
          const { data } = await supabase.auth.getSession()
          // The session is read on the device and set straight away; only the
          // profile waits on the network. When Supabase is slow, open the app
          // after STARTUP_WAIT_MS anyway and let the profile arrive afterwards
          // instead of holding everyone on the loading screen.
          if (!cancelled) {
            const loading = applySession(data?.session ?? null)
              .catch((error) => console.warn('Auth initialisation failed:', error))
            await Promise.race([loading, new Promise((resolve) => setTimeout(resolve, STARTUP_WAIT_MS))])
          }
        }
      } catch (error) {
        console.warn('Auth initialisation failed:', error)
      } finally {
        if (!cancelled) {
          setAuthReady(true)
          setInitializing(false)
        }
      }
    }
    initialise()

    // Supabase recommends never awaiting other Supabase calls inside this
    // callback (it can deadlock the auth lock), so the work is deferred.
    const { data: authListener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'INITIAL_SESSION') return
      setTimeout(() => { if (!cancelled) applySession(nextSession) }, 0)
    })

    return () => {
      cancelled = true
      authListener.subscription.unsubscribe()
    }
  }, [applySession])

  // Real-time notification subscription.
  const userId = session?.user?.id
  useEffect(() => {
    if (!isSupabaseConfigured || !userId || mfaPending) {
      setRealtimeStatus('idle')
      return undefined
    }

    let subscribedOnce = false
    const channel = supabase
      .channel(`user-notifications-${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        (payload) => {
          const newNote = payload.new
          setNotifications((current) => (current.some((n) => n.id === newNote.id) ? current : [newNote, ...current]))
          // An alert about a request usually means its status changed.
          if (newNote.donation_request_id) loadRequests(userId)
          setRealtimeAlert(newNote)
          window.clearTimeout(alertTimerRef.current)
          alertTimerRef.current = window.setTimeout(() => setRealtimeAlert(null), ALERT_MS)

          if ('Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(newNote.title, { body: newNote.body, icon: '/bc-mark-192.png' })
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
            loadNotifications(userId)
            loadRequests(userId)
          }
          subscribedOnce = true
          setRealtimeStatus('live')
        }
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setRealtimeStatus('error')
        else if (status === 'CLOSED') setRealtimeStatus('idle')
      })

    return () => {
      window.clearTimeout(alertTimerRef.current)
      setRealtimeAlert(null)
      supabase.removeChannel(channel)
    }
  }, [userId, mfaPending, loadNotifications, loadRequests])

  const markRead = useCallback(async (ids) => {
    const targetIds = ids?.length ? ids : notifications.filter((n) => n.status === 'unread').map((n) => n.id)
    if (!targetIds.length) return
    setNotifications((current) => current.map((n) => (targetIds.includes(n.id) ? { ...n, status: 'read' } : n)))
    if (!isSupabaseConfigured || !userId) return
    try {
      await markNotificationsRead(userId, targetIds)
    } catch (error) {
      // Undo only these ids, keeping any alert that arrived meanwhile.
      setNotifications((current) => current.map((n) => (targetIds.includes(n.id) ? { ...n, status: 'unread' } : n)))
      throw error
    }
  }, [notifications, userId])

  // Always ends the session on this device. If the server cannot be reached
  // (offline), the local session is still removed so a shared phone is safe.
  const signOut = useCallback(async () => {
    if (isSupabaseConfigured) {
      const { error } = await supabase.auth.signOut()
      if (error) await supabase.auth.signOut({ scope: 'local' })
    }
    activeUserRef.current = null
    loadedUserRef.current = null
    setMfaPending(false)
    setSession(null)
    clearUserData()
  }, [clearUserData])

  const refreshRequests = useCallback(() => loadRequests(activeUserRef.current), [loadRequests])

  // Pages save the profile and then call this after an await. If the user
  // signed out (or another account signed in) meanwhile, the old profile must
  // not come back, so only the signed-in user's own profile is accepted.
  // Preview mode has no session, so there is nothing to compare against.
  const setOwnProfile = useCallback((next) => {
    if (!isSupabaseConfigured) {
      setProfile(next)
      return
    }
    const userId = activeUserRef.current
    const isOwn = (value) => !value || value.id === userId
    if (typeof next === 'function') {
      setProfile((current) => {
        const value = next(current)
        return isOwn(value) ? value : current
      })
    } else if (isOwn(next)) {
      setProfile(next)
    }
  }, [])

  return {
    initializing,
    authReady,
    mfaPending,
    session,
    profile,
    setProfile: setOwnProfile,
    requests,
    donors,
    notifications,
    dataStatus,
    realtimeStatus,
    realtimeAlert,
    dismissAlert: () => setRealtimeAlert(null),
    refreshData,
    refreshRequests,
    markRead,
    signOut,
    syncSession: applySession,
  }
}
