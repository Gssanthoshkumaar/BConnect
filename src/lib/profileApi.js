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
    let { data, error } = await client.rpc('get_my_contact_details')
    // PGRST202 = the function does not exist yet: a database before migration 15
    // still has readable plain columns. Lets this code ship before the migration;
    // remove once migration 15 is live.
    if (error?.code === 'PGRST202') {
      ;({ data, error } = await client.from('profiles').select('phone_number, address_line1').eq('id', row.id).maybeSingle())
    }
    if (error) throw error
    const contact = (Array.isArray(data) ? data[0] : data) || {}
    return { ...row, phone_number: contact.phone_number ?? '', address_line1: contact.address_line1 ?? null }
  } catch (error) {
    console.warn('Contact details could not be read:', error)
    return { ...row, phone_number: fallback?.phone_number ?? '', address_line1: fallback?.address_line1 ?? null }
  }
}
