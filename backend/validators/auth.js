import {
  getCountryCallingCode,
  isSupportedCountry,
  parsePhoneNumberFromString,
} from 'libphonenumber-js/min';
import {
  passwordRules,
  validUsername,
  validPhone,
  usernameKey,
} from '../../frontend/js/core/signup-rules.js';

export const AUTH_ACTIONS = [
  'login',
  'signup',
  'startSignupVerification',
  'logout',
  'requestCode',
  'verifyCode',
];
export const validEmail = (value) =>
  typeof value === 'string' &&
  value.length <= 200 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
export function loginIdentity(input) {
  if (typeof input !== 'string' || input.length > 200) return null;
  const value = input.trim();
  if (validEmail(value)) return { email: value.toLowerCase() };
  if (value.startsWith('+')) {
    const phone = value.replace(/[ ()-]/g, '');
    return validPhone(phone) ? { phone } : null;
  }
  return validUsername(value) ? { username: usernameKey(value) } : null;
}
export function credentialError(body) {
  if (body.action === 'login' && !loginIdentity(body.identifier ?? body.email))
    return 'Enter your email, username or phone with country code.';
  const signup = ['signup', 'startSignupVerification'].includes(body.action);
  if (signup && !validEmail(body.email)) return 'Enter a valid email address.';
  if (typeof body.password !== 'string' || !body.password || body.password.length > 256)
    return 'Enter your password.';
  if (!signup) return '';
  if (!validUsername(body.username)) return 'Use 1–60 letters or numbers for your username.';
  if (!validPhone(body.phone)) return 'Enter a valid mobile number for the selected country.';
  const failed = passwordRules.find(([, test]) => !test(body.password));
  if (failed) return 'Password requirement: ' + failed[0] + '.';
  return body.password === body.confirmPassword ? '' : 'Passwords do not match.';
}

// Older API clients already submit an international number.
export function signupPhone(body) {
  if (body.country === undefined) return body.phone;
  if (
    typeof body.country !== 'string' ||
    !isSupportedCountry(body.country) ||
    typeof body.phone !== 'string' ||
    body.phone.length > 40
  )
    return '';
  const number = parsePhoneNumberFromString(body.phone, {
    defaultCountry: body.country,
    extract: false,
  });
  if (
    !number ||
    !number.isPossible() ||
    number.ext ||
    number.countryCallingCode !== getCountryCallingCode(body.country)
  )
    return '';
  return number.number;
}
