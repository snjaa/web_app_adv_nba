// Allows 15 login/signup attempts per IP per minute.
const attempts = new Map();

export function tooManyAttempts(ip) {
  for (const [key, value] of attempts) if (value.until < Date.now()) attempts.delete(key);
  const now = Date.now();
  let entry = attempts.get(ip);
  if (!entry || entry.until < now) {
    entry = { count: 0, until: now + 60000 };
    attempts.set(ip, entry);
  }
  return ++entry.count > 15;
}

const nbaAttempts = new Map();
export function tooManyNBARequests(ip) {
  const now = Date.now();
  for (const [key, value] of nbaAttempts) if (value.until <= now) nbaAttempts.delete(key);
  const entry = nbaAttempts.get(ip) || { count: 0, until: now + 60000 };
  nbaAttempts.set(ip, entry);
  return ++entry.count > 120;
}
