import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

// Single-page navigation keeps the previous page's scroll offset by default;
// start each new route at the top, or at the #section the link points to.
export default function ScrollToTop() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0)
      return undefined
    }
    // Pages are lazy-loaded, so keep looking for the target for a moment.
    const id = decodeURIComponent(hash.slice(1))
    let attempts = 0
    const timer = setInterval(() => {
      const target = document.getElementById(id)
      attempts += 1
      if (target) {
        target.scrollIntoView({ block: 'start' })
        clearInterval(timer)
      } else if (attempts > 40) {
        clearInterval(timer)
      }
    }, 50)
    return () => clearInterval(timer)
  }, [pathname, hash])
  return null
}
