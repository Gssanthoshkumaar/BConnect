import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { documentTitle } from '../lib/routeTitles.js'
import { useT } from '../lib/i18n.js'

export default function RouteTitle() {
  const { pathname } = useLocation()
  const t = useT()
  useEffect(() => {
    document.title = documentTitle(pathname, t)
  }, [pathname, t])
  return null
}
