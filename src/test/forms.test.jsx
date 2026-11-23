// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import RequestBloodPage from '../pages/RequestBloodPage.jsx'
import ProfilePage from '../pages/ProfilePage.jsx'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'
import { todayInIndia } from '../lib/utils.js'

const soonDate = () => { const d = new Date(Date.now() + 2 * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

const mocks = vi.hoisted(() => ({ rpc: null, update: null, orgs: null }))

vi.mock('../lib/supabaseClient.js', () => {
  const chain = (result) => {
    const builder = {
      select: () => builder,
      eq: () => builder,
      order: () => Promise.resolve(result()),
      update: (payload) => { mocks.update.payload = payload; return builder },
      single: () => Promise.resolve(mocks.update.result()),
    }
    return builder
  }
  return {
    isSupabaseConfigured: true,
    supabase: {
      rpc: (...args) => mocks.rpc(...args),
      from: (table) => (table === 'pilot_organizations' ? chain(() => mocks.orgs) : chain(() => ({}))),
    },
  }
})

beforeEach(() => {
  mocks.orgs = { data: [{ id: 'org-1', display_name: 'Verified Hospital', city: 'Chennai' }], error: null }
  mocks.rpc = vi.fn().mockResolvedValue({ data: { id: 'req-9', required_by: '2030-01-01T10:00:00Z' }, error: null })
  mocks.update = { payload: null, result: () => ({ data: { id: 'user-1', city: 'Madurai', additional_info: 'Weekends' }, error: null }) }
})
afterEach(cleanup)

describe('emergency request form', () => {
  it('announces validation errors and marks the invalid fields', async () => {
    const user = userEvent.setup()
    renderWithAuth(<RequestBloodPage />)
    await screen.findByRole('option', { name: /Verified Hospital/ })
    await user.click(screen.getByRole('button', { name: /submit for coordinator review/i }))
    expect(screen.getByRole('alert').textContent).toMatch(/fix the .*highlighted field/i)
    const patient = screen.getByRole('textbox', { name: 'Patient reference' })
    expect(patient.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(patient.getAttribute('aria-describedby')).textContent).toMatch(/patient reference/i)
    expect(mocks.rpc).not.toHaveBeenCalled()
  })

  it('submits a typed deadline through the atomic RPC and refreshes the request list', async () => {
    const user = userEvent.setup()
    const refreshRequests = vi.fn()
    renderWithAuth(<RequestBloodPage />, { auth: makeAuth({ refreshRequests }) })
    await screen.findByRole('option', { name: /Verified Hospital/ })

    await user.selectOptions(screen.getByLabelText('City'), 'Chennai')
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: soonDate() } })
    await user.type(screen.getByLabelText('Patient reference'), 'AK')
    await user.clear(screen.getByLabelText(/units/i))
    await user.type(screen.getByLabelText(/units/i), '3')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: /submit for coordinator review/i }))

    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1))
    const [fn, args] = mocks.rpc.mock.calls[0]
    expect(fn).toBe('create_pilot_request')
    expect(args.p_units).toBe(3)
    expect(args.p_partner_organization_id).toBe('org-1')
    expect(args.p_hospital_name).toBe('Rajiv Gandhi Government General Hospital')
    expect(new Date(args.p_required_by).toISOString()).toBe(args.p_required_by)
    // The chosen date is an India date, whatever the test machine's time zone.
    expect(todayInIndia(new Date(args.p_required_by))).toBe(soonDate())
    expect(args).not.toHaveProperty('required_date')
    expect((await screen.findByRole('status')).textContent).toMatch(/submitted for verified coordinator review/i)
    expect(refreshRequests).toHaveBeenCalled()
  })

  it('shows the database message when the server rejects a request', async () => {
    mocks.rpc = vi.fn().mockResolvedValue({ data: null, error: { code: '54000', message: 'Too many requests in the last hour. Contact the hospital directly.' } })
    const user = userEvent.setup()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderWithAuth(<RequestBloodPage />)
    await screen.findByRole('option', { name: /Verified Hospital/ })
    await user.selectOptions(screen.getByLabelText('City'), 'Chennai')
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: soonDate() } })
    await user.type(screen.getByLabelText('Patient reference'), 'AK')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: /submit for coordinator review/i }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/too many requests/i)
  })

  it('warns up front when no verified partner exists', async () => {
    mocks.orgs = { data: [], error: null }
    renderWithAuth(<RequestBloodPage />)
    expect((await screen.findByRole('alert')).textContent).toMatch(/no verified partner/i)
    expect(screen.getByRole('button', { name: /submit for coordinator review/i }).disabled).toBe(true)
  })
})

describe('profile editing', () => {
  it('persists notes and location before updating local state', async () => {
    const user = userEvent.setup()
    const setProfile = vi.fn()
    renderWithAuth(<ProfilePage />, { auth: makeAuth({ setProfile }) })
    await user.click(screen.getByRole('button', { name: 'Edit profile' }))
    await user.type(screen.getByLabelText(/private notes/i), 'Weekends')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(setProfile).toHaveBeenCalled())
    expect(mocks.update.payload).toMatchObject({ additional_info: 'Weekends', city: 'Chennai' })
    expect(setProfile.mock.calls[0][0]).toMatchObject({ additional_info: 'Weekends' })
    expect(screen.getByRole('button', { name: 'Edit profile' })).toBeTruthy()
  })

  it('keeps the form open and says nothing was saved when the write fails', async () => {
    mocks.update.result = () => ({ data: null, error: { message: 'Failed to fetch' } })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const user = userEvent.setup()
    const setProfile = vi.fn()
    renderWithAuth(<ProfilePage />, { auth: makeAuth({ setProfile }) })
    await user.click(screen.getByRole('button', { name: 'Edit profile' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/not saved/i)
    expect(setProfile).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy()
  })

  it('does not claim verification the donor does not have', () => {
    renderWithAuth(<ProfilePage />)
    expect(screen.queryByText(/verified donor/i)).toBeNull()
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true')
  })
})
