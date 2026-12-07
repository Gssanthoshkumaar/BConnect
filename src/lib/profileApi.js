/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
import { supabase } from './supabaseClient.js'

/**
 * Adds the signed-in member's own phone and address to a profile row.
 *
 * The database stores both encrypted (migration 15) and the browser cannot
 * read those columns, so they come from get_my_contact_details(). If that call
 * fails, `fallback` (what the page already knew or just saved) is used, so a
 * slow connection never makes a complete profile look incomplete.
 */
export async function withContactDetails(row, fallback = {}, client = supabase) {
  if (!row) return row
  try {
    const { data, error } = await client.rpc('get_my_contact_details')
    if (error) throw error
    const contact = (Array.isArray(data) ? data[0] : data) || {}
    return { ...row, phone_number: contact.phone_number ?? '', address_line1: contact.address_line1 ?? null }
  } catch (error) {
    console.warn('Contact details could not be read:', error)
    return { ...row, phone_number: fallback?.phone_number ?? '', address_line1: fallback?.address_line1 ?? null }
  }
}

/**
 * The address part of a profile update: empty unless the person changed it.
 *
 * Any write that names address_line1 re-encrypts it, and null or '' clears
 * the stored address. When get_my_contact_details() fails, the page knows no
 * address and the form starts empty, so always sending the field would wipe
 * a real address the person never touched.
 */
export function addressChange(savedAddress, draftAddress) {
  const before = (savedAddress || '').trim()
  const after = (draftAddress || '').trim()
  return before === after ? {} : { address_line1: after || null }
}
