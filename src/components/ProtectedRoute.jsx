import { useContext } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { AuthContext } from '../lib/auth'
import { isSupabaseConfigured } from '../lib/supabaseClient'
import { COMPLETE_PROFILE_PATH, mustCompleteProfileFirst } from '../lib/profileCompletion.js'

export default function ProtectedRoute({ children }) {
  const { session, profile, user } = useContext(AuthContext)
  const location = useLocation()
  // With a real project only a session counts: a profile left in memory (for
  // example written by a save that finished after sign-out) is not a sign-in.
  // Preview mode has no sessions, so the preview profile stands in for one.
  const signedIn = isSupabaseConfigured ? Boolean(session) : Boolean(session || profile || user)
  if (!signedIn) {
    // Remember where the visitor was going so sign-in can return them there.
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }
  // A Google account without the details every donor gives finishes its
  // profile first, then comes back here.
  if (mustCompleteProfileFirst(profile, location.pathname)) {
    return <Navigate to={COMPLETE_PROFILE_PATH} replace state={{ from: `${location.pathname}${location.search}` }} />
  }
  return children
}
