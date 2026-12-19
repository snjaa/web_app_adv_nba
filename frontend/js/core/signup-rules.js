export const passwordRules = [
  ['8–128 characters', (value) => [...value].length >= 8 && [...value].length <= 128],
  ['At least one number', (value) => /[0-9]/.test(value)],
  ['At least one symbol', (value) => /[\p{P}\p{S}]/u.test(value)],
  [
    'No quotes, backslashes, semicolons or control characters',
    (value) => !/['"\\;\p{Cc}]/u.test(value),
  ],
];
export const validUsername = (value) =>
  typeof value === 'string' && /^[\p{L}\p{N}]{1,60}$/u.test(value);
export const usernameKey = (value) => value.normalize('NFKC').toLowerCase();
export const validPhone = (value) => typeof value === 'string' && /^\+[1-9]\d{7,14}$/.test(value);
