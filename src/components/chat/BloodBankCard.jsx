import { useEffect, useId, useRef, useState } from 'react'
import { Compass, Navigation, Phone } from 'lucide-react'
import { fetchReverseGeocode } from '../../lib/utils.js'
import { useT } from '../../lib/i18n.js'
import { findVerifiedBloodBanks } from '../../data/bloodBanks.js'
import CardShell from './CardShell.jsx'
import { errorClass, fieldClass, noteClass, secondaryButton } from './styles.js'

const linkClass = 'inline-flex min-h-11 items-center gap-1 rounded font-semibold hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600'

export default function BloodBankCard({ initialQuery = '', onClose, onLayout }) {
  const t = useT()
  const id = useId()
  const [query, setQuery] = useState(initialQuery)
  const [banks, setBanks] = useState(null)
  const [locating, setLocating] = useState(false)
  // English keys, translated when shown. `field` is 'query' when the search box is at fault.
  const [error, setError] = useState({ field: '', text: '' })
  const errorId = `${id}-error`
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    onLayout?.()
  }, [banks, error, onLayout])

  const searchByText = (e) => {
    e.preventDefault()
    const q = query.trim()
    if (q.length < 2) {
      setError({ field: 'query', text: 'Enter at least 2 characters (city, district, or 6-digit PIN).' })
      document.getElementById(`${id}-query`)?.focus()
      return
    }
    setError({ field: '', text: '' })
    setBanks(findVerifiedBloodBanks({ query: q, limit: 5 }))
  }

  const searchByGps = () => {
    if (!navigator.geolocation) {
      setError({ field: '', text: 'Geolocation is not supported on this device. Enter your city or PIN manually.' })
      return
    }
    setLocating(true)
    setError({ field: '', text: '' })
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        const place = await fetchReverseGeocode(coords.lat, coords.lng).catch(() => null)
        if (!mountedRef.current) return
        setBanks(findVerifiedBloodBanks({ query: place?.city || '', coords, limit: 5 }))
        setLocating(false)
      },
      () => {
        if (!mountedRef.current) return
        setLocating(false)
        setError({ field: '', text: 'Location permission denied. Please enter your city, district, or PIN code.' })
      },
      { enableHighAccuracy: false, timeout: 8000 },
    )
  }

  return (
    <CardShell title={t('Blood banks near you')} closeLabel={t('Close blood banks')} onClose={onClose}>
      <form onSubmit={searchByText} className="flex gap-2">
        <label htmlFor={`${id}-query`} className="sr-only">{t('City, district or PIN code')}</label>
        <input
          id={`${id}-query`}
          type="text"
          placeholder={t('City, district or 6-digit PIN')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-invalid={error.field === 'query' ? true : undefined}
          aria-describedby={error.field === 'query' ? errorId : undefined}
          className={`${fieldClass} min-w-0 flex-1`}
        />
        <button type="submit" className="min-h-11 min-w-11 shrink-0 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1">
          {t('Find')}
        </button>
      </form>

      <button type="button" disabled={locating} onClick={searchByGps} className={`${secondaryButton} gap-1.5`}>
        <Compass size={15} aria-hidden="true" />
        {locating ? t('Detecting location…') : t('Use my location')}
      </button>

      {error.text && <p id={errorId} role="alert" className={errorClass}>{t(error.text)}</p>}

      {banks && (
        <div role="status">
          {banks.length === 0 ? (
            <p className="text-sm text-slate-700">{t('No verified blood banks found for that location.')}</p>
          ) : (
            <>
              {/* No live stock source exists, so stock is never shown. */}
              <p className={noteClass}>{t('Call before you go to check they have the blood you need.')}</p>
              <ul className="divide-y divide-slate-100">
                {banks.map((bank) => (
                  <li key={bank.id} className="py-2.5 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium text-slate-900">{bank.name}</p>
                      {bank.distanceKm != null && (
                        <span className="shrink-0 text-xs text-slate-600">{bank.distanceKm.toFixed(1)} km</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{bank.address}</p>
                    <div className="flex flex-wrap gap-x-4">
                      {bank.contact && (
                        <a href={`tel:${bank.contact}`} className={`${linkClass} text-slate-800`}>
                          <Phone size={13} className="text-emerald-700" aria-hidden="true" />
                          {bank.contact}
                        </a>
                      )}
                      <a href={bank.directionsUrl} target="_blank" rel="noopener noreferrer" className={`${linkClass} text-red-700`}>
                        <Navigation size={13} aria-hidden="true" />
                        {t('Directions')}
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </CardShell>
  )
}
