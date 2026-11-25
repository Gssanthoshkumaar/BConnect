import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'

const idle = { loading: false, error: '' }

export function makeAuth(overrides = {}) {
  return {
    session: { user: { id: 'user-1' } },
    user: { id: 'user-1', email: 'asha@example.com' },
    profile: { id: 'user-1', full_name: 'Asha K', email: 'asha@example.com', phone_number: '+919800000001', date_of_birth: '1995-04-12', blood_group: 'O+', city: 'Chennai', state: 'Tamil Nadu', country: 'India', availability: 'Available', verified: false },
    setProfile: () => {},
    signOut: async () => {},
    syncSession: async () => {},
    requests: [],
    donors: [],
    notifications: [],
    dataStatus: { donors: idle, requests: idle, notifications: idle },
    realtimeStatus: 'live',
    refreshData: async () => {},
    refreshRequests: async () => {},
    markRead: async () => {},
    locationInfo: null,
    openLocationModal: () => {},
    disableLocation: () => {},
    ...overrides,
  }
}

export function renderWithAuth(ui, { auth = makeAuth(), route = '/', path = '*' } = {}) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={path} element={ui} />
          <Route path="/login" element={<p>Login page</p>} />
          <Route path="/dashboard" element={<p>Dashboard page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  )
}
