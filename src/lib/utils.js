/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
export const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']

/** Columns of the signed-in user's own profile that the app reads. */
export const PROFILE_COLUMNS = 'id, email, full_name, phone_number, blood_group, date_of_birth, last_donation_date, country, state, city, availability, donation_count, verified, avatar_url, address_line1, additional_info, share_address, created_at, updated_at'

export function isValidBloodGroup(value) {
  return BLOOD_GROUPS.includes(value)
}

// Donor blood group -> recipient blood groups it can be given to (red cells).
export const bloodCompatibility = {
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  'O+': ['O+', 'A+', 'B+', 'AB+'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A+', 'AB+'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B+', 'AB+'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB+'],
}

/** Donor groups whose red cells are compatible with the recipient group. */
export function compatibleDonorGroups(recipientGroup) {
  if (!isValidBloodGroup(recipientGroup)) return []
  return BLOOD_GROUPS.filter((donorGroup) => bloodCompatibility[donorGroup].includes(recipientGroup))
}

export function canDonateTo(donorGroup, recipientGroup) {
  return Boolean(bloodCompatibility[donorGroup]?.includes(recipientGroup))
}

/**
 * Reverse geocoding via OpenStreetMap Nominatim. Returns `null` when the
 * service cannot resolve a place, so callers never show a made-up city.
 */
export async function fetchReverseGeocode(lat, lon, { fetchImpl = fetch, timeoutMs = 6000 } = {}) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const params = new URLSearchParams({ format: 'json', lat: String(lat), lon: String(lon), zoom: '12' })
    const response = await fetchImpl(`https://nominatim.openstreetmap.org/reverse?${params}`, {
      headers: { 'Accept-Language': 'en' },
      signal: controller.signal,
    })
    if (!response.ok) return null
    const data = await response.json()
    const addr = data?.address || {}
    const city = addr.city || addr.town || addr.village || addr.suburb || addr.county || ''
    if (!city) return null
    return {
      city,
      state: addr.state || '',
      country: addr.country || '',
    }
  } catch (error) {
    console.warn('Reverse geocoding failed:', error)
    return null
  } finally {
    clearTimeout(timeoutId)
  }
}

/**
 * Pseudonymous directory entries that could donate to the request, verified
 * entries first. The directory carries no location coordinates, so no
 * distance ranking is attempted.
 */
export function matchRequestToDonors(request, donors) {
  return donors
    .filter((donor) => donor.availability === 'Available' && canDonateTo(donor.blood_group, request.blood_group))
    .sort((a, b) => {
      if (a.verified !== b.verified) return Number(b.verified) - Number(a.verified)
      const sameCityA = a.city && request.city && a.city.toLowerCase() === request.city.toLowerCase()
      const sameCityB = b.city && request.city && b.city.toLowerCase() === request.city.toLowerCase()
      if (sameCityA !== sameCityB) return Number(sameCityB) - Number(sameCityA)
      return (b.donation_count || 0) - (a.donation_count || 0)
    })
}

/**
 * Finds the user's city once: browser geolocation, then reverse geocoding.
 * Resolves to { city, state, country } or rejects with a message that is safe
 * to show. Only the place names are returned; coordinates are discarded.
 */
export function locateCity({ geolocation = typeof navigator === 'undefined' ? undefined : navigator.geolocation, geocode = fetchReverseGeocode } = {}) {
  return new Promise((resolve, reject) => {
    if (!geolocation) {
      reject(new Error('Location could not be detected on this device. Please choose your city manually.'))
      return
    }
    geolocation.getCurrentPosition(
      async (position) => {
        const place = await geocode(position.coords.latitude, position.coords.longitude)
        if (place) resolve(place)
        else reject(new Error('Your city could not be determined. Please choose it manually.'))
      },
      (err) => reject(new Error(err?.code === 1
        ? 'Location permission was denied. You can enable it in your browser settings.'
        : 'Could not determine your location. Please try again.')),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    )
  })
}

// Requests are coordinated by Indian hospitals, so every deadline is shown and
// entered in India Standard Time, whatever time zone the device is set to.
export const APP_TIME_ZONE = 'Asia/Kolkata'

function deviceIsInIndia() {
  try {
    return ['Asia/Kolkata', 'Asia/Calcutta'].includes(Intl.DateTimeFormat().resolvedOptions().timeZone)
  } catch {
    return true
  }
}

export function formatDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const text = date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: APP_TIME_ZONE })
  return deviceIsInIndia() ? text : `${text} IST`
}

/** Today's date in India as YYYY-MM-DD (for date inputs). */
export function todayInIndia(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export function formatRelativeTime(value, now = new Date()) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const seconds = Math.round((now.getTime() - date.getTime()) / 1000)
  if (seconds < 60) return 'Just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days} d ago`
  return date.toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: APP_TIME_ZONE })
}

/** The deadline a request carries, formatted in IST. */
export function requestDeadline(request) {
  return request?.required_by ? formatDateTime(request.required_by) : ''
}

/** localStorage that never throws (private mode, blocked storage, SSR). */
export const safeStorage = {
  get(key) {
    try {
      return typeof window === 'undefined' ? null : window.localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key, value) {
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(key, value)
    } catch {
      // Storage unavailable: preference simply is not remembered.
    }
  },
  remove(key) {
    try {
      if (typeof window !== 'undefined') window.localStorage.removeItem(key)
    } catch {
      // Ignore.
    }
  },
}

/** Turns Supabase/PostgREST errors into a message that is safe to show. */
export function friendlyError(error, fallback = 'Something went wrong. Please try again.') {
  const message = error?.message || ''
  if (!message) return fallback
  if (/failed to fetch|networkerror|load failed/i.test(message)) return 'You appear to be offline. Check your connection and try again.'
  if (/permission denied|row-level security|jwt/i.test(message)) return 'You do not have permission to do that. Sign in again and retry.'
  if (/rate limit|too many/i.test(message)) return message
  // A raw unique-constraint message (e.g. a double-submitted idempotency key)
  // names internal indexes; say what happened instead.
  if (error?.code === '23505' && /duplicate key|unique constraint/i.test(message)) return 'This was already submitted. Refresh to see it.'
  // Messages raised by our own database functions are written for users.
  if (error?.code === '22023' || error?.code === '54000' || error?.code === '23505' || error?.code === 'P0001') return message
  return fallback
}
