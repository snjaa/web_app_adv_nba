import { usernameKey, validUsername } from '../../frontend/js/core/signup-rules.js';

// Search never selects account credentials, contact information or preferences.
export const publicFields = `
 CASE WHEN u.display_name IS NOT NULL AND length(u.display_name) BETWEEN 1 AND 60
  AND instr(u.display_name,'@')=0 AND u.display_name NOT GLOB '*[+:/]*'
  AND (u.display_name GLOB '*[^0-9 -]*' OR u.display_name=u.username_key)
  THEN u.display_name END AS displayName,
 CASE WHEN p.avatar_path LIKE '/avatars/%' AND instr(p.avatar_path,'..')=0
  THEN p.avatar_path END AS avatar`;

export function searchTerm(raw) {
  if (typeof raw !== 'string' || raw.length > 160) return null;
  const key = usernameKey(raw.trim().replace(/^@/, '').trim());
  return validUsername(key) ? key : null;
}

// Bounded edit distance with adjacent transpositions. Only cells within k of
// the diagonal can contribute to a match. Work on code points, including Cyrillic.
function distance(a, b, k) {
  if (Math.abs(a.length - b.length) > k) return k + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i),
    older;
  for (let i = 1; i <= a.length; i++) {
    const row = Array(b.length + 1).fill(k + 1);
    row[0] = i;
    for (let j = Math.max(1, i - k); j <= Math.min(b.length, i + k); j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + Number(a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        row[j] = Math.min(row[j], older[j - 2] + 1);
    }
    older = prev;
    prev = row;
  }
  return prev[b.length];
}

const visible = ` FROM users u WHERE u.id <> ?1 AND u.username_key IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM arena_blocks
 WHERE (owner=?1 AND target=u.id) OR (owner=u.id AND target=?1))`;

export async function findUsers(db, id, q, exact) {
  // Exact submissions use the unique username index. Suggestions only run on a miss.
  let found = exact
    ? await db.all(
        `SELECT u.id,u.username_key username ${visible} AND u.username_key=?2 LIMIT 1`,
        id,
        q
      )
    : [];
  if (!found.length)
    found = await db.all(
      `SELECT u.id, u.username_key username ${visible}
    AND instr(u.username_key,?2)>0
    ORDER BY CASE WHEN u.username_key=?2 THEN 0 WHEN instr(u.username_key,?2)=1 THEN 1 ELSE 2 END,
      length(u.username_key),u.username_key LIMIT 6`,
      id,
      q
    );
  const chars = Array.from(q),
    n = chars.length;
  if (!(exact && found[0]?.username === q) && found.length < 6 && n >= 3) {
    const limit = n >= 6 ? 2 : 1;
    // k edits can disrupt at most 2k chunks (a swap may span a boundary).
    // Filter in SQL first, and fetch public profiles only for the final six.
    const count = 2 * limit + 1;
    const chunks = Array.from({ length: count }, (_, i) =>
      chars.slice(Math.floor((i * n) / count), Math.floor(((i + 1) * n) / count)).join('')
    );
    const matches = chunks
      .map((_, i) => 'instr(substr(u.username_key,1,?3),?' + (i + 4) + ')>0')
      .join(' OR ');
    const candidates = await db.all(
      `SELECT u.id, u.username_key username ${visible}
      AND length(u.username_key)>=?2 AND (${matches})
      ORDER BY abs(length(u.username_key)-?3+${limit}), u.username_key LIMIT 512`,
      id,
      n - limit,
      n + limit,
      ...chunks
    );
    const similar = [];
    for (const u of candidates) {
      if (u.username.includes(q)) continue;
      const name = Array.from(u.username);
      let rank = distance(chars, name, limit);
      if (rank > limit) {
        if (n < 4 || name.length <= n || distance(chars, name.slice(0, n), 1) > 1) continue;
        rank = 3;
      }
      similar.push({ id: u.id, rank });
    }
    similar.sort((a, b) => a.rank - b.rank);
    found.push(...similar.slice(0, 6 - found.length));
  }
  if (!found.length) return [];
  const ids = found.map((u) => u.id);
  const rows = await db.all(
    `SELECT u.id,u.username_key username,${publicFields},
    CASE WHEN l.accepted=1 THEN 'friend' WHEN l.sender=?1 THEN 'outgoing'
      WHEN l.recipient=?1 THEN 'incoming' ELSE 'none' END relation, l.requested_at requestedAt
    FROM users u LEFT JOIN arena_profiles p ON p.id=u.id
    LEFT JOIN arena_links l ON (l.sender=?1 AND l.recipient=u.id) OR (l.sender=u.id AND l.recipient=?1)
    WHERE u.id IN (${ids.map((_, i) => '?' + (i + 2)).join(',')})`,
    id,
    ...ids
  );
  return rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}
