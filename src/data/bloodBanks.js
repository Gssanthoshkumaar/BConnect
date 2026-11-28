/**
 * Verified hospital & blood bank directory for B Connect.
 * Derived from src/data/hospitals.js — never fabricates unverified phone numbers or stock counts.
 */
import { CITIES_AND_HOSPITALS } from './hospitals.js'

// City / district centre coordinates for distance estimation & map links.
export const CITY_COORDS = {
  Chennai: { lat: 13.0827, lng: 80.2707, state: 'Tamil Nadu' },
  Coimbatore: { lat: 11.0168, lng: 76.9558, state: 'Tamil Nadu' },
  Madurai: { lat: 9.9252, lng: 78.1198, state: 'Tamil Nadu' },
  Tiruchirappalli: { lat: 10.7905, lng: 78.7047, state: 'Tamil Nadu' },
  Salem: { lat: 11.6643, lng: 78.146, state: 'Tamil Nadu' },
  Vellore: { lat: 12.9165, lng: 79.1325, state: 'Tamil Nadu' },
  Tirunelveli: { lat: 8.7139, lng: 77.7567, state: 'Tamil Nadu' },
  Erode: { lat: 11.341, lng: 77.7172, state: 'Tamil Nadu' },
  Thanjavur: { lat: 10.787, lng: 79.1378, state: 'Tamil Nadu' },
  Thoothukudi: { lat: 8.7642, lng: 78.1348, state: 'Tamil Nadu' },
  Chengalpattu: { lat: 12.6921, lng: 79.9765, state: 'Tamil Nadu' },
  Kanchipuram: { lat: 12.8342, lng: 79.7036, state: 'Tamil Nadu' },
  Kanyakumari: { lat: 8.0883, lng: 77.5385, state: 'Tamil Nadu' },
  Dindigul: { lat: 10.3624, lng: 77.9695, state: 'Tamil Nadu' },
  Tiruppur: { lat: 11.1085, lng: 77.3411, state: 'Tamil Nadu' },
  Tiruvallur: { lat: 13.1438, lng: 79.9089, state: 'Tamil Nadu' },
  Cuddalore: { lat: 11.748, lng: 79.7714, state: 'Tamil Nadu' },
  Karur: { lat: 10.9601, lng: 78.0766, state: 'Tamil Nadu' },
  Krishnagiri: { lat: 12.5186, lng: 78.2137, state: 'Tamil Nadu' },
  Dharmapuri: { lat: 12.1211, lng: 78.1582, state: 'Tamil Nadu' },
  Nagapattinam: { lat: 10.7672, lng: 79.8449, state: 'Tamil Nadu' },
  Namakkal: { lat: 11.2189, lng: 78.1674, state: 'Tamil Nadu' },
  Nilgiris: { lat: 11.4102, lng: 76.695, state: 'Tamil Nadu' },
  Pudukkottai: { lat: 10.3833, lng: 78.8001, state: 'Tamil Nadu' },
  Ramanathapuram: { lat: 9.3639, lng: 78.8395, state: 'Tamil Nadu' },
  Sivaganga: { lat: 9.8433, lng: 78.4809, state: 'Tamil Nadu' },
  Theni: { lat: 10.0104, lng: 77.4768, state: 'Tamil Nadu' },
  Tiruvannamalai: { lat: 12.2253, lng: 79.0747, state: 'Tamil Nadu' },
  Tiruvarur: { lat: 10.7661, lng: 79.6344, state: 'Tamil Nadu' },
  Viluppuram: { lat: 11.9401, lng: 79.4861, state: 'Tamil Nadu' },
  Virudhunagar: { lat: 9.568, lng: 77.9624, state: 'Tamil Nadu' },
  Ariyalur: { lat: 11.14, lng: 79.0786, state: 'Tamil Nadu' },
  Perambalur: { lat: 11.2342, lng: 78.8807, state: 'Tamil Nadu' },
  Ranipet: { lat: 12.9277, lng: 79.319, state: 'Tamil Nadu' },
  Tenkasi: { lat: 8.9598, lng: 77.3152, state: 'Tamil Nadu' },
  Kallakurichi: { lat: 11.7384, lng: 78.9639, state: 'Tamil Nadu' },
  Mayiladuthurai: { lat: 11.1018, lng: 79.6526, state: 'Tamil Nadu' },
  Tirupathur: { lat: 12.495, lng: 78.5678, state: 'Tamil Nadu' },
  Bangalore: { lat: 12.9716, lng: 77.5946, state: 'Karnataka' },
}

// Verified public details for major regional blood banks (only well-established hospital blood centres).
const VERIFIED_DETAILS = {
  'Rajiv Gandhi Government General Hospital': {
    address: 'EVR Periyar Salai, Park Town, Chennai, Tamil Nadu 600003',
    contact: '044-25305000',
    lat: 13.0815,
    lng: 80.2772,
  },
  'Apollo Hospitals, Greams Road': {
    address: '21, Greams Lane, Off Greams Road, Chennai, Tamil Nadu 600006',
    contact: '044-28293333',
    lat: 13.0631,
    lng: 80.2518,
  },
  'Fortis Malar Hospital': {
    address: '52, 1st Main Rd, Gandhi Nagar, Adyar, Chennai, Tamil Nadu 600020',
    contact: '044-42892222',
    lat: 13.0102,
    lng: 80.2584,
  },
  'MIOT International': {
    address: '4/112, Mount Poonamallee Rd, Manapakkam, Chennai, Tamil Nadu 600089',
    contact: '044-42002288',
    lat: 13.0211,
    lng: 80.1856,
  },
  'Sri Ramachandra Medical Centre': {
    address: 'No.1, Ramachandra Nagar, Porur, Chennai, Tamil Nadu 600116',
    contact: '044-45928500',
    lat: 13.0394,
    lng: 80.1436,
  },
  'Coimbatore Medical College Hospital (CMCH)': {
    address: 'Trichy Rd, Gopalapuram, Coimbatore, Tamil Nadu 641018',
    contact: '0422-2301393',
    lat: 10.9969,
    lng: 76.9701,
  },
  'PSG Hospitals': {
    address: 'Avinashi Rd, Peelamedu, Coimbatore, Tamil Nadu 641004',
    contact: '0422-2570170',
    lat: 11.0195,
    lng: 77.0074,
  },
  'Government Rajaji Hospital': {
    address: 'Panagal Rd, Alwarpuram, Madurai, Tamil Nadu 625020',
    contact: '0452-2532535',
    lat: 9.9277,
    lng: 78.1338,
  },
  'Christian Medical College (CMC), Vellore': {
    address: 'Ida Scudder Rd, Vellore, Tamil Nadu 632004',
    contact: '0416-2281000',
    lat: 12.9246,
    lng: 79.1353,
  },
  'Narayana Health City': {
    address: '258/A, Bommasandra Industrial Area, Hosur Rd, Bengaluru, Karnataka 560099',
    contact: '080-71222222',
    lat: 12.8168,
    lng: 77.697,
  },
  'Manipal Hospital, Old Airport Road': {
    address: '98, HAL Old Airport Rd, Bengaluru, Karnataka 560017',
    contact: '080-25024444',
    lat: 12.9585,
    lng: 77.6488,
  },
}

// Common PIN code prefixes to city mapping (Tamil Nadu 600-643 & Bengaluru 560).
export function cityFromPinCode(pin) {
  const clean = String(pin || '').trim()
  if (!/^\d{6}$/.test(clean)) return null
  const prefix3 = clean.slice(0, 3)
  if (prefix3 === '600' || prefix3 === '601' || prefix3 === '602') return 'Chennai'
  if (prefix3 === '603') return 'Chengalpattu'
  if (prefix3 === '631' || prefix3 === '632') return 'Vellore'
  if (prefix3 === '641' || prefix3 === '642') return 'Coimbatore'
  if (prefix3 === '625') return 'Madurai'
  if (prefix3 === '620' || prefix3 === '621') return 'Tiruchirappalli'
  if (prefix3 === '636') return 'Salem'
  if (prefix3 === '638') return 'Erode'
  if (prefix3 === '627') return 'Tirunelveli'
  if (prefix3 === '628') return 'Thoothukudi'
  if (prefix3 === '613') return 'Thanjavur'
  if (prefix3 === '629') return 'Kanyakumari'
  if (prefix3 === '560') return 'Bangalore'
  return null
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export const VERIFIED_BLOOD_BANKS = Object.entries(CITIES_AND_HOSPITALS).flatMap(([city, hospitals]) => {
  const cityCoord = CITY_COORDS[city] || { lat: 13.0827, lng: 80.2707, state: 'Tamil Nadu' }
  return hospitals.map((name, idx) => {
    const details = VERIFIED_DETAILS[name]
    const lat = details?.lat ?? cityCoord.lat
    const lng = details?.lng ?? cityCoord.lng
    const address = details?.address ?? `${name}, ${city}, ${cityCoord.state}`
    return {
      id: `${city.toLowerCase().replace(/\s+/g, '-')}-${idx + 1}`,
      name,
      city,
      state: cityCoord.state,
      address,
      contact: details?.contact || null,
      lat,
      lng,
      // Stock is intentionally null unless a live verified inventory source exists.
      stock: null,
      stockVerifiedAt: null,
      directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${name}, ${city}`)}`,
      mapUrl: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}`,
    }
  })
})

/**
 * Finds verified blood banks matching a city/district, PIN code, or GPS coordinates.
 * Never invents fictional blood banks or stock.
 */
export function findVerifiedBloodBanks({ query = '', coords = null, limit = 5 } = {}) {
  const trimmed = String(query || '').trim()
  const pinCity = cityFromPinCode(trimmed)
  const searchCity = (pinCity || trimmed).toLowerCase()

  let refLat = coords?.lat ?? null
  let refLng = coords?.lng ?? null

  if (refLat == null && searchCity) {
    const matchedCity = Object.keys(CITY_COORDS).find(
      (c) => c.toLowerCase() === searchCity || c.toLowerCase().includes(searchCity),
    )
    if (matchedCity) {
      refLat = CITY_COORDS[matchedCity].lat
      refLng = CITY_COORDS[matchedCity].lng
    }
  }

  const withDistance = VERIFIED_BLOOD_BANKS.map((bank) => {
    const distanceKm =
      refLat != null && refLng != null ? haversineKm(refLat, refLng, bank.lat, bank.lng) : null
    const cityMatch =
      searchCity &&
      (bank.city.toLowerCase() === searchCity ||
        bank.city.toLowerCase().includes(searchCity) ||
        bank.address.toLowerCase().includes(searchCity))
    return { ...bank, distanceKm, cityMatch: Boolean(cityMatch) }
  })

  if (searchCity) {
    const exact = withDistance.filter((b) => b.cityMatch)
    if (exact.length > 0) {
      return {
        resolvedCity: pinCity || exact[0].city,
        banks: exact
          .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))
          .slice(0, limit),
      }
    }
  }

  if (refLat != null && refLng != null) {
    return {
      resolvedCity: pinCity || trimmed || null,
      banks: withDistance
        .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))
        .slice(0, limit),
    }
  }

  return { resolvedCity: null, banks: [] }
}
