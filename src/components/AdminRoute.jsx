import { useContext } from 'react'
import { Navigate } from 'react-router-dom'
import { AuthContext } from '../lib/auth'

export default function AdminRoute({ children }) {
  const { session, profile } = useContext(AuthContext)
  if (!session || !profile?.is_admin) {
    return <Navigate to="/dashboard" replace />
  }
  return children
}
