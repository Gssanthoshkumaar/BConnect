const transitions = {
  DRAFT: ['REVIEWED', 'CANCELLED'],
  REVIEWED: ['MATCHED', 'CANCELLED'],
  MATCHED: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['FULFILLED', 'CANCELLED'],
  FULFILLED: [],
  CANCELLED: [],
}

const labels = {
  DRAFT: 'Awaiting coordinator review',
  REVIEWED: 'Reviewed by the partner',
  MATCHED: 'Donor match under confirmation',
  CONFIRMED: 'Match confirmed',
  FULFILLED: 'Donation fulfilled',
  CANCELLED: 'Request cancelled',
}

export function canTransition(fromStatus, toStatus) {
  return transitions[fromStatus]?.includes(toStatus) ?? false
}

export function nextCoordinatorStatus(status) {
  return transitions[status]?.find((next) => next !== 'CANCELLED') ?? null
}

export function statusLabel(status) {
  return labels[status] ?? 'Status unavailable'
}

export const pilotConsentVersion = 'pilot-v1'
