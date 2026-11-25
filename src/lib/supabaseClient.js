/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
import { createClient } from '@supabase/supabase-js'
import { captureAuthReturnError } from './authReturn.js'

// Before the client reads the address bar: a failed Google sign-in or an
// expired email link must reach the login page with a message.
captureAuthReturnError()

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://placeholder.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'placeholder-key'

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})

// Password-reset links fire PASSWORD_RECOVERY while the client starts up,
// which can be before the (lazy) reset page mounts. Remember it here so the
// reset form opens only from a real reset link, never from an ordinary
// signed-in session on a shared or unattended device.
let passwordRecovery = false
supabase.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') passwordRecovery = true
  else if (event === 'SIGNED_OUT') passwordRecovery = false
})
export const isPasswordRecovery = () => passwordRecovery
export const endPasswordRecovery = () => { passwordRecovery = false }

export const isSupabaseConfigured = Boolean(
  import.meta.env.VITE_SUPABASE_URL &&
  import.meta.env.VITE_SUPABASE_ANON_KEY &&
  !import.meta.env.VITE_SUPABASE_URL.includes('placeholder') &&
  !import.meta.env.VITE_SUPABASE_URL.includes('your-project-ref') &&
  !import.meta.env.VITE_SUPABASE_ANON_KEY.includes('your-actual-anon-key')
)

