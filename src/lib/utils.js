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

export const emergencyRank = {
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
}

/**
 * Calculates Haversine distance in kilometers between two GPS coordinates
 */
export function calculateHaversineDistance(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null
  const R = 6371 // Earth radius in km
  const dLat = (lat2 - lat1) * (Math.PI / 180)
  const dLon = (lon2 - lon1) * (Math.PI / 180)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  const distance = R * c
  return Math.round(distance * 10) / 10
}

/**
 * Performs reverse geocoding via OpenStreetMap Nominatim API
 * Returns { city, state, country, district }
 */
export async function fetchReverseGeocode(lat, lon) {
  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 4000)
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=12`,
      {
        headers: { 'Accept-Language': 'en' },
        signal: controller.signal,
      }
    )
    clearTimeout(timeoutId)
    if (!response.ok) throw new Error('Geocoding service unavailable')
    const data = await response.json()
    const addr = data.address || {}
    const city = addr.city || addr.town || addr.village || addr.suburb || addr.county || 'Chennai'
    const state = addr.state || 'Tamil Nadu'
    const country = addr.country || 'India'
    return { city, state, country, raw: data }
  } catch (error) {
    console.warn('Reverse geocoding fallback triggered:', error)
    return { city: 'Chennai', state: 'Tamil Nadu', country: 'India', fallback: true }
  }
}

export function getDistanceScore(distanceKm) {
  if (distanceKm == null) return 50
  if (distanceKm <= 3) return 100
  if (distanceKm <= 6) return 75
  if (distanceKm <= 12) return 50
  return 25
}

export function getAvailabilityScore(status) {
  if (status === 'Available') return 100
  if (status === 'Available Later') return 70
  return 10
}

export function getVerificationScore(verified) {
  return verified ? 100 : 45
}

export function getDonationHistoryScore(lastDonationDate, donationCount) {
  const recentDays = lastDonationDate ? (Date.now() - new Date(lastDonationDate).getTime()) / (1000 * 3600 * 24) : 999
  if (recentDays >= 90) return 100
  if (recentDays >= 60) return 70
  if (recentDays >= 30) return 40
  return 10
}

export function matchRequestToDonors(request, donors, userCoords = null) {
  return donors
    .map((donor) => {
      let computedDistance = donor.distance_km
      if (userCoords?.lat && userCoords?.lon && donor.lat && donor.lon) {
        const gpsDist = calculateHaversineDistance(userCoords.lat, userCoords.lon, donor.lat, donor.lon)
        if (gpsDist !== null) computedDistance = gpsDist
      }

      const compatible = bloodCompatibility[donor.blood_group]?.includes(request.blood_group)
      const distanceScore = getDistanceScore(computedDistance)
      const availabilityScore = getAvailabilityScore(donor.availability)
      const verificationScore = getVerificationScore(donor.verified)
      const historyScore = getDonationHistoryScore(donor.last_donation_date, donor.donation_count)
      const totalScore = (compatible ? 200 : 0) + distanceScore + availabilityScore + verificationScore + historyScore

      return {
        donor: { ...donor, distance_km: computedDistance },
        score: totalScore,
        compatible,
      }
    })
    .filter(({ compatible, donor }) => compatible && donor.availability !== 'Not Available')
    .sort((a, b) => {
      if (a.donor.verified !== b.donor.verified) return b.donor.verified - a.donor.verified
      if (a.donor.availability !== b.donor.availability) return getAvailabilityScore(b.donor.availability) - getAvailabilityScore(a.donor.availability)
      if (a.donor.distance_km !== b.donor.distance_km) return a.donor.distance_km - b.donor.distance_km
      return b.score - a.score
    })
    .map(({ donor }) => donor)
}

