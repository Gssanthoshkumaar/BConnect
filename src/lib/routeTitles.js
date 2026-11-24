export const SITE_NAME = 'B Connect'

// Each page gets its own browser-tab title, so screen-reader users hear where
// they are after navigating and open tabs can be told apart (WCAG 2.4.2).
const TITLES = {
  '/': 'Find blood donors, fast',
  '/login': 'Sign in',
  '/register': 'Create account',
  '/forgot-password': 'Forgot password',
  '/reset-password': 'Reset password',
  '/dashboard': 'Dashboard',
  '/find-blood': 'Find blood',
  '/request-blood': 'Request blood',
  '/notifications': 'Notifications',
  '/profile': 'Profile and availability',
  '/settings': 'Settings and help',
  '/coordinator': 'Coordinator',
  '/privacy': 'Privacy and data use',
  '/terms': 'Pilot terms',
  '/safety': 'Emergency and eligibility guidance',
  '/partner-apply': 'Partner application',
}

export function titleFor(pathname) {
  if (TITLES[pathname]) return TITLES[pathname]
  if (pathname.startsWith('/request/')) return 'Request details'
  if (pathname.startsWith('/donor/')) return 'Donor entry'
  return 'Page not found'
}

export function documentTitle(pathname, translate = (text) => text) {
  return `${translate(titleFor(pathname))} · ${SITE_NAME}`
}
