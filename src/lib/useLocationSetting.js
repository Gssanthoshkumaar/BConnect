import { useRef, useState } from 'react'
import { locateCity, safeStorage } from './utils'

const LOCATION_KEY = 'bconnect-location'

function readSavedLocation() {
  const saved = safeStorage.get(LOCATION_KEY)
  if (!saved) return null
  try {
    const { city = '', state = '', country = '', updatedAt = null } = JSON.parse(saved)
    return city ? { city, state, country, updatedAt, enabled: true } : null
  } catch {
    safeStorage.remove(LOCATION_KEY)
    return null
  }
}

// The saved city (never coordinates) and the "use my location" dialog.
export function useLocationSetting() {
  const [showLocationModal, setShowLocationModal] = useState(false)
  const [locationStatus, setLocationStatus] = useState(null)
  const [locationInfo, setLocationInfo] = useState(readSavedLocation)
  const attemptRef = useRef(0)

  const persistLocation = ({ city, state, country }) => {
    const privacySafeLocation = { city, state, country, updatedAt: new Date().toISOString(), enabled: true }
    setLocationInfo(privacySafeLocation)
    safeStorage.set(LOCATION_KEY, JSON.stringify(privacySafeLocation))
  }

  const detectLocation = async () => {
    const attempt = ++attemptRef.current
    setLocationStatus({ type: 'loading', message: 'Finding your city…' })
    try {
      const place = await locateCity()
      if (attempt !== attemptRef.current) return // dialog was closed meanwhile
      persistLocation(place)
      setLocationStatus({ type: 'success', message: `Location set to ${place.city}.` })
      setShowLocationModal(false)
    } catch (error) {
      if (attempt !== attemptRef.current) return
      setLocationStatus({ type: 'error', message: error.message })
    }
  }

  // "Not now" in the dialog: close it and ignore any lookup still running,
  // but keep the city that is already saved.
  const closeLocationModal = () => {
    attemptRef.current += 1
    setLocationStatus(null)
    setShowLocationModal(false)
  }

  // "Forget" in the header or Settings: remove the saved city.
  const disableLocation = () => {
    attemptRef.current += 1
    safeStorage.remove(LOCATION_KEY)
    safeStorage.remove('bconnect-location-preference')
    setLocationInfo(null)
    setLocationStatus(null)
    setShowLocationModal(false)
  }

  const openLocationModal = () => {
    setLocationStatus(null)
    setShowLocationModal(true)
  }

  return { showLocationModal, locationStatus, locationInfo, detectLocation, closeLocationModal, disableLocation, openLocationModal }
}
