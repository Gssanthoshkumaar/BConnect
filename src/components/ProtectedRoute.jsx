import { useContext } from 'react'
import { Navigate } from 'react-router-dom'
import { AuthContext } from '../lib/auth'

export default function ProtectedRoute({ children }) {
  const { session, profile, user } = useContext(AuthContext)
  if (!session && !profile && !user) {
    return <Navigate to="/login" replace />
  }
  return children
}
