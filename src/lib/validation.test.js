import { describe, expect, it } from 'vitest'
import {
  buildRequiredAt,
  validateProfileEdit,
  validateRegistrationStep,
} from './validation.js'

const now = new Date('2026-08-14T10:00:00.000Z')

describe('buildRequiredAt', () => {
  it('reads the 12-hour form fields as India Standard Time on any device', () => {
    // 12:30 AM IST on 15 Aug is 19:00 UTC on 14 Aug.
    expect(buildRequiredAt({ required_date: '2026-08-15', required_time_hour: '12', required_time_minute: '30', required_time_period: 'AM' })).toBe('2026-08-14T19:00:00.000Z')
    // 3:05 PM IST is 09:35 UTC.
    expect(buildRequiredAt({ required_date: '2026-08-15', required_time_hour: '03', required_time_minute: '05', required_time_period: 'PM' })).toBe('2026-08-15T09:35:00.000Z')
  })

  it('returns an empty string without a date', () => {
    expect(buildRequiredAt({ required_date: '' })).toBe('')
  })
})

describe('validateRegistrationStep', () => {
  const account = { fullName: 'Asha K', email: 'asha@example.com', phone: '+91 98765 43210', password: 'longenough', confirmPassword: 'longenough' }

  it('validates the account step', () => {
    expect(validateRegistrationStep(1, account)).toBe('')
    expect(validateRegistrationStep(1, { ...account, email: 'not-an-email' })).toMatch(/email/)
    expect(validateRegistrationStep(1, { ...account, phone: '12' })).toMatch(/phone/)
    expect(validateRegistrationStep(1, { ...account, password: 'short', confirmPassword: 'short' })).toMatch(/8 characters/)
    expect(validateRegistrationStep(1, { ...account, confirmPassword: 'different1' })).toMatch(/match/)
  })

  it('never accepts a malformed blood group such as O++', () => {
    const donor = { dateOfBirth: '1990-05-01', bloodGroup: 'O++' }
    expect(validateRegistrationStep(2, donor, now)).toMatch(/blood group/)
    expect(validateRegistrationStep(2, { ...donor, bloodGroup: '' }, now)).toMatch(/blood group/)
    expect(validateRegistrationStep(2, { ...donor, bloodGroup: 'O-' }, now)).toBe('')
  })

  it('requires donors to be adults', () => {
    expect(validateRegistrationStep(2, { dateOfBirth: '2010-01-01', bloodGroup: 'A+' }, now)).toMatch(/18/)
    expect(validateRegistrationStep(2, { dateOfBirth: '2008-08-15', bloodGroup: 'A+' }, now)).toMatch(/18/)
    expect(validateRegistrationStep(2, { dateOfBirth: '2008-08-14', bloodGroup: 'A+' }, now)).toBe('')
  })

  it('requires a real state and city and explicit consent', () => {
    expect(validateRegistrationStep(3, { country: 'India', state: 'Other', city: 'X' })).toMatch(/city/)
    expect(validateRegistrationStep(3, { country: 'India', state: 'Tamil Nadu', city: 'Chennai' })).toBe('')
    expect(validateRegistrationStep(4, { acceptTerms: false })).toMatch(/Confirm/)
    expect(validateRegistrationStep(4, { acceptTerms: true })).toBe('')
  })
})

describe('other forms', () => {
  it('validates profile edits', () => {
    expect(validateProfileEdit({ city: 'Chennai', state: 'Tamil Nadu', country: 'India', bio: '', addressLine1: '' })).toBe('')
    expect(validateProfileEdit({ city: '', state: '', country: 'India' })).toMatch(/city/)
    expect(validateProfileEdit({ city: 'Chennai', bio: 'x'.repeat(1001) })).toMatch(/1000/)
  })
})
