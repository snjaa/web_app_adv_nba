// Brand colors stay separate from the contrast-adjusted UI colors.
const palette = [
  ['ATL', 'Atlanta', 'Hawks', 'c8102e', 'fdb927', '26282a'],
  ['BOS', 'Boston', 'Celtics', '007a33', 'ba9653', 'ffffff'],
  ['BKN', 'Brooklyn', 'Nets', '000000', 'ffffff', '707271'],
  ['CHA', 'Charlotte', 'Hornets', '1d1160', '00788c', 'a1a1a4'],
  ['CHI', 'Chicago', 'Bulls', 'ce1141', '000000', 'ffffff'],
  ['CLE', 'Cleveland', 'Cavaliers', '6f263d', 'bc945c', '000000'],
  ['DAL', 'Dallas', 'Mavericks', '00538c', 'b8c4ca', '002b5e'],
  ['DEN', 'Denver', 'Nuggets', '0e2240', 'fec524', '8b2131'],
  ['DET', 'Detroit', 'Pistons', 'c8102e', '1d42ba', 'bec0c2'],
  ['GSW', 'Golden State', 'Warriors', '1d428a', 'ffc72c', 'ffffff'],
  ['HOU', 'Houston', 'Rockets', 'ce1141', 'c4ced4', '000000'],
  ['IND', 'Indiana', 'Pacers', '002d62', 'fdbb30', 'bec0c2'],
  ['LAC', 'Los Angeles', 'Clippers', '12173f', 'c8102e', 'ffffff'],
  ['LAL', 'Los Angeles', 'Lakers', '552583', 'fdb927', '000000'],
  ['MEM', 'Memphis', 'Grizzlies', '5d76a9', '12173f', 'f5b112'],
  ['MIA', 'Miami', 'Heat', '98002e', 'f9a01b', '000000'],
  ['MIL', 'Milwaukee', 'Bucks', '00471b', 'eee1c6', '0077c0'],
  ['MIN', 'Minnesota', 'Timberwolves', '0c2340', '78be20', '236192'],
  ['NOP', 'New Orleans', 'Pelicans', '0c2340', 'c8102e', '85714d'],
  ['NYK', 'New York', 'Knicks', '006bb6', 'f58426', 'bec0c2'],
  ['OKC', 'Oklahoma City', 'Thunder', '007ac1', 'ef3b24', '002d62'],
  ['ORL', 'Orlando', 'Magic', '0050b5', 'c4ced4', '000000'],
  ['PHI', 'Philadelphia', '76ers', '006bb6', 'ed174c', '002b5c'],
  ['PHX', 'Phoenix', 'Suns', '1d1160', 'e56020', 'f9ad1b'],
  ['POR', 'Portland', 'Trail Blazers', 'e03a3e', '000000', 'ffffff'],
  ['SAC', 'Sacramento', 'Kings', '5a2d81', '63727a', '000000'],
  ['SAS', 'San Antonio', 'Spurs', '000000', 'c4ced4', 'ffffff'],
  ['TOR', 'Toronto', 'Raptors', 'ce1141', '000000', 'a1a1a4'],
  ['UTA', 'Utah', 'Jazz', '4e008e', '6cace4', '000000'],
  ['WAS', 'Washington', 'Wizards', '002b5c', 'e31837', 'c4ced4'],
];

export function teamLogoUrl(alias) {
  const slug =
    { GSW: 'gs', NOP: 'no', NYK: 'ny', SAS: 'sa', UTA: 'utah', WAS: 'wsh' }[alias] ||
    alias.toLowerCase();
  return 'https://a.espncdn.com/i/teamlogos/nba/500/' + slug + '.png';
}

export const teams = new Map(
  palette.map(([alias, city, club, p, s, t]) => [
    alias,
    {
      alias,
      city,
      club,
      name: city + ' ' + club,
      primary: '#' + p,
      secondary: '#' + s,
      tertiary: '#' + t,
      logo: teamLogoUrl(alias),
    },
  ])
);

export const rgb = (hex) =>
  hex
    .slice(1)
    .match(/../g)
    .map((channel) => parseInt(channel, 16));
export function mix(a, b, weight) {
  const target = rgb(b);
  return (
    '#' +
    rgb(a)
      .map((v, i) =>
        Math.round(v + (target[i] - v) * weight)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  );
}
function luminance(hex) {
  const [r, g, b] = rgb(hex)
    .map((v) => v / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const white = '#ffffff',
  black = '#000000';
const foreground = (bg) => (contrast(white, bg) >= contrast(black, bg) ? white : black);
export function readable(color, bg, min = 4.5) {
  const end = foreground(bg);
  for (let i = 0; i <= 100; i += 2) {
    const candidate = mix(color, end, i / 100);
    if (contrast(candidate, bg) >= min) return candidate;
  }
  return end;
}

export function generateTheme(team, dark) {
  const { primary, secondary, tertiary } = team;
  const tint = dark ? mix(primary, black, 0.24) : primary;
  const background = mix(dark ? '#101117' : '#fafafa', tint, dark ? 0.34 : 0.055);
  const surface = mix(dark ? '#20212b' : white, tint, dark ? 0.31 : 0.012);
  const elevated = mix(dark ? '#2d2e38' : '#fafafa', tint, dark ? 0.32 : 0.075);
  const hover = mix(elevated, dark ? white : primary, dark ? 0.065 : 0.07);
  const text = dark ? '#fafaff' : '#141419';
  // Use the most demanding surface for small type, borders and links.
  const accent = readable(primary, hover, 5);
  const navigation = readable(dark ? mix(primary, '#090b14', 0.43) : primary, white, 6.8);
  const button = readable(primary, white, 5);
  const highlight = readable(secondary, navigation, 5);
  const edge = readable(mix(primary, surface, 0.45), hover, 3.2);
  return {
    'loader-seam': team.alias === 'BOS' ? white : readable(secondary, primary, 3.4),
    'loader-edge':
      contrast(primary, surface) < 3
        ? readable(secondary, surface, 3.5)
        : mix(primary, foreground(primary), 0.12),
    primary,
    secondary,
    tertiary,
    'primary-light': mix(primary, white, 0.72),
    'primary-dark': mix(primary, black, 0.32),
    accent,
    background,
    surface,
    'surface-elevated': elevated,
    'surface-hover': hover,
    border: mix(surface, accent, 0.23),
    'border-hover': edge,
    text,
    'text-muted': readable(mix(text, surface, 0.39), hover, 4.65),
    'text-on-primary': foreground(primary),
    'text-on-secondary': foreground(secondary),
    button,
    'button-hover': mix(button, black, 0.17),
    'button-active': mix(button, black, 0.29),
    'on-button': foreground(button),
    disabled: mix(surface, text, 0.1),
    focus: readable(primary, hover, 3.6),
    shadow: '0 9px 24px ' + mix(primary, black, 0.25) + (dark ? '59' : '20'),
    navigation,
    highlight,
    'on-highlight': foreground(highlight),
    footer: mix(navigation, '#080910', 0.55),
    gradient: 'linear-gradient(113deg, transparent 35%, ' + secondary + '29 100%)',
    logo: 'url("' + team.logo + '")',
  };
}

// Keep the legacy theme flag readable by older clients. Only team mode needs
// the additional appearance field. A dormant themeTeam is not an active theme.
export function preferences(raw = {}) {
  const theme = ['light', 'dark', 'system', 'team'].includes(raw?.theme) ? raw.theme : 'light';
  const appearance = ['light', 'dark', 'system'].includes(raw?.appearance)
    ? raw.appearance
    : 'light';
  const list = (key) => (Array.isArray(raw?.[key]) ? raw[key] : []);
  return {
    players: list('players'),
    teams: list('teams'),
    theme,
    themeTeam: teams.has(raw?.themeTeam) ? raw.themeTeam : 'LAL',
    ...(theme === 'team' ? { appearance } : {}),
  };
}
export const appearanceOf = (p) => (p.theme === 'team' ? p.appearance : p.theme);
export const selectedTeam = (p) => (p.theme === 'team' ? teams.get(p.themeTeam) : null);
export function chooseTheme(p, alias) {
  const appearance = appearanceOf(p);
  return preferences({
    ...p,
    theme: alias ? 'team' : appearance,
    appearance,
    themeTeam: alias || p.themeTeam,
  });
}
export function chooseAppearance(p, appearance) {
  return preferences({ ...p, theme: p.theme === 'team' ? 'team' : appearance, appearance });
}
export function initialPreferences(account) {
  if (account.user) return preferences(account.preferences);
  let guest = preferences();
  try {
    guest = preferences(JSON.parse(localStorage.getItem('court-guest')));
    const saved = JSON.parse(localStorage.getItem('court-appearance'));
    // A signed-out device keeps its appearance, while follows stay guest-only.
    if (saved)
      return preferences({
        ...guest,
        theme: saved.theme,
        themeTeam: saved.themeTeam || guest.themeTeam,
        appearance: saved.appearance,
      });
  } catch {
    /* Storage can be disabled or malformed. */
  }
  return guest;
}

let tokenNames = [];
export function applyTheme(p) {
  const root = document.documentElement;
  const mode = appearanceOf(p),
    team = selectedTeam(p);
  const dark =
    mode === 'dark' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const scheme = dark ? 'dark' : 'light',
    alias = team?.alias || '';
  // Only appearance is cached here, never account or favorites data.
  try {
    localStorage.setItem(
      'court-appearance',
      JSON.stringify({ theme: p.theme, themeTeam: alias, appearance: mode })
    );
  } catch {
    /* Private storage is optional. */
  }
  if (root.dataset.theme === scheme && root.dataset.club === alias) return;
  root.dataset.theme = scheme;
  root.dataset.teamTheme = String(!!team);
  root.dataset.club = alias;
  if (team) {
    const tokens = generateTheme(team, dark);
    tokenNames = Object.keys(tokens);
    for (const key of tokenNames) root.style.setProperty('--team-' + key, tokens[key]);
  } else {
    for (const key of tokenNames) root.style.removeProperty('--team-' + key);
    tokenNames = [];
  }
  document.querySelector('meta[name=theme-color]').content =
    team?.primary || (dark ? '#101118' : '#ef452f');
}

// Keep comparison identities independent of the interface, even on swap.
export function matchupColors(sides) {
  const [a, b] = [...sides].sort((x, y) => x.id.localeCompare(y.id));
  if (![a, b].every((s) => /^#[0-9a-f]{6}$/i.test(s.color))) return;
  const distance = (x, y) => Math.hypot(...rgb(x).map((v, i) => v - rgb(y)[i]));
  if (distance(a.color, b.color) >= 85) return;
  for (const [side, other] of [
    [b, a],
    [a, b],
  ]) {
    const brand = teams.get(side.teamAlias || side.alias);
    if (!brand) continue;
    for (const color of [brand.secondary, brand.tertiary]) {
      if (distance(color, other.color) > 110 && contrast(color, white) > 1.6) {
        side.color = color;
        return;
      }
    }
  }
  b.color = contrast(a.color, black) > 3 ? black : '#4679d7';
}
