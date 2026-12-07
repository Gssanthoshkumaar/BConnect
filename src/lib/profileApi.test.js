import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./supabaseClient.js', () => ({ supabase: {}, isSupabaseConfigured: true }))

const { addressChange, withContactDetails } = await import('./profileApi.js')
const row = { id: 'u1', full_name: 'Asha K', city: 'Chennai' }
const client = (result) => ({ rpc: vi.fn(async () => result) })

afterEach(() => vi.restoreAllMocks())

describe('withContactDetails (phone and address are stored encrypted)', () => {
  it('adds the decrypted phone and address from get_my_contact_details', async () => {
    const c = client({ data: [{ phone_number: '+919800000001', address_line1: '12 Temple Street' }], error: null })
    const out = await withContactDetails(row, {}, c)
    expect(c.rpc).toHaveBeenCalledWith('get_my_contact_details')
    expect(out).toEqual({ ...row, phone_number: '+919800000001', address_line1: '12 Temple Street' })
  })

  it('uses what the page already knew when the call fails, so the profile never looks incomplete', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const out = await withContactDetails(row, { phone_number: '+919800000002', address_line1: null }, client({ data: null, error: { message: 'Failed to fetch' } }))
    expect(out.phone_number).toBe('+919800000002')
    expect(out.address_line1).toBeNull()
    expect(out.contact_details_unavailable).toBe(true)
  })

  it('marks the phone as unknown when the call fails and nothing was known', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const out = await withContactDetails(row, {}, client({ data: null, error: { message: 'Failed to fetch' } }))
    expect(out).toMatchObject({ phone_number: '', address_line1: null, contact_details_unavailable: true })
  })

  it('never falls back to reading the profiles columns, even if the function is missing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const c = { rpc: vi.fn(async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } })), from: vi.fn() }
    const out = await withContactDetails(row, { phone_number: '+919800000003', address_line1: null }, c)
    expect(c.from).not.toHaveBeenCalled()
    expect(out).toMatchObject({ phone_number: '+919800000003', address_line1: null })
  })

  it('leaves a missing row alone without calling the database', async () => {
    const c = client({ data: [], error: null })
    expect(await withContactDetails(null, {}, c)).toBeNull()
    expect(c.rpc).not.toHaveBeenCalled()
  })

  it('never asks the profiles table for the phone or address columns', async () => {
    const { PROFILE_COLUMNS } = await import('./utils.js')
    expect(PROFILE_COLUMNS).not.toMatch(/phone_number|address_line1|_enc/)
  })
})

// Regression: writing address_line1 = null clears the encrypted address, and a
// failed contact load leaves the form empty, so a save must not send it unasked.
describe('addressChange (only a changed address is written)', () => {
  it('sends nothing when the address is unchanged, including when it was never loaded', () => {
    expect(addressChange('12 Temple Street', '12 Temple Street')).toEqual({})
    expect(addressChange('12 Temple Street', '  12 Temple Street ')).toEqual({})
    expect(addressChange(null, '')).toEqual({})
    expect(addressChange(undefined, '   ')).toEqual({})
  })

  it('sends a new or edited address, trimmed', () => {
    expect(addressChange(null, ' 4 Lake Road ')).toEqual({ address_line1: '4 Lake Road' })
    expect(addressChange('12 Temple Street', '14 Temple Street')).toEqual({ address_line1: '14 Temple Street' })
  })

  it('sends null only when the person cleared an address they could see', () => {
    expect(addressChange('12 Temple Street', '')).toEqual({ address_line1: null })
  })
})
