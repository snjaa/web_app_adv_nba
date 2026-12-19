// Editorial picks checked against the Dec 16, 2026 Sportradar feeds and ESPN rosters.
// Local PNGs are transparent, full-resolution NBA portraits (source: headshot below).
// To replace a portrait, upload a new key, e.g. DAL: 'heroes/DAL/cooper-flagg.webp'.
// The original Minnesota image is shared with the default cover.
const cutouts = {};

function pick(
  alias,
  name,
  jersey,
  position,
  debut,
  id,
  reference,
  teamId,
  slug,
  imagePosition = 'center bottom'
) {
  const key =
    cutouts[alias] || (alias === 'MIN' ? 'anthony-edwards.png' : `heroes/${alias}/${slug}.png`);
  return Object.freeze({
    alias,
    name,
    jersey,
    position,
    debut,
    id,
    reference,
    teamId,
    imagePosition,
    heroImage: '/assets/' + key,
    imageKind: cutouts[alias] ? 'cutout' : 'headshot',
    headshot: `https://cdn.nba.com/headshots/nba/latest/1040x760/${reference}.png`,
  });
}

export const featuredPlayers = Object.freeze({
  ATL: pick(
    'ATL',
    'Jalen Johnson',
    '1',
    'SF',
    2021,
    'd222539f-fa52-4070-807f-d3aba372f46d',
    '1630552',
    '583ecb8f-fb46-11e1-82cb-f4ce4684ea4c',
    'jalen-johnson'
  ),
  BOS: pick(
    'BOS',
    'Jayson Tatum',
    '0',
    'PF',
    2017,
    '98136da3-452f-49dc-a794-1ee9c76443f2',
    '1628369',
    '583eccfa-fb46-11e1-82cb-f4ce4684ea4c',
    'jayson-tatum'
  ),
  BKN: pick(
    'BKN',
    'Julius Randle',
    '30',
    'PF',
    2014,
    '24c85a15-686e-4161-934b-40948188fa36',
    '203944',
    '583ec9d6-fb46-11e1-82cb-f4ce4684ea4c',
    'julius-randle'
  ),
  CHA: pick(
    'CHA',
    'Brandon Miller',
    '24',
    'SF',
    2023,
    '775e4450-cdcd-43a1-b4cd-dc29fba48503',
    '1641706',
    '583ec97e-fb46-11e1-82cb-f4ce4684ea4c',
    'brandon-miller'
  ),
  CHI: pick(
    'CHI',
    'Matas Buzelis',
    '14',
    'SF',
    2024,
    'fe7a0b28-a8f9-42ad-b345-0f69d51d365f',
    '1641824',
    '583ec5fd-fb46-11e1-82cb-f4ce4684ea4c',
    'matas-buzelis'
  ),
  CLE: pick(
    'CLE',
    'Donovan Mitchell',
    '45',
    'SG',
    2017,
    'b6dde96e-3748-4cbe-86d2-798d5dffb3c0',
    '1628378',
    '583ec773-fb46-11e1-82cb-f4ce4684ea4c',
    'donovan-mitchell'
  ),
  DAL: pick(
    'DAL',
    'Cooper Flagg',
    '32',
    'SF',
    2025,
    '1d323a11-1758-4975-ba6f-1a03b7a2157c',
    '1642843',
    '583ecf50-fb46-11e1-82cb-f4ce4684ea4c',
    'cooper-flagg'
  ),
  DEN: pick(
    'DEN',
    'Nikola Jokić',
    '15',
    'C',
    2015,
    'f2625432-3903-4f90-9b0b-2e4f63856bb0',
    '203999',
    '583ed102-fb46-11e1-82cb-f4ce4684ea4c',
    'nikola-jokic'
  ),
  DET: pick(
    'DET',
    'Cade Cunningham',
    '2',
    'PG',
    2021,
    '57d55cd4-6ab8-4255-a248-bef800c0cbab',
    '1630595',
    '583ec928-fb46-11e1-82cb-f4ce4684ea4c',
    'cade-cunningham'
  ),
  GSW: pick(
    'GSW',
    'Stephen Curry',
    '30',
    'PG',
    2009,
    '8ec91366-faea-4196-bbfd-b8fab7434795',
    '201939',
    '583ec825-fb46-11e1-82cb-f4ce4684ea4c',
    'stephen-curry'
  ),
  HOU: pick(
    'HOU',
    'Alperen Şengün',
    '28',
    'C',
    2021,
    '47ff78e7-5607-48d6-9c1a-bddb075dbe70',
    '1630578',
    '583ecb3a-fb46-11e1-82cb-f4ce4684ea4c',
    'alperen-sengun'
  ),
  IND: pick(
    'IND',
    'Pascal Siakam',
    '43',
    'PF',
    2016,
    '3df1db1d-6596-489e-8e26-80f60fd9b1f4',
    '1627783',
    '583ec7cd-fb46-11e1-82cb-f4ce4684ea4c',
    'pascal-siakam'
  ),
  LAC: pick(
    'LAC',
    'Darius Garland',
    '10',
    'PG',
    2019,
    'b79b88e1-35ef-4947-8a61-f6ec631a1e15',
    '1629636',
    '583ecdfb-fb46-11e1-82cb-f4ce4684ea4c',
    'darius-garland'
  ),
  LAL: pick(
    'LAL',
    'Luka Dončić',
    '77',
    'PG',
    2018,
    'd2ee92e9-3e72-45eb-b156-2dc5adc1e6f7',
    '1629029',
    '583ecae2-fb46-11e1-82cb-f4ce4684ea4c',
    'luka-doncic'
  ),
  MEM: pick(
    'MEM',
    'Cedric Coward',
    '23',
    'SG',
    2025,
    '9f666f68-046c-4315-a89d-d9ec2e9a852d',
    '1642907',
    '583eca88-fb46-11e1-82cb-f4ce4684ea4c',
    'cedric-coward'
  ),
  MIA: pick(
    'MIA',
    'Giannis Antetokounmpo',
    '7',
    'PF',
    2013,
    '6c60282d-165a-4cba-8e5a-4f2d9d4c5905',
    '203507',
    '583ecea6-fb46-11e1-82cb-f4ce4684ea4c',
    'giannis-antetokounmpo'
  ),
  MIL: pick(
    'MIL',
    'Tyler Herro',
    '11',
    'SG',
    2019,
    '8bd80771-843f-4d7f-a4e7-b4d4f6c4e7c6',
    '1629639',
    '583ecefd-fb46-11e1-82cb-f4ce4684ea4c',
    'tyler-herro'
  ),
  MIN: pick(
    'MIN',
    'Anthony Edwards',
    '5',
    'SG',
    2020,
    'd0c7135a-1aea-40cb-ba20-df656de71749',
    '1630162',
    '583eca2f-fb46-11e1-82cb-f4ce4684ea4c',
    'anthony-edwards'
  ),
  NOP: pick(
    'NOP',
    'Zion Williamson',
    '1',
    'PF',
    2019,
    '5cc51c05-06f5-4ae4-89a4-1d329fbbcdfb',
    '1629627',
    '583ecc9a-fb46-11e1-82cb-f4ce4684ea4c',
    'zion-williamson'
  ),
  NYK: pick(
    'NYK',
    'Jalen Brunson',
    '11',
    'PG',
    2018,
    '8d3edba8-9004-4199-9328-cc2208e8b0d3',
    '1628973',
    '583ec70e-fb46-11e1-82cb-f4ce4684ea4c',
    'jalen-brunson'
  ),
  OKC: pick(
    'OKC',
    'Shai Gilgeous-Alexander',
    '2',
    'PG',
    2018,
    'd9ea4a8f-ff51-408d-b518-980efc2a35a1',
    '1628983',
    '583ecfff-fb46-11e1-82cb-f4ce4684ea4c',
    'shai-gilgeous-alexander'
  ),
  ORL: pick(
    'ORL',
    'Franz Wagner',
    '22',
    'SF',
    2021,
    '514fd4aa-5384-4bc7-a670-367a426ca235',
    '1630532',
    '583ed157-fb46-11e1-82cb-f4ce4684ea4c',
    'franz-wagner'
  ),
  PHI: pick(
    'PHI',
    'Tyrese Maxey',
    '0',
    'PG',
    2020,
    '75fc46eb-71d8-4d1a-984f-3747ccd7a4c9',
    '1630178',
    '583ec87d-fb46-11e1-82cb-f4ce4684ea4c',
    'tyrese-maxey'
  ),
  PHX: pick(
    'PHX',
    'Devin Booker',
    '15',
    'SG',
    2015,
    '31baa84f-c759-4f92-8e1f-a92305ade3d6',
    '1626164',
    '583ecfa8-fb46-11e1-82cb-f4ce4684ea4c',
    'devin-booker'
  ),
  POR: pick(
    'POR',
    'Deni Avdija',
    '8',
    'SF',
    2020,
    '312f21c9-a061-43e2-9a22-65199131068e',
    '1630166',
    '583ed056-fb46-11e1-82cb-f4ce4684ea4c',
    'deni-avdija'
  ),
  SAC: pick(
    'SAC',
    'Darius Acuff Jr.',
    '5',
    'PG',
    2026,
    'de7e4975-3c1b-47af-bbdd-ee759e499a18',
    '1643411',
    '583ed0ac-fb46-11e1-82cb-f4ce4684ea4c',
    'darius-acuff-jr'
  ),
  SAS: pick(
    'SAS',
    'Victor Wembanyama',
    '1',
    'C',
    2023,
    '98e2cdeb-69dc-499c-a853-84c32c714924',
    '1641705',
    '583ecd4f-fb46-11e1-82cb-f4ce4684ea4c',
    'victor-wembanyama'
  ),
  TOR: pick(
    'TOR',
    'Scottie Barnes',
    '4',
    'PF',
    2021,
    '1738927f-6ef3-4b23-921d-168b4371f917',
    '1630567',
    '583ecda6-fb46-11e1-82cb-f4ce4684ea4c',
    'scottie-barnes'
  ),
  UTA: pick(
    'UTA',
    'Keyonte George',
    '3',
    'PG',
    2023,
    '4a4459df-6307-4d10-b4cd-c69e9bf8b11d',
    '1641718',
    '583ece50-fb46-11e1-82cb-f4ce4684ea4c',
    'keyonte-george'
  ),
  WAS: pick(
    'WAS',
    'Anthony Davis',
    '23',
    'PF',
    2012,
    'ea8826b8-1f76-4eab-b61e-ffcb176880f3',
    '203076',
    '583ec8d4-fb46-11e1-82cb-f4ce4684ea4c',
    'anthony-davis'
  ),
});
