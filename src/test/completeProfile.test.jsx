// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { render } from '@testing-library/react'
import { AuthContext } from '../lib/auth.js'
import ProtectedRoute from '../components/ProtectedRoute.jsx'
import CompleteProfilePage from '../pages/CompleteProfilePage.jsx'
import { makeAuth } from './renderWithAuth.jsx'
import { mustCompleteProfileFirst, needsProfileCompletion } from '../lib/profileCompletion.js'
import { validateProfileCompletion } from '../lib/validation.js'
import { safeRedirect } from '../lib/safeRedirect.js'

const mocks = vi.hoisted(() => ({ payload: null, result: null, rpc: null }))

vi.mock('../lib/supabaseClient.js', () => {
  const builder = {
    update: (payload) => { mocks.payload = payload; return builder },
    eq: () => builder,
    select: () => builder,
    single: () => Promise.resolve(mocks.result()),
  }
  // Phone and address are stored encrypted: the saved row comes back without
  // them and the page reads them through get_my_contact_details().
  const rpc = (name) => { mocks.rpc = name; return Promise.resolve({ data: [{ phone_number: '+919800000001', address_line1: null }], error: null }) }
  return { isSupabaseConfigured: true, supabase: { from: () => builder, rpc } }
})

// What a Google account looks like before it is completed.
const googleProfile = { id: 'user-1', email: 'asha@gmail.com', full_name: 'Asha K', blood_group: null, phone_number: '', date_of_birth: null, city: '', country: 'India', availability: 'Unavailable' }
const complete = { ...googleProfile, blood_group: 'B+', phone_number: '+919800000001', date_of_birth: '1995-04-12', state: 'Tamil Nadu', city: 'Madurai' }

beforeEach(() => {
  mocks.payload = null
  mocks.rpc = null
  mocks.result = () => {
    const { phone_number: _encrypted, ...row } = complete
    return { data: { ...row, availability: 'Available' }, error: null }
  }
})
afterEach(cleanup)

function renderApp(auth, route) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path="/complete-profile" element={<ProtectedRoute><CompleteProfilePage /></ProtectedRoute>} />
          <Route path="/find-blood" element={<ProtectedRoute><h1>Find blood page</h1></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><h1>Settings page</h1></ProtectedRoute>} />
          <Route path="/login" element={<p>Login page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  )
}

describe('which accounts must complete their profile', () => {
  it('only accounts missing donor details, and never on the form or Settings', () => {
    expect(needsProfileCompletion(googleProfile)).toBe(true)
    expect(needsProfileCompletion(complete)).toBe(false)
    expect(needsProfileCompletion(null)).toBe(false)
    expect(mustCompleteProfileFirst(googleProfile, '/dashboard')).toBe(true)
    expect(mustCompleteProfileFirst(googleProfile, '/complete-profile')).toBe(false)
    expect(mustCompleteProfileFirst(googleProfile, '/settings')).toBe(false)
  })

  // Regression: when get_my_contact_details failed, the phone fell back to
  // sign-up metadata (which the database empties), so a complete member was
  // sent to this form and asked to type their phone again.
  it('treats a phone that could not be read as unknown, not missing', () => {
    const unread = { ...complete, phone_number: '', contact_details_unavailable: true }
    expect(needsProfileCompletion(unread)).toBe(false)
    expect(mustCompleteProfileFirst(unread, '/find-blood')).toBe(false)
    // Other missing details still send an unfinished Google account to the form.
    expect(needsProfileCompletion({ ...googleProfile, contact_details_unavailable: true })).toBe(true)
  })

  it('keeps a member whose contact details failed to load on the page they asked for', () => {
    renderApp(makeAuth({ profile: { ...complete, phone_number: '', contact_details_unavailable: true } }), '/find-blood')
    expect(screen.getByRole('heading', { name: 'Find blood page' })).toBeTruthy()
  })

  it('uses the same rules as email sign-up', () => {
    const now = new Date('2026-11-26T00:00:00Z')
    const form = { fullName: 'Asha K', phone: '+91 98000 00001', dateOfBirth: '1995-04-12', bloodGroup: 'B+', country: 'India', state: 'Tamil Nadu', city: 'Madurai', acceptTerms: true }
    expect(validateProfileCompletion(form, now)).toBe('')
    expect(validateProfileCompletion({ ...form, phone: '12' }, now)).toMatch(/phone/)
    expect(validateProfileCompletion({ ...form, dateOfBirth: '2010-01-01' }, now)).toMatch(/at least 18/)
    expect(validateProfileCompletion({ ...form, bloodGroup: '' }, now)).toMatch(/blood group/)
    expect(validateProfileCompletion({ ...form, city: '' }, now)).toMatch(/city/)
    expect(validateProfileCompletion({ ...form, acceptTerms: false }, now)).toMatch(/terms/)
  })

  it('only sends people back to a page on this site', () => {
    expect(safeRedirect('/find-blood?group=A%2B')).toBe('/find-blood?group=A%2B')
    expect(safeRedirect('//evil.example')).toBe('/dashboard')
    expect(safeRedirect(`/${String.fromCharCode(92)}evil.example`)).toBe('/dashboard')
    expect(safeRedirect('https://evil.example')).toBe('/dashboard')
    expect(safeRedirect(undefined)).toBe('/dashboard')
  })
})

describe('Complete your profile', () => {
  // Regression: a Google sign-up reached every page with no blood group, phone,
  // age check or accepted terms.
  it('sends a Google account there first, saves the details, then returns', async () => {
    const user = userEvent.setup()
    const setProfile = vi.fn()
    renderApp(makeAuth({ profile: googleProfile, setProfile }), '/find-blood')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Complete your profile')
    expect(screen.getByLabelText('Full name').value).toBe('Asha K')

    await user.click(screen.getByRole('button', { name: 'Save and continue' }))
    expect(screen.getByRole('alert').textContent).toMatch(/phone number/)
    expect(document.activeElement).toBe(screen.getByLabelText('Phone number'))
    expect(mocks.payload).toBeNull()

    await user.type(screen.getByLabelText('Phone number'), '+91 98000 00001')
    await user.type(screen.getByLabelText('Date of birth'), '1995-04-12')
    await user.selectOptions(screen.getByLabelText('Blood group'), 'B+')
    await user.selectOptions(screen.getByLabelText('State'), 'Tamil Nadu')
    await user.selectOptions(screen.getByLabelText('City'), 'Madurai')
    await user.click(screen.getByRole('checkbox', { name: /List me as an available donor/ }))
    await user.click(screen.getByRole('checkbox', { name: /pilot terms/ }))
    await user.click(screen.getByRole('button', { name: 'Save and continue' }))

    await waitFor(() => expect(setProfile).toHaveBeenCalled())
    expect(mocks.payload).toEqual({
      full_name: 'Asha K', phone_number: '+919800000001', date_of_birth: '1995-04-12', blood_group: 'B+',
      country: 'India', state: 'Tamil Nadu', city: 'Madurai', availability: 'Available',
    })
    expect(mocks.rpc).toBe('get_my_contact_details')
    expect(setProfile).toHaveBeenCalledWith(expect.objectContaining({ phone_number: '+919800000001', blood_group: 'B+' }))
  })

  it('leaves Settings open so a person can still download or delete their data', () => {
    renderApp(makeAuth({ profile: googleProfile }), '/settings')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Settings page')
  })

  it('lets a complete account straight through', () => {
    renderApp(makeAuth({ profile: complete }), '/find-blood')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Find blood page')
  })

  it('keeps the form and says nothing was saved when the save fails', async () => {
    mocks.result = () => ({ data: null, error: { message: 'Failed to fetch' } })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const user = userEvent.setup()
    const setProfile = vi.fn()
    renderApp(makeAuth({ profile: { ...complete, blood_group: null }, setProfile }), '/complete-profile')
    await user.selectOptions(screen.getByLabelText('Blood group'), 'B+')
    await user.click(screen.getByRole('checkbox', { name: /pilot terms/ }))
    await user.click(screen.getByRole('button', { name: 'Save and continue' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/not saved/)
    expect(setProfile).not.toHaveBeenCalled()
  })
})
