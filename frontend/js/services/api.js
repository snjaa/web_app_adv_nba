export async function request(path, data, { signal } = {}) {
  const response = await fetch(path, {
    method: data === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    signal,
    headers: data === undefined ? {} : { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
  return result;
}
export const auth = {
  signIn: (email, password) => request('/api/auth', { action: 'login', email, password }),
  signUp: (email, password) => request('/api/auth', { action: 'signup', email, password }),
  signOut: () => request('/api/auth', { action: 'logout' }),
};
