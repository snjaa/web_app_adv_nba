import { request } from '../../js/services/api.js';
import { accountStore } from '../../js/core/account.js';

const flash = 'court-account-deleted';

export async function deleteAccount() {
  const result = await request('/api/account', {}, { method: 'DELETE' });
  if (result?.ok !== true) throw Error('Could not confirm deletion. Please try again.');
  // Drop the signed-in preference writer before pagehide can requeue its snapshot.
  accountStore.set({ user: null });
  try {
    sessionStorage.removeItem('court-pending-write');
    sessionStorage.removeItem('court-pro-intent');
    localStorage.removeItem('court-appearance');
    sessionStorage.setItem(flash, '1');
  } catch {
    // A full reload still clears in-memory account state in private browsing.
  }
  history.replaceState(null, '', '/#dashboard');
  location.reload();
}

export function showDeletionNotice() {
  try {
    if (!sessionStorage.getItem(flash)) return;
    sessionStorage.removeItem(flash);
  } catch {
    return;
  }
  if (accountStore.get().user) return;
  const note = document.createElement('div');
  note.className = 'fan-toast';
  note.setAttribute('role', 'status');
  document.body.append(note);
  note.textContent = 'Account deleted successfully';
  setTimeout(() => note.remove(), 4000);
}
