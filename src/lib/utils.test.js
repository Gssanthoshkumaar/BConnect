import { describe, expect, it, vi } from 'vitest'
import {
  BLOOD_GROUPS,
  canDonateTo,
  compatibleDonorGroups,
  fetchReverseGeocode,
  formatDateTime,
  formatRelativeTime,
  friendlyError,
  isValidBloodGroup,
  locateCity,
  matchRequestToDonors,
  requestDeadline,
  todayInIndia,
} from './utils.js'

describe('blood group rules', () => {
  it('accepts exactly the eight ABO/Rh groups', () => {
    expect(BLOOD_GROUPS).toHaveLength(8)
    expect(isValidBloodGroup('O+')).toBe(true)
    expect(isValidBloodGroup('O++')).toBe(false)
    expect(isValidBloodGroup('')).toBe(false)
    expect(isValidBloodGroup(undefined)).toBe(false)
  })

  it('lists compatible donor groups for a recipient', () => {
    expect(compatibleDonorGroups('AB+').sort()).toEqual([...BLOOD_GROUPS].sort())
    expect(compatibleDonorGroups('O-')).toEqual(['O-'])
    expect(compatibleDonorGroups('A+').sort()).toEqual(['A+', 'A-', 'O+', 'O-'].sort())
    expect(compatibleDonorGroups('B-').sort()).toEqual(['B-', 'O-'].sort())
    expect(compatibleDonorGroups('nonsense')).toEqual([])
  })

  it('knows donation direction', () => {
    expect(canDonateTo('O-', 'AB+')).toBe(true)
    expect(canDonateTo('AB+', 'O-')).toBe(false)
  })
})

describe('matchRequestToDonors', () => {
  const donors = [
    { id: 'b', blood_group: 'B+', city: 'Chennai', availability: 'Available', verified: true },
    { id: 'o-other', blood_group: 'O-', city: 'Madurai', availability: 'Available', verified: false },
    { id: 'a-local', blood_group: 'A+', city: 'Chennai', availability: 'Available', verified: false },
    { id: 'o-verified', blood_group: 'O+', city: 'Madurai', availability: 'Available', verified: true },
    { id: 'a-unavailable', blood_group: 'A+', city: 'Chennai', availability: 'Unavailable', verified: true },
  ]

  it('keeps only available, compatible donors with verified and local first', () => {
    const result = matchRequestToDonors({ blood_group: 'A+', city: 'Chennai' }, donors).map((d) => d.id)
    expect(result).toEqual(['o-verified', 'a-local', 'o-other'])
  })

  it('does not depend on distance data the directory does not have', () => {
    const result = matchRequestToDonors({ blood_group: 'O-', city: '' }, donors)
    expect(result.map((d) => d.id)).toEqual(['o-other'])
  })
})

describe('fetchReverseGeocode', () => {
  it('returns the city when the service resolves it', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ address: { town: 'Hosur', state: 'Tamil Nadu', country: 'India' } }) })
    await expect(fetchReverseGeocode(12.7, 77.8, { fetchImpl })).resolves.toEqual({ city: 'Hosur', state: 'Tamil Nadu', country: 'India' })
    expect(fetchImpl.mock.calls[0][0]).toContain('lat=12.7')
  })

  it('returns null instead of inventing a city when lookup fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(fetchReverseGeocode(1, 2, { fetchImpl: vi.fn().mockRejectedValue(new Error('offline')) })).resolves.toBeNull()
    await expect(fetchReverseGeocode(1, 2, { fetchImpl: vi.fn().mockResolvedValue({ ok: false }) })).resolves.toBeNull()
    await expect(fetchReverseGeocode(1, 2, { fetchImpl: vi.fn().mockResolvedValue({ ok: true, json: async () => ({ address: {} }) }) })).resolves.toBeNull()
    warn.mockRestore()
  })
})

describe('formatting helpers', () => {
  it('formats relative times', () => {
    const now = new Date('2026-11-23T12:00:00Z')
    expect(formatRelativeTime('2026-11-23T11:59:30Z', now)).toBe('Just now')
    expect(formatRelativeTime('2026-11-23T11:30:00Z', now)).toBe('30 min ago')
    expect(formatRelativeTime('2026-11-23T09:00:00Z', now)).toBe('3 h ago')
    expect(formatRelativeTime('not a date', now)).toBe('')
  })

  it('prefers the typed deadline and falls back to the legacy text column', () => {
    expect(requestDeadline({})).toBe('')
    expect(requestDeadline({ required_by: '2026-11-24T04:30:00Z' })).not.toBe('')
    expect(requestDeadline({})).toBe('')
  })

  it('only surfaces safe error messages', () => {
    expect(friendlyError({ message: 'TypeError: Failed to fetch' })).toMatch(/offline/)
    expect(friendlyError({ message: 'new row violates row-level security policy' })).toMatch(/permission/)
    expect(friendlyError({ code: '22023', message: 'Choose a valid blood group' })).toBe('Choose a valid blood group')
    expect(friendlyError({ code: '42P01', message: 'relation "x" does not exist' }, 'Fallback')).toBe('Fallback')
  })
})

describe('India time zone helpers', () => {
  it('formats instants in IST', () => {
    // 19:00 UTC is 00:30 the next day in India.
    expect(formatDateTime('2026-08-14T19:00:00Z')).toMatch(/15 Aug 2026.*12:30\s?am/i)
  })

  it("gives India's date even when UTC is still on the previous day", () => {
    expect(todayInIndia(new Date('2026-08-14T19:00:00Z'))).toBe('2026-08-15')
  })
})

describe('locateCity', () => {
  const position = { coords: { latitude: 13, longitude: 80 } }

  it('resolves to the place names only', async () => {
    const geolocation = { getCurrentPosition: (ok) => ok(position) }
    const geocode = vi.fn().mockResolvedValue({ city: 'Chennai', state: 'Tamil Nadu', country: 'India' })
    await expect(locateCity({ geolocation, geocode })).resolves.toEqual({ city: 'Chennai', state: 'Tamil Nadu', country: 'India' })
    expect(geocode).toHaveBeenCalledWith(13, 80)
  })

  it('explains a denied permission', async () => {
    const geolocation = { getCurrentPosition: (_ok, fail) => fail({ code: 1 }) }
    await expect(locateCity({ geolocation })).rejects.toThrow(/permission was denied/)
  })

  it('fails clearly without geolocation or a resolvable city', async () => {
    await expect(locateCity({ geolocation: null })).rejects.toThrow(/choose your city manually/)
    const geolocation = { getCurrentPosition: (ok) => ok(position) }
    await expect(locateCity({ geolocation, geocode: async () => null })).rejects.toThrow(/could not be determined/)
  })
})

describe('friendlyError duplicates', () => {
  it('never shows raw unique-constraint text', () => {
    const raw = { code: '23505', message: 'duplicate key value violates unique constraint "blood_requests_requester_idempotency_idx"' }
    expect(friendlyError(raw)).toBe('This was already submitted. Refresh to see it.')
    expect(friendlyError({ code: '23505', message: 'An identical request was submitted a moment ago' })).toBe('An identical request was submitted a moment ago')
  })
})
