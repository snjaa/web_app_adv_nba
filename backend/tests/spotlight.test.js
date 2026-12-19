import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { teams } from '../../frontend/js/core/theme.js';
import { featuredPlayers } from '../../frontend/js/core/featuredPlayers.js';
import { createPhotoLoader, statLine } from '../../frontend/js/components/PlayerSpotlight.js';
import worker from '../../cloudflare/worker.js';

const dal = featuredPlayers.DAL;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const active = () => true;

test('each team has one distinct player, NBA reference and full-size local portrait', async () => {
  assert.deepEqual(Object.keys(featuredPlayers).sort(), [...teams.keys()].sort());
  assert.equal(dal.name, 'Cooper Flagg');
  assert.equal(dal.reference, '1642843');
  assert.equal(dal.jersey, '32');
  for (const key of ['id', 'teamId', 'reference', 'heroImage']) {
    assert.equal(new Set(Object.values(featuredPlayers).map((p) => p[key])).size, 30);
  }
  for (const [alias, p] of Object.entries(featuredPlayers)) {
    assert.equal(p.alias, alias);
    assert.match(p.id, uuid);
    assert.match(p.teamId, uuid);
    assert.match(p.reference, /^\d+$/);
    assert.match(p.jersey, /^\d{1,2}$/);
    assert.match(p.position, /^(PG|SG|SF|PF|C)$/);
    assert.ok(p.headshot.endsWith('/' + p.reference + '.png'));
    const photo = await readFile(new URL('../../frontend' + p.heroImage, import.meta.url));
    if (p.imageKind === 'headshot') {
      assert.equal(photo.readUInt32BE(16), 1040);
      assert.equal(photo.readUInt32BE(20), 760);
    }
  }
});

test('a pre-debut season is distinct from missing values or a genuine zero', () => {
  assert.equal(statLine(dal, '2024', { points: 9 }), null);
  assert.deepEqual(statLine(dal, '2025', { points: 12.34, rebounds: 0, assists: NaN }), [
    ['PPG', '12.3'],
    ['RPG', '0.0'],
    ['APG', '—'],
  ]);
  assert.deepEqual(
    statLine(dal, '2026', null).map((x) => x[1]),
    ['—', '—', '—']
  );
});

test('image loading uses R2, then the official headshot, then logo, and stops on failure', async () => {
  const team = teams.get('DAL');
  const order = [dal.heroImage, dal.headshot, team.logo];
  for (let failures = 0; failures <= 3; failures++) {
    const calls = [];
    const load = createPhotoLoader(async (url) => {
      calls.push(url);
      if (calls.length <= failures) throw Error('offline');
      return url;
    });
    const result = await load(dal, team, active);
    assert.equal(result?.image, order[failures]);
    assert.deepEqual(calls, order.slice(0, failures + 1));
  }
});

test('rapid selection ignores late photos and shares cached and in-flight requests', async () => {
  const requests = new Map();
  const load = createPhotoLoader(
    (url) =>
      new Promise((resolve) => {
        assert.ok(!requests.has(url));
        requests.set(url, resolve);
      })
  );
  let selected = dal;
  const old = load(dal, teams.get('DAL'), () => selected === dal);
  selected = featuredPlayers.BOS;
  const latest = load(selected, teams.get('BOS'), active);
  const same = load(selected, teams.get('BOS'), active);
  requests.get(selected.heroImage)('Boston');
  requests.get(dal.heroImage)('Dallas');
  assert.equal(await old, undefined);
  assert.equal((await latest).image, 'Boston');
  assert.equal((await same).image, 'Boston');
  assert.equal((await load(dal, teams.get('DAL'), active)).image, 'Dallas');
  assert.equal(requests.size, 2);
});

test('nested R2 hero route preserves metadata and honors conditional GET without D1 or KV', async () => {
  const photo = await readFile(new URL('../../frontend' + dal.heroImage, import.meta.url));
  const tag = '"spotlight"';
  const env = {
    IMAGES: {
      get(key, { onlyIf }) {
        assert.equal(key, 'heroes/DAL/cooper-flagg.png');
        const metadata = {
          size: photo.length,
          httpEtag: tag,
          writeHttpMetadata: (h) => h.set('Content-Type', 'image/png'),
        };
        return onlyIf.get('If-None-Match') === tag ? metadata : { ...metadata, body: photo };
      },
    },
  };
  const get = (headers) =>
    worker.fetch(new Request('https://test.invalid' + dal.heroImage, { headers }), env, {});
  const response = await get();
  assert.equal(response.headers.get('Content-Type'), 'image/png');
  assert.match(response.headers.get('Cache-Control'), /max-age=/);
  assert.equal(response.headers.get('ETag'), tag);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), photo);
  assert.equal((await get({ 'If-None-Match': tag })).status, 304);
});
