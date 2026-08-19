const phonePattern = /^\+?[1-9]\d{7,14}$/;

export function validateEmergencyRequest(input, now = new Date()) {
  const errors = {};
  const requiredAt = new Date(input.requiredAt);

  if (!input.patientName?.trim()) errors.patientName = 'Enter the patient name.';
  if (!input.bloodGroup?.trim()) errors.bloodGroup = 'Choose a blood group.';
  if (!input.hospitalName?.trim()) errors.hospitalName = 'Enter the hospital or blood-bank name.';
  if (!input.city?.trim()) errors.city = 'Enter the city.';
  if (input.phoneNumber && !phonePattern.test(input.phoneNumber.replace(/[\s()-]/g, ''))) {
    errors.phoneNumber = 'Enter a valid contact number with country code.';
  }
  if (!input.requiredAt || Number.isNaN(requiredAt.getTime()) || requiredAt <= now) {
    errors.requiredAt = 'Choose a future required date and time.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}
