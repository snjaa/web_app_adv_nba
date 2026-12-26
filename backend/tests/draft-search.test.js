import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { draftIndex } from '../../frontend/pages/data-explorer/draft-index.js';

const data = JSON.parse(
  await readFile(
    new URL('../../frontend/pages/data-explorer/draft-classes.json', import.meta.url),
    'utf8'
  )
);
const index = draftIndex(data);

test('Global search covers unopened draft classes and preserves original selections', () => {
  assert.equal(index.incomplete, false);
  assert.equal(index.byPick.size, Object.values(data.years).flat().length);
  for (const [query, key] of [
    ['Stephen Curry', '2009:7'],
    ['LeBron James', '2003:1'],
    ['  luka    DONCIC ', '2018:3'],
    ['Luka Dončić', '2018:3'],
    ['Cooper Flagg', '2025:1'],
    ['joKić', '2014:41'],
    ['jokic', '2014:41'],
    ['Kobe Bryant', '1996:13'],
  ])
    assert.equal(index.find(query, '2026')[0].key, key, query);
  assert.equal(index.find('Luka Doncic', '2026')[0].original, 'ATL');
  assert.equal(index.find('Kobe Bryant', '2026')[0].ref, 977);
  assert.equal(index.find('  ', '2009', '2').length, 30);
  assert.equal(index.find('Curry', '2026', '2')[0].key, '2007:51');
  assert.deepEqual(index.find('nonexistentplayer', '2026'), []);
});
test('Name relevance precedes teams, then newer years and lower picks win ties', () => {
  const i = draftIndex({
    clubs: { ABC: 'James City', XYZ: 'New Town' },
    years: {
      2020: [
        [1, 1, 'James Smith', 'G', 'ABC'],
        [1, 2, 'Joe James Jr.', 'G', 'ABC'],
        [1, 3, 'James', 'G', 'ABC'],
      ],
      2021: [
        [1, 3, 'Jim James', 'G', 'ABC'],
        [1, 2, 'Bob James', 'G', 'ABC'],
        [1, 4, 'Bob-Jameson', 'G', 'ABC'],
        [1, 1, 'Other', 'G', 'ABC'],
      ],
    },
  });
  assert.deepEqual(
    i.find('james', '2026').map((r) => r.key),
    ['2020:3', '2021:2', '2021:3', '2020:2', '2020:1', '2021:4', '2021:1']
  );
  assert.equal(i.find('bob james.on', '2026')[0].name, 'Bob-Jameson');
});
test('Team searches use both historical clubs and supplied current roster affiliations', () => {
  for (const q of ['GSW', 'Golden State Warriors', 'g.s.w.']) {
    const records = index.find(q, 2026);
    assert.ok(records.some((r) => r.key === '2009:7'));
    assert.equal(records.length, new Set(records.map((r) => r.key)).size);
  }
  assert.ok(
    index
      .find('LAL', '2026', null, (r) => (r.key === '2018:3' ? 'LAL' : null))
      .some((r) => r.key === '2018:3')
  );
  assert.ok(!index.find('LAL', '2026', null, () => null).some((r) => r.key === '2018:3'));
  assert.ok(index.find('Seattle SuperSonics', '2026').some((r) => r.key === '2007:2'));
});
test('Partial, duplicate and unusable archives are detected', () => {
  const partial = structuredClone(data);
  delete partial.years[2019];
  partial.years[2020].push(partial.years[2020][0], null);
  const i = draftIndex(partial);
  assert.equal(i.incomplete, true);
  assert.equal(i.find('', 2020).length, data.years[2020].length);
  assert.throws(() => draftIndex({ clubs: {}, years: {} }));
});
