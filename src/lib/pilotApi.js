import { supabase } from './supabaseClient.js'
import { pilotConsentVersion } from './pilotWorkflow.js'

export async function createPilotRequest({ requesterId, organizationId, request, userAgent }) {
  const { data: consent, error: consentError } = await supabase
    .from('request_consents')
    .insert({ requester_id: requesterId, consent_version: pilotConsentVersion, user_agent: userAgent || null })
    .select('id')
    .single()
  if (consentError) throw consentError

  const { data, error } = await supabase
    .from('blood_requests')
    .insert({ ...request, requester_id: requesterId, partner_organization_id: organizationId, consent_id: consent.id, status: 'DRAFT' })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updatePilotRequestStatus(request, nextStatus) {
  const timestampField = {
    REVIEWED: 'reviewed_at',
    MATCHED: 'matched_at',
    CONFIRMED: 'confirmed_at',
    FULFILLED: 'fulfilled_at',
    CANCELLED: 'cancelled_at',
  }[nextStatus]
  const payload = { status: nextStatus, updated_at: new Date().toISOString() }
  if (timestampField) payload[timestampField] = new Date().toISOString()

  const { data, error } = await supabase
    .from('blood_requests')
    .update(payload)
    .eq('id', request.id)
    .select()
    .single()
  if (error) throw error
  return data
}
