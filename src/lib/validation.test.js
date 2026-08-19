import { describe, expect, it } from 'vitest'
import { validateEmergencyRequest } from './validation.js'

describe('validateEmergencyRequest', () => {
  it('rejects a request with a past deadline', () => {
    const result = validateEmergencyRequest({
      patientName: 'Asha',
      bloodGroup: 'O+',
      hospitalName: 'City Hospital',
      city: 'Chennai',
      phoneNumber: '+919876543210',
      requiredAt: '2020-01-01T09:00:00.000Z',
    }, new Date('2026-08-14T10:00:00.000Z'))

    expect(result).toEqual({
      valid: false,
      errors: { requiredAt: 'Choose a future required date and time.' },
    })
  })

  it('accepts a complete request with a future deadline', () => {
    const result = validateEmergencyRequest({
      patientName: 'Asha',
      bloodGroup: 'O+',
      hospitalName: 'City Hospital',
      city: 'Chennai',
      phoneNumber: '+919876543210',
      requiredAt: '2026-08-15T09:00:00.000Z',
    }, new Date('2026-08-14T10:00:00.000Z'))

    expect(result).toEqual({ valid: true, errors: {} })
  })
})
