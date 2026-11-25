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

export { newIdempotencyKey }

export async function markNotificationsRead(userId, ids, client = supabase) {
  let query = client.from('notifications').update({ status: 'read' }).eq('user_id', userId).eq('status', 'unread')
  if (ids?.length) query = query.in('id', ids)
  const { error } = await query
  if (error) throw error
}
