import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { documentTitle } from '../lib/routeTitles.js'

export default function RouteTitle() {
  const { pathname } = useLocation()
  useEffect(() => {
    document.title = documentTitle(pathname)
  }, [pathname])
  return null
}
