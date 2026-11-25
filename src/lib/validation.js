/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
import { isValidBloodGroup } from './utils.js'

export const phonePattern = /^\+?[1-9]\d{7,14}$/
export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const MIN_PASSWORD_LENGTH = 8
const MAX_DEADLINE_DAYS = 90

/**
 * Combines the request form's date, 12-hour time, and AM/PM into an ISO
 * instant. The time is India Standard Time (UTC+05:30) on every device, so a
 * relative entering it from abroad gives the hospital the deadline they meant.
 */
export function buildRequiredAt(form) {
  if (!form.required_date) return ''
  const hour = (Number(form.required_time_hour) % 12) + (form.required_time_period === 'PM' ? 12 : 0)
  const instant = new Date(`${form.required_date}T${String(hour).padStart(2, '0')}:${form.required_time_minute}:00+05:30`)
  return Number.isNaN(instant.getTime()) ? '' : instant.toISOString()
}

export function normalisePhone(value = '') {
  return value.replace(/[\s()-]/g, '')
}

function ageOn(dateOfBirth, now) {
  const dob = new Date(`${dateOfBirth}T00:00:00`)
  if (Number.isNaN(dob.getTime())) return null
  let age = now.getFullYear() - dob.getFullYear()
  const beforeBirthday = now.getMonth() < dob.getMonth() || (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate())
  if (beforeBirthday) age -= 1
  return age
}

/** Validates one registration step; returns the first error message or ''. */
export function validateRegistrationStep(step, form, now = new Date()) {
  if (step === 1) {
    if (!form.fullName?.trim()) return 'Enter your full name.'
    if (form.fullName.trim().length > 120) return 'Keep your name under 120 characters.'
    if (!emailPattern.test(form.email?.trim() || '')) return 'Enter a valid email address.'
    if (!phonePattern.test(normalisePhone(form.phone))) return 'Enter a valid phone number with country code, for example +919876543210.'
    if ((form.password || '').length < MIN_PASSWORD_LENGTH) return `Use a password of at least ${MIN_PASSWORD_LENGTH} characters.`
    if (form.password !== form.confirmPassword) return 'Passwords do not match.'
  }
  if (step === 2) {
    if (!form.dateOfBirth) return 'Enter your date of birth.'
    const age = ageOn(form.dateOfBirth, now)
    if (age === null || age < 0) return 'Enter a valid date of birth.'
    if (age < 18) return 'Donors must be at least 18 years old.'
    if (age > 100) return 'Enter a valid date of birth.'
    if (!isValidBloodGroup(form.bloodGroup)) return 'Select your blood group.'
  }
  if (step === 3) {
    if (!form.country || !form.state?.trim() || form.state === 'Other' || !form.city?.trim() || form.city === 'Other') {
      return 'Complete your country, state, and city.'
    }
  }
  if (step === 4 && !form.acceptTerms) return 'Confirm the pilot terms and privacy notice to continue.'
  return ''
}

export function validateProfileEdit(values) {
  if ((values.addressLine1 || '').length > 200) return 'Keep the address under 200 characters.'
  if ((values.bio || '').length > 1000) return 'Keep your notes under 1000 characters.'
  if (!values.city?.trim() || values.city === 'Other') return 'Enter your city.'
  if ((values.city || '').length > 80 || (values.state || '').length > 80 || (values.country || '').length > 80) return 'Location names must be under 80 characters.'
  return ''
}

/**
 * The one-time "Complete your profile" form for accounts made with Google:
 * the same rules as email sign-up (name, phone, age 18+, blood group,
 * location, consent), so both kinds of account hold the same details.
 */
export function validateProfileCompletion(form, now = new Date()) {
  if (!form.fullName?.trim()) return 'Enter your full name.'
  if (form.fullName.trim().length > 120) return 'Keep your name under 120 characters.'
  if (!phonePattern.test(normalisePhone(form.phone))) return 'Enter a valid phone number with country code, for example +919876543210.'
  return validateRegistrationStep(2, form, now) || validateRegistrationStep(3, form, now) || validateRegistrationStep(4, form, now)
}
