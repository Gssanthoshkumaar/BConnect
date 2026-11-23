import { describe, expect, it } from 'vitest'
import {
  buildRequiredAt,
  validateEmergencyRequest,
  validatePartnerApplication,
  validateProfileEdit,
  validateRegistrationStep,
} from './validation.js'

const now = new Date('2026-08-14T10:00:00.000Z')
const validRequest = {
  patientName: 'Asha',
  bloodGroup: 'O+',
  units: 2,
  hospitalName: 'City Hospital',
  city: 'Chennai',
  requiredAt: '2026-08-15T09:00:00.000Z',
}

describe('validateEmergencyRequest', () => {
  it('rejects a request with a past deadline', () => {
    const result = validateEmergencyRequest({ ...validRequest, requiredAt: '2020-01-01T09:00:00.000Z' }, now)
    expect(result).toEqual({ valid: false, errors: { requiredAt: 'Choose a future required date and time.' } })
  })

  it('accepts a complete request with a future deadline', () => {
    expect(validateEmergencyRequest(validRequest, now)).toEqual({ valid: true, errors: {} })
  })

  it('enforces the same limits as the database', () => {
    const { errors } = validateEmergencyRequest({
      ...validRequest,
      bloodGroup: 'O++',
      units: 11,
      patientName: 'x'.repeat(81),
      notes: 'n'.repeat(501),
      requiredAt: '2027-01-01T00:00:00.000Z',
    }, now)
    expect(Object.keys(errors).sort()).toEqual(['bloodGroup', 'notes', 'patientName', 'requiredAt', 'units'])
  })

  it('rejects fractional or zero units', () => {
    expect(validateEmergencyRequest({ ...validRequest, units: 1.5 }, now).errors.units).toBeDefined()
    expect(validateEmergencyRequest({ ...validRequest, units: 0 }, now).errors.units).toBeDefined()
  })
})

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
  it('validates partner applications against database limits', () => {
    const ok = { legalName: 'City Hospital Trust', publicName: 'City Hospital', city: 'Chennai', registrationReference: 'REG-001', attestation: true }
    expect(validatePartnerApplication(ok)).toBe('')
    expect(validatePartnerApplication({ ...ok, legalName: ' ' })).toMatch(/Legal organization name/)
    expect(validatePartnerApplication({ ...ok, attestation: false })).toMatch(/attestation/)
  })

  it('validates profile edits', () => {
    expect(validateProfileEdit({ city: 'Chennai', state: 'Tamil Nadu', country: 'India', bio: '', addressLine1: '' })).toBe('')
    expect(validateProfileEdit({ city: '', state: '', country: 'India' })).toMatch(/city/)
    expect(validateProfileEdit({ city: 'Chennai', bio: 'x'.repeat(1001) })).toMatch(/1000/)
  })
})
