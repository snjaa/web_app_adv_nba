export const AUTH_ACTIONS = ['login', 'signup', 'logout'];

export function validCredentials(b) {
  return (
    typeof b.email === 'string' &&
    /^\S+@\S+\.\S+$/.test(b.email) &&
    b.email.length <= 200 &&
    typeof b.password === 'string' &&
    b.password.length >= 10 &&
    b.password.length <= 128
  );
}
