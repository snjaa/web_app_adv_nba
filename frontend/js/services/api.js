export async function request(path, data, { signal, onResponse, method } = {}) {
  const timeout = AbortSignal.timeout(30000);
  signal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const response = await fetch(path, {
    method: method ?? (data === undefined ? 'GET' : 'POST'),
    credentials: 'same-origin',
    signal,
    headers: data === undefined ? {} : { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  onResponse?.(response);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
  return result;
}
export const auth = {
  signIn: (identifier, password) => request('/api/auth', { action: 'login', identifier, password }),
  signUp: (fields) => request('/api/auth', { ...fields, action: 'signup' }),
  signOut: () => request('/api/auth', { action: 'logout' }),
};
