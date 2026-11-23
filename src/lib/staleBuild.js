// After a new deployment, the hashed page files of the previous build no longer
// exist. Someone who kept the site open and then opens another page would hit
// "Failed to fetch dynamically imported module" and see a blank screen. Vite
// reports this as a `vite:preloadError` event; reloading fetches the new build.
// A short guard prevents a reload loop if the files are missing for another
// reason (for example, the network is down).

const KEY = 'bconnect-stale-build-reload'
const GUARD_MS = 30_000

export function shouldReloadForStaleBuild(storage, now = Date.now()) {
  let last = 0
  try {
    last = Number(storage?.getItem(KEY)) || 0
  } catch {
    // Storage blocked: still allow one reload.
  }
  // No earlier reload recorded, or it was long enough ago: reload now.
  if (last && now - last < GUARD_MS) return false
  try {
    storage?.setItem(KEY, String(now))
  } catch {
    // Ignore.
  }
  return true
}

export function installStaleBuildRecovery(target = window) {
  target.addEventListener('vite:preloadError', (event) => {
    let storage = null
    try {
      storage = target.sessionStorage
    } catch {
      storage = null
    }
    if (shouldReloadForStaleBuild(storage)) {
      event.preventDefault()
      target.location.reload()
    }
  })
}
