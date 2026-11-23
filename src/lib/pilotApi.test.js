import { describe, expect, it, vi } from 'vitest'
import { createPilotRequest, isMatchReady, markNotificationsRead, newIdempotencyKey } from './pilotApi.js'

const request = {
  patient_name: 'AK',
  blood_group: 'A-',
  units: 2,
  hospital_name: 'City Hospital',
  city: 'Chennai',
  required_by: '2026-12-01T10:00:00.000Z',
  emergency_level: 'HIGH',
  additional_notes: null,
}

describe('createPilotRequest', () => {
  it('creates consent and request through one atomic RPC with an idempotency key', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { id: 'req-1', status: 'DRAFT' }, error: null })
    const from = vi.fn()
    const result = await createPilotRequest({ organizationId: 'org-1', request, userAgent: 'test', idempotencyKey: 'key-1' }, { rpc, from })
    expect(result).toEqual({ id: 'req-1', status: 'DRAFT' })
    expect(from).not.toHaveBeenCalled()
    expect(rpc).toHaveBeenCalledWith('create_pilot_request', expect.objectContaining({
      p_partner_organization_id: 'org-1',
      p_blood_group: 'A-',
      p_units: 2,
      p_required_by: '2026-12-01T10:00:00.000Z',
      p_idempotency_key: 'key-1',
    }))
    // The legacy untyped column is no longer sent.
    expect(JSON.stringify(rpc.mock.calls[0][1])).not.toContain('required_date')
  })

  it('reuses the caller-supplied key so a retry cannot duplicate the request', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ id: 'req-1' }], error: null })
    await createPilotRequest({ organizationId: 'org', request, idempotencyKey: 'same' }, { rpc })
    await createPilotRequest({ organizationId: 'org', request, idempotencyKey: 'same' }, { rpc })
    expect(rpc.mock.calls[0][1].p_idempotency_key).toBe(rpc.mock.calls[1][1].p_idempotency_key)
  })

  it('throws the database error', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: '22023', message: 'Choose a valid blood group' } })
    await expect(createPilotRequest({ organizationId: 'org', request }, { rpc })).rejects.toMatchObject({ code: '22023' })
  })

  it('generates distinct UUID keys', () => {
    const a = newIdempotencyKey()
    const b = newIdempotencyKey()
    expect(a).toMatch(/^[0-9a-f-]{36}$/)
    expect(a).not.toBe(b)
  })
})

describe('coordinator and notification helpers', () => {
  it('reports match readiness from the database', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null })
    await expect(isMatchReady('req-1', { rpc })).resolves.toBe(true)
    expect(rpc).toHaveBeenCalledWith('coordinator_match_ready', { p_request_id: 'req-1' })
  })

  it('marks only the signed-in user’s unread notifications as read', async () => {
    const calls = []
    const builder = {
      update: (v) => { calls.push(['update', v]); return builder },
      eq: (k, v) => { calls.push(['eq', k, v]); return builder },
      in: (k, v) => { calls.push(['in', k, v]); return builder },
      then: (resolve) => resolve({ error: null }),
    }
    await markNotificationsRead('user-1', ['n1', 'n2'], { from: () => builder })
    expect(calls).toEqual([
      ['update', { status: 'read' }],
      ['eq', 'user_id', 'user-1'],
      ['eq', 'status', 'unread'],
      ['in', 'id', ['n1', 'n2']],
    ])
  })
})
