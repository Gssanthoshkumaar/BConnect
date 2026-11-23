/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
import { supabase } from './supabaseClient.js'

function newIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  // RFC 4122 v4 fallback for older browsers.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

/**
 * Creates the consent record and the DRAFT request in one database
 * transaction (`create_pilot_request` RPC). Passing the same idempotency key
 * on a retry returns the original request instead of creating a duplicate.
 */
export async function createPilotRequest({ organizationId, request, userAgent, idempotencyKey = newIdempotencyKey() }, client = supabase) {
  const { data, error } = await client.rpc('create_pilot_request', {
    p_partner_organization_id: organizationId,
    p_patient_name: request.patient_name,
    p_blood_group: request.blood_group,
    p_units: request.units,
    p_hospital_name: request.hospital_name,
    p_city: request.city,
    p_required_by: request.required_by,
    p_emergency_level: request.emergency_level,
    p_additional_notes: request.additional_notes ?? null,
    p_user_agent: userAgent ?? null,
    p_idempotency_key: idempotencyKey,
  })
  if (error) throw error
  return Array.isArray(data) ? data[0] : data
}

export { newIdempotencyKey }

// Stage timestamps (reviewed_at ... cancelled_at) and updated_at are set by
// the database trigger blood_requests_stamp_times, never by the browser clock.
export async function updatePilotRequestStatus(request, nextStatus, client = supabase) {
  const payload = { status: nextStatus }

  const { data, error } = await client
    .from('blood_requests')
    .update(payload)
    .eq('id', request.id)
    .select()
    .single()
  if (error) throw error
  return data
}

/** True when the protected workflow has recorded an approved match for the request. */
export async function isMatchReady(requestId, client = supabase) {
  const { data, error } = await client.rpc('coordinator_match_ready', { p_request_id: requestId })
  if (error) throw error
  return data === true
}

export async function markNotificationsRead(userId, ids, client = supabase) {
  let query = client.from('notifications').update({ status: 'read' }).eq('user_id', userId).eq('status', 'unread')
  if (ids?.length) query = query.in('id', ids)
  const { error } = await query
  if (error) throw error
}
