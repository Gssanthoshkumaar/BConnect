import { useContext } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { AuthContext } from '../lib/auth'

export default function ProtectedRoute({ children }) {
  const { session, profile, user } = useContext(AuthContext)
  const location = useLocation()
  if (!session && !profile && !user) {
    // Remember where the visitor was going so sign-in can return them there.
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }
  return children
}
