import { supabase } from './supabaseClient.js'
import { todayInIndia } from './utils.js'

// Typing this word is the confirmation for deleting an account.
export const DELETE_CONFIRMATION = 'DELETE'

/** Everything the database holds about the signed-in user (export_my_data RPC). */
export async function exportMyData(client = supabase) {
  const { data, error } = await client.rpc('export_my_data')
  if (error) throw error
  return data
}

/**
 * Erases the signed-in user (delete_my_account RPC). The database refuses,
 * with a message written for the user, while one of their requests is still
 * waiting or accepted, or while a partner hospital keeps a record from the
 * earlier hospital pilot.
 */
export async function deleteMyAccount(client = supabase) {
  const { error } = await client.rpc('delete_my_account')
  if (error) throw error
}

export function exportFileName(now = new Date()) {
  return `b-connect-my-data-${todayInIndia(now)}.json`
}

/** Saves `data` as a JSON file through the browser's normal download. */
export function saveJson(data, fileName) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Revoke after the click has been handled, or some browsers cancel the save.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
