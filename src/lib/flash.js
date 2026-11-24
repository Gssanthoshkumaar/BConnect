// A one-time message for the next page, kept in memory (never stored).
// Used when signing out moves the user before navigation state could carry
// the message, e.g. "Your account and its data were deleted."
let pending = null

export function setFlash(message) {
  pending = message
}

export function peekFlash() {
  return pending
}

export function clearFlash() {
  pending = null
}
