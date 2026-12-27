import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { adapter, setup } from '../arena/local.js';
import { Store } from '../arena/store.js';
import { Hub } from '../arena/hub.js';
import { friendColors } from '../../frontend/pages/arena/FriendArt.js';
import { teams, contrast, generateTheme } from '../../frontend/js/core/theme.js';

function fixture(t, names) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  setup(db);
  const insert = db.prepare('INSERT INTO users(id,username_key,display_name) VALUES(?,?,?)');
  for (const n of ['owner', ...names]) insert.run(n, n.toLowerCase(), n);
  return { db, store: new Store(adapter(db)) };
}

test('D1 upgrade preserves existing links and only exposes public fields', async (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const migrate = (file) =>
    db.exec(readFileSync(new URL('../../migrations/' + file + '.sql', import.meta.url), 'utf8'));
  for (const file of [
    '0001_cloudflare_schema',
    '0003_signup_identity',
    '0004_signup_sms',
    '0005_arena',
  ])
    migrate(file);
  for (const id of ['a', 'b', 'c'])
    db.prepare(
      'INSERT INTO users(id,email,salt,password_hash,username_key,display_name) VALUES(?,?,?,?,?,?)'
    ).run(id, id + '@example.test', 'privateSalt', 'privateHash', 'coach' + id, 'Coach ' + id);
  db.exec("INSERT INTO arena_links VALUES('a','b',0),('a','c',1)");
  migrate('0006_arena_friends');
  db.exec(
    "INSERT INTO arena_profiles(id,avatar_path) VALUES('a','/avatars/avatar.webp'),('c','/private/info')"
  );
  const store = new Store(adapter(db));
  const before = await store.contacts('b');
  assert.equal(before[0].requestedAt, null);
  assert.equal(before[0].avatar, '/avatars/avatar.webp');
  assert.equal(before[0].displayName, 'Coach a');
  await store.social('b', 'a', 'accept', null);
  assert.equal(await store.relation('a', 'b'), 'friend');
  assert.equal(await store.relation('a', 'c'), 'friend');
  const result = await store.search('b', 'coach');
  assert.equal(result.find((x) => x.id === 'c').avatar, null);
  assert.doesNotMatch(
    JSON.stringify([before, result]),
    /@example|private|salt|password|phone|preferences|email/
  );
});

test('Username matches rank exact, prefix, substring and typo, with a hard six-result limit', async (t) => {
  const { store } = fixture(t, [
    'sanjaa',
    'sanjaa2',
    'xsanjaa',
    'sanaja',
    'sanja',
    'тэмүүлэн',
    'san1',
    'san2',
    'san3',
    'san4',
  ]);
  const names = async (q, exact) => (await store.search('owner', q, exact)).map((u) => u.username);
  assert.deepEqual((await names('  @SAnjAa  ')).slice(0, 3), ['sanjaa', 'sanjaa2', 'xsanjaa']);
  assert.deepEqual(await names('sanjaa', true), ['sanjaa']);
  assert.ok((await names('sanjja', true)).includes('sanjaa'));
  assert.deepEqual(await names('ТЭМҮҮЛЭН', true), ['тэмүүлэн']);
  assert.ok((await names('sanjaa')).includes('sanaja'));
  assert.equal((await names('s')).length, 6);
  assert.deepEqual(await names('missinguser', true), []);
  assert.ok(!(await names('owner')).includes('owner'));
  await store.social('sanjaa', 'owner', 'block');
  assert.ok(!(await names('sanjaa')).includes('sanjaa'));
  for (const q of ['', ' @ ', null, 'a%', 'x'.repeat(61), "' OR 1=1 --"])
    assert.throws(() => store.search('owner', q));
});

test('Only the right party can change a current invitation, including races and retries', async (t) => {
  const { store, db } = fixture(t, ['b', 'c']);
  await assert.rejects(store.social('owner', 'owner', 'add'));
  await assert.rejects(store.social('owner', 'missing', 'add'));
  const pair = await Promise.allSettled([
    store.social('owner', 'b', 'add'),
    store.social('b', 'owner', 'add'),
  ]);
  assert.deepEqual(
    pair.map((p) => p.status),
    ['fulfilled', 'rejected']
  );
  const [u] = await store.contacts('owner');
  assert.equal(u.relation, 'outgoing');
  assert.ok(u.requestedAt > 0);
  assert.equal((await store.search('b', 'owner'))[0].relation, 'incoming');
  await assert.rejects(store.social('b', 'owner', 'cancel'));
  await assert.rejects(store.social('owner', 'b', 'decline'));
  await assert.rejects(store.social('c', 'owner', 'accept'));
  await store.social('owner', 'b', 'cancel', u.requestedAt);
  await store.social('owner', 'b', 'add');
  db.prepare('UPDATE arena_links SET requested_at=?').run(u.requestedAt + 1);
  await assert.rejects(store.social('b', 'owner', 'accept', u.requestedAt));
  await store.social('b', 'owner', 'accept', u.requestedAt + 1);
  for (const op of ['cancel', 'accept', 'decline', 'add'])
    await assert.rejects(store.social('owner', 'b', op));
  assert.equal(await store.relation('owner', 'b'), 'friend');
});

test('Search rate limit is shared across sockets and returns correlated results', async (t) => {
  const { db } = fixture(t, ['a', 'b']);
  const packets = [];
  const client = { id: 'owner', send: (m) => packets.push(m) };
  const hub = new Hub({ db: adapter(db), clients: () => [client, { id: 'a' }] });
  for (let i = 0; i < 18; i++)
    await hub.command({ ...client }, { seq: i + 1, action: 'search', query: 'a', reply: true });
  assert.equal(packets.at(-1).replyTo, 18);
  assert.equal(packets.at(-1).rows[0].activity, 'Online');
  await assert.rejects(hub.command(client, { action: 'search', query: 'a' }), /Too many searches/);
  hub.limitSearch('a');
});

test('Light and dark friend actions and accents stay readable across every team', () => {
  assert.equal(teams.size, 30);
  for (const team of teams.values())
    for (const dark of [true, false]) {
      const palette = generateTheme(team, dark),
        vars = friendColors(team, dark);
      assert.ok(
        contrast(vars['--fr-accent'] || palette.accent, palette.surface) >= 4.5,
        team.alias
      );
      assert.ok(contrast(vars['--fr-accept'] || palette.button, '#ffffff') >= 4.5, team.alias);
      assert.ok(contrast(vars['--fr-seam'], palette.button) >= 4.5);
      if (['CHI', 'HOU', 'TOR'].includes(team.alias)) assert.equal(vars['--fr-accept'], '#087443');
    }
});
