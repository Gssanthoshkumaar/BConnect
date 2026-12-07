import { isValidBloodGroup } from './utils.js'

// Accounts made with Google arrive with only a name and an email. Until the
// details every donor gives at email sign-up are filled in (and the terms
// accepted), the signed-in pages send them to /complete-profile.
export const COMPLETE_PROFILE_PATH = '/complete-profile'

// Pages that stay open meanwhile: the form itself, and Settings so a person
// can still download or delete their data instead of finishing.
const ALWAYS_OPEN = [COMPLETE_PROFILE_PATH, '/settings']

export function needsProfileCompletion(profile) {
  if (!profile) return false
  // A phone that could not be read (get_my_contact_details failed) is unknown,
  // not missing; the database still refuses requests from incomplete profiles.
  const hasPhone = Boolean(profile.phone_number?.trim()) || profile.contact_details_unavailable === true
  return !(
    isValidBloodGroup(profile.blood_group)
    && hasPhone
    && profile.date_of_birth
    && profile.city?.trim()
  )
}

export function mustCompleteProfileFirst(profile, pathname) {
  return needsProfileCompletion(profile) && !ALWAYS_OPEN.includes(pathname)
}
