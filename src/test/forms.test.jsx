// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import RequestBloodPage from '../pages/RequestBloodPage.jsx'
import ProfilePage from '../pages/ProfilePage.jsx'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'
import { todayInIndia } from '../lib/utils.js'

const soonDate = () => todayInIndia(new Date(Date.now() + 2 * 86400000))

const mocks = vi.hoisted(() => ({ rpc: null, update: null }))

vi.mock('../lib/supabaseClient.js', () => {
  const chain = () => {
    const builder = {
      select: () => builder,
      eq: () => builder,
      order: () => Promise.resolve({ data: [], error: null }),
      update: (payload) => { mocks.update.payload = payload; return builder },
      single: () => Promise.resolve(mocks.update.result()),
    }
    return builder
  }
  return {
    isSupabaseConfigured: true,
    supabase: {
      rpc: (...args) => mocks.rpc(...args),
      from: () => chain(),
    },
  }
})

beforeEach(() => {
  mocks.rpc = vi.fn().mockImplementation((fn, args) => Promise.resolve({ data: { id: `req-${args.p_donor_id}`, status: 'PENDING' }, error: null }))
  mocks.update = { payload: null, result: () => ({ data: { id: 'user-1', city: 'Madurai', additional_info: 'Weekends' }, error: null }) }
})
afterEach(cleanup)

// An A+ patient can receive from O-, O+, A- and A+.
const donors = [
  { id: 'd1', name: 'Donor One', blood_group: 'O-', city: 'Madurai', availability: 'Available', verified: false },
  { id: 'd2', name: 'Donor Two', blood_group: 'A+', city: 'Chennai', availability: 'Available', verified: true },
  { id: 'd3', name: 'Donor Three', blood_group: 'O+', city: 'Chennai', availability: 'Available', verified: false },
  { id: 'd4', name: 'Donor Four', blood_group: 'A-', city: 'Salem', availability: 'Available', verified: false },
  { id: 'd5', name: 'Donor Five', blood_group: 'B+', city: 'Chennai', availability: 'Available', verified: false },
  { id: 'user-1', name: 'Asha K', blood_group: 'O+', city: 'Chennai', availability: 'Available', verified: false },
]

async function chooseDonors(user, names, auth = makeAuth({ donors })) {
  renderWithAuth(<RequestBloodPage />, { auth, route: '/request-blood' })
  await user.click(screen.getByRole('radio', { name: 'A+' }))
  for (const name of names) await user.click(screen.getByRole('checkbox', { name: new RegExp(name) }))
  await user.click(screen.getByRole('button', { name: 'Request selected donors' }))
  return screen.getByRole('dialog')
}

async function fillDialog(user, dialog) {
  await user.selectOptions(within(dialog).getByLabelText('City'), 'Chennai')
  await user.selectOptions(within(dialog).getByLabelText('Hospital / blood bank'), 'Rajiv Gandhi Government General Hospital')
  fireEvent.change(within(dialog).getByLabelText('Date needed'), { target: { value: soonDate() } })
  await user.clear(within(dialog).getByLabelText(/units/i))
  await user.type(within(dialog).getByLabelText(/units/i), '2')
}

describe('request blood page', () => {
  it('lists only compatible donors, same city first, never yourself', async () => {
    const user = userEvent.setup()
    renderWithAuth(<RequestBloodPage />, { auth: makeAuth({ donors }), route: '/request-blood' })
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(screen.getByLabelText('City where blood is needed').value).toBe('Chennai')
    await user.click(screen.getByRole('radio', { name: 'A+' }))
    const names = screen.getAllByRole('checkbox').map((box) => box.closest('label').textContent)
    expect(names).toHaveLength(4)
    expect(names[0]).toMatch(/Donor Two/)
    expect(names[1]).toMatch(/Donor Three/)
    expect(names.join()).not.toMatch(/Donor Five|Asha K/)
  })

  // Regression: asking more than one or two donors for the same patient was refused.
  it('lets you choose any number of donors, or all of them, but not donors you already asked', async () => {
    const user = userEvent.setup()
    const requests = [{ id: 'r1', requester_id: 'user-1', donor_id: 'd4', status: 'PENDING', created_at: '2026-11-24T10:00:00Z' }]
    renderWithAuth(<RequestBloodPage />, { auth: makeAuth({ donors: [...donors, { id: 'd6', name: 'Donor Six', blood_group: 'O+', city: 'Chennai', availability: 'Available', verified: false }], requests }), route: '/request-blood' })
    await user.click(screen.getByRole('radio', { name: 'A+' }))
    expect(screen.getByRole('checkbox', { name: /Donor Four/ }).disabled).toBe(true)
    expect(screen.getByRole('button', { name: 'Request selected donors' }).disabled).toBe(true)
    for (const name of ['Donor One', 'Donor Two', 'Donor Three', 'Donor Six']) await user.click(screen.getByRole('checkbox', { name: new RegExp(name) }))
    expect(screen.getByText('4 chosen')).toBeTruthy()
    await user.click(screen.getByRole('checkbox', { name: /Donor One/ }))
    await user.click(screen.getByRole('button', { name: 'Choose all (4)' }))
    expect(screen.getAllByRole('checkbox').filter((box) => box.checked)).toHaveLength(4)
    expect(screen.getByRole('checkbox', { name: /Donor Four/ }).checked).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Clear choice' }))
    expect(screen.getAllByRole('checkbox').filter((box) => box.checked)).toHaveLength(0)
  })

  it('stops the choice at 30 requests waiting for an answer', async () => {
    const user = userEvent.setup()
    // 28 requests already wait, so 2 more can go out.
    const requests = Array.from({ length: 28 }, (_, i) => ({ id: `w${i}`, requester_id: 'user-1', donor_id: `other-${i}`, status: 'PENDING', created_at: '2026-11-24T10:00:00Z' }))
    renderWithAuth(<RequestBloodPage />, { auth: makeAuth({ donors, requests }), route: '/request-blood' })
    await user.click(screen.getByRole('radio', { name: 'A+' }))
    await user.click(screen.getByRole('button', { name: 'Choose all (2)' }))
    expect(screen.getAllByRole('checkbox').filter((box) => box.checked)).toHaveLength(2)
    expect(screen.getByText('2 chosen. Up to 30 requests can wait for an answer at once.')).toBeTruthy()
    expect(screen.getAllByRole('checkbox').filter((box) => !box.checked).every((box) => box.disabled)).toBe(true)
  })

  it('opens the dialog with the chosen blood group and refuses an incomplete form', async () => {
    const user = userEvent.setup()
    const dialog = await chooseDonors(user, ['Donor Two'])
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(within(dialog).getByRole('heading', { name: 'Ask Donor Two for blood' })).toBeTruthy()
    expect(dialog.getAttribute('aria-labelledby')).toBe(within(dialog).getByRole('heading').id)
    expect(within(dialog).getByLabelText('Blood group needed').value).toBe('A+')
    expect(document.activeElement).toBe(within(dialog).getByLabelText('Blood group needed'))
    expect(within(dialog).getByText(/Never pay or accept money for blood/)).toBeTruthy()

    await user.selectOptions(within(dialog).getByLabelText('City'), '')
    await user.click(within(dialog).getByRole('button', { name: 'Send request' }))
    expect(within(dialog).getByRole('alert').textContent).toMatch(/fix the 3 highlighted fields/i)
    const date = within(dialog).getByLabelText('Date needed')
    expect(date.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(date.getAttribute('aria-describedby')).textContent).toBe('Choose the date.')
    expect(within(dialog).getByLabelText('City').getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(within(dialog).getByLabelText('City'))
    expect(mocks.rpc).not.toHaveBeenCalled()
  })

  it('sends one request per donor with the IST deadline and refreshes the lists', async () => {
    const user = userEvent.setup()
    const refreshRequests = vi.fn()
    const dialog = await chooseDonors(user, ['Donor Two', 'Donor Three'], makeAuth({ donors, refreshRequests }))
    expect(within(dialog).getByText('To: Donor Two, Donor Three')).toBeTruthy()
    await fillDialog(user, dialog)
    await user.type(within(dialog).getByLabelText('Message (optional)'), 'Ward 4')
    expect(within(dialog).getByText('6 of 500 characters')).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Send 2 requests' }))

    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(2))
    const calls = mocks.rpc.mock.calls
    expect(calls.map(([fn]) => fn)).toEqual(['send_donation_request', 'send_donation_request'])
    expect(calls.map(([, args]) => args.p_donor_id)).toEqual(['d2', 'd3'])
    for (const [, args] of calls) {
      expect(args).toMatchObject({ p_blood_group: 'A+', p_units: 2, p_hospital_name: 'Rajiv Gandhi Government General Hospital', p_city: 'Chennai', p_message: 'Ward 4' })
      expect(new Date(args.p_needed_by).toISOString()).toBe(args.p_needed_by)
      // The chosen date is an India date, whatever the test machine's time zone.
      expect(todayInIndia(new Date(args.p_needed_by))).toBe(soonDate())
    }
    expect(calls[0][1].p_idempotency_key).not.toBe(calls[1][1].p_idempotency_key)

    const status = await within(dialog).findByRole('status')
    expect(status.textContent).toMatch(/Request sent to Donor Two\. You will get an alert when they answer\./)
    expect(status.textContent).toMatch(/Request sent to Donor Three/)
    expect(within(dialog).getByRole('link', { name: 'Open alerts' }).getAttribute('href')).toBe('/notifications')
    expect(refreshRequests).toHaveBeenCalled()
  })

  it('sends to many donors with progress and sums up the result', async () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ id: `m${i}`, name: `Many ${i}`, blood_group: 'A+', city: 'Chennai', availability: 'Available', verified: false }))
    const user = userEvent.setup()
    renderWithAuth(<RequestBloodPage />, { auth: makeAuth({ donors: many }), route: '/request-blood' })
    await user.click(screen.getByRole('radio', { name: 'A+' }))
    await user.click(screen.getByRole('button', { name: 'Choose all (6)' }))
    await user.click(screen.getByRole('button', { name: 'Request selected donors' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('To: Many 0, Many 1, Many 2, Many 3 and 2 more')).toBeTruthy()
    await fillDialog(user, dialog)
    await user.click(within(dialog).getByRole('button', { name: 'Send 6 requests' }))
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(6))
    expect(new Set(mocks.rpc.mock.calls.map(([, args]) => args.p_idempotency_key)).size).toBe(6)
    expect((await within(dialog).findByRole('status')).textContent).toMatch(/Requests sent to 6 donors/)
  })

  // Regression: today with the default 12:00 PM, picked in the afternoon, said "next 30 days".
  it('says plainly when the chosen time has already passed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-07T11:30:00Z') }) // 5 PM in India
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      const dialog = await chooseDonors(user, ['Donor Two'])
      await user.selectOptions(within(dialog).getByLabelText('City'), 'Chennai')
      await user.selectOptions(within(dialog).getByLabelText('Hospital / blood bank'), 'Rajiv Gandhi Government General Hospital')
      fireEvent.change(within(dialog).getByLabelText('Date needed'), { target: { value: '2026-12-07' } })
      await user.click(within(dialog).getByRole('button', { name: 'Send request' }))
      expect(within(dialog).getByRole('alert').textContent).toMatch(/That time has already passed\. Choose a later time\./)
      expect(mocks.rpc).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('reports each donor and retries only the failed one with the same key', async () => {
    mocks.rpc = vi.fn()
      .mockResolvedValueOnce({ data: { id: 'req-1' }, error: null })
      .mockResolvedValueOnce({ data: null, error: { code: '54000', message: 'Too many requests are waiting for an answer. Wait for a reply or cancel one.' } })
      .mockResolvedValueOnce({ data: { id: 'req-2' }, error: null })
    const user = userEvent.setup()
    const dialog = await chooseDonors(user, ['Donor Two', 'Donor Three'])
    await fillDialog(user, dialog)
    await user.click(within(dialog).getByRole('button', { name: 'Send 2 requests' }))

    const report = await within(dialog).findByRole('alert')
    expect(report.textContent).toMatch(/Request sent to Donor Two/)
    expect(report.textContent).toMatch(/Not sent to Donor Three: Too many requests are waiting/)
    await user.click(within(dialog).getByRole('button', { name: 'Try again' }))

    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(3))
    const [first, second, retry] = mocks.rpc.mock.calls.map(([, args]) => args)
    expect(first.p_donor_id).toBe('d2')
    expect(retry.p_donor_id).toBe('d3')
    expect(retry.p_idempotency_key).toBe(second.p_idempotency_key)
    expect((await within(dialog).findByRole('status')).textContent).toMatch(/Request sent to Donor Three/)
  })

  it('keeps a city outside the hospital list and sends it (regression: it was dropped)', async () => {
    const user = userEvent.setup()
    renderWithAuth(<RequestBloodPage />, { auth: makeAuth({ donors }), route: '/request-blood' })
    const cityField = screen.getByLabelText('City where blood is needed')
    await user.clear(cityField)
    await user.type(cityField, 'Guwahati')
    await user.click(screen.getByRole('radio', { name: 'A+' }))
    await user.click(screen.getByRole('checkbox', { name: /Donor Two/ }))
    await user.click(screen.getByRole('button', { name: 'Request selected donors' }))
    const dialog = screen.getByRole('dialog')

    expect(within(dialog).getByLabelText('City').value).toBe('Other')
    expect(within(dialog).getByLabelText('City name').value).toBe('Guwahati')
    // No hospital list for that city, so the hospital is typed.
    expect(within(dialog).queryByLabelText('Hospital / blood bank')).toBeNull()
    await user.type(within(dialog).getByLabelText('Hospital or blood bank name'), 'Gauhati Medical College')
    fireEvent.change(within(dialog).getByLabelText('Date needed'), { target: { value: soonDate() } })
    await user.click(within(dialog).getByRole('button', { name: 'Send request' }))

    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1))
    expect(mocks.rpc.mock.calls[0][1]).toMatchObject({ p_city: 'Guwahati', p_hospital_name: 'Gauhati Medical College' })
  })

  it('lets you choose "Other city" and refuses a city name that is too short', async () => {
    const user = userEvent.setup()
    const dialog = await chooseDonors(user, ['Donor Two'])
    await user.selectOptions(within(dialog).getByLabelText('City'), 'Other')
    const name = within(dialog).getByLabelText('City name')
    expect(name.getAttribute('maxlength')).toBe('80')
    await user.type(name, 'X')
    await user.type(within(dialog).getByLabelText('Hospital or blood bank name'), 'Town Blood Bank')
    fireEvent.change(within(dialog).getByLabelText('Date needed'), { target: { value: soonDate() } })
    await user.click(within(dialog).getByRole('button', { name: 'Send request' }))

    expect(name.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(name)
    expect(document.getElementById(name.getAttribute('aria-describedby')).textContent).toBe('Enter the city of the hospital (2 to 80 characters).')
    expect(mocks.rpc).not.toHaveBeenCalled()

    await user.type(name, 'yz')
    await user.click(within(dialog).getByRole('button', { name: 'Send request' }))
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1))
    expect(mocks.rpc.mock.calls[0][1]).toMatchObject({ p_city: 'Xyz', p_hospital_name: 'Town Blood Bank' })
  })

  it('closes on Escape and gives focus back to the button that opened it', async () => {
    const user = userEvent.setup()
    await chooseDonors(user, ['Donor Two'])
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Request selected donors' }))
  })

  it('keeps Tab inside the dialog', async () => {
    const user = userEvent.setup()
    const dialog = await chooseDonors(user, ['Donor Two'])
    within(dialog).getByRole('button', { name: 'Send request' }).focus()
    await user.tab()
    expect(dialog.contains(document.activeElement)).toBe(true)
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Close' }))
    await user.tab({ shift: true })
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Send request' }))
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

  // Regression: if get_my_contact_details failed at load, the page knew no
  // address, and saving any other change sent address_line1 = null, which
  // clears the encrypted address in the database.
  it('does not send the address when the person did not change it, even if it was never loaded', async () => {
    const user = userEvent.setup()
    const setProfile = vi.fn()
    renderWithAuth(<ProfilePage />, { auth: makeAuth({ setProfile, profile: { ...makeAuth().profile, address_line1: null } }) })
    await user.click(screen.getByRole('button', { name: 'Edit profile' }))
    await user.type(screen.getByLabelText(/private notes/i), 'Weekends')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(setProfile).toHaveBeenCalled())
    expect(mocks.update.payload).toMatchObject({ additional_info: 'Weekends' })
    expect(mocks.update.payload).not.toHaveProperty('address_line1')
    expect(mocks.update.payload).not.toHaveProperty('phone_number')
  })

  it('says the phone could not be loaded instead of "Not provided" when contact details failed', () => {
    renderWithAuth(<ProfilePage />, { auth: makeAuth({ profile: { ...makeAuth().profile, phone_number: '', contact_details_unavailable: true } }) })
    expect(screen.getByText('Could not load right now')).toBeTruthy()
    expect(screen.queryByText('Not provided')).toBeNull()
  })

  it('clears the address when the person empties a field that showed it', async () => {
    const user = userEvent.setup()
    renderWithAuth(<ProfilePage />, { auth: makeAuth({ setProfile: vi.fn(), profile: { ...makeAuth().profile, address_line1: '12 Temple Street' } }) })
    await user.click(screen.getByRole('button', { name: 'Edit profile' }))
    await user.clear(screen.getByLabelText(/address line 1/i))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(mocks.update.payload).toMatchObject({ address_line1: null }))
  })

  it('sends a newly typed address', async () => {
    const user = userEvent.setup()
    renderWithAuth(<ProfilePage />, { auth: makeAuth({ setProfile: vi.fn(), profile: { ...makeAuth().profile, address_line1: null } }) })
    await user.click(screen.getByRole('button', { name: 'Edit profile' }))
    await user.type(screen.getByLabelText(/address line 1/i), '4 Lake Road')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(mocks.update.payload).toMatchObject({ address_line1: '4 Lake Road' }))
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

  it('marks and focuses the field in error, with the message beside the form (not only a toast)', async () => {
    const user = userEvent.setup()
    const setProfile = vi.fn()
    renderWithAuth(<ProfilePage />, { auth: makeAuth({ setProfile }) })
    await user.click(screen.getByRole('button', { name: 'Edit profile' }))
    const city = screen.getByLabelText('City')
    await user.selectOptions(city, '')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe('Enter your city.')
    expect(city.getAttribute('aria-invalid')).toBe('true')
    expect(city.getAttribute('aria-describedby')).toBe(alert.id)
    expect(document.activeElement).toBe(city)
    expect(screen.queryByRole('status')).toBeNull()
    expect(mocks.update.payload).toBeNull()

    // Fixing the field clears the error.
    await user.selectOptions(city, 'Chennai')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(city.getAttribute('aria-invalid')).toBeNull()
  })

  // Regression: one tap on "Available — tap to hide" took a donor out of Find blood.
  it('asks before hiding a donor, and keeps them listed by default', async () => {
    const user = userEvent.setup()
    const setProfile = vi.fn()
    renderWithAuth(<ProfilePage />, { auth: makeAuth({ setProfile }) })
    await user.click(screen.getByRole('switch', { name: 'Available — tap to hide' }))
    expect(mocks.update.payload).toBeNull()
    expect(screen.getByText(/Hide yourself from Find blood\?/)).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep me listed' }))

    await user.click(screen.getByRole('button', { name: 'Keep me listed' }))
    expect(mocks.update.payload).toBeNull()
    expect(screen.queryByText(/Hide yourself from Find blood\?/)).toBeNull()

    await user.click(screen.getByRole('switch'))
    await user.click(screen.getByRole('button', { name: 'Yes, hide me' }))
    await waitFor(() => expect(setProfile).toHaveBeenCalled())
    expect(mocks.update.payload).toEqual({ availability: 'Unavailable' })
  })

  it('does not claim verification the donor does not have', () => {
    renderWithAuth(<ProfilePage />)
    expect(screen.queryByText(/verified donor/i)).toBeNull()
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true')
  })
})
