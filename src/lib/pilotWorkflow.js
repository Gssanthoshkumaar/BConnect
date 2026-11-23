// Mirrors enforce_blood_request_transition in the database, which is the real
// guard; the UI uses it only to offer the next step.
const transitions = {
  DRAFT: ['REVIEWED', 'CANCELLED'],
  REVIEWED: ['MATCHED', 'CANCELLED'],
  MATCHED: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['FULFILLED', 'CANCELLED'],
  FULFILLED: [],
  CANCELLED: [],
  // Requests created before the pilot workflow; the database allows review.
  OPEN: ['REVIEWED', 'CANCELLED'],
}

const labels = {
  DRAFT: 'Awaiting coordinator review',
  REVIEWED: 'Reviewed by the partner',
  MATCHED: 'Donor match under confirmation',
  CONFIRMED: 'Match confirmed',
  FULFILLED: 'Donation fulfilled',
  CANCELLED: 'Request cancelled',
  OPEN: 'Awaiting coordinator review',
}

export function nextCoordinatorStatus(status) {
  return transitions[status]?.find((next) => next !== 'CANCELLED') ?? null
}

export function statusLabel(status) {
  return labels[status] ?? 'Status unavailable'
}
