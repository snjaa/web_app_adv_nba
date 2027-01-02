import { watchPortrait, busyButton } from './LoadingIndicator.js';
import { formatTipOff } from '../core/game-time.js';
import { h, createRoot, useEffect } from '../core/runtime.js';
import { featuredPlayers } from '../core/featuredPlayers.js';
import { PlayerSpotlight, statLine } from './PlayerSpotlight.js';

export function Hero({ onNavigate }) {
  return h(
    'section',
    { className: 'editorial-hero' },
    h(
      'div',
      { className: 'cover-copy' },
      h('span', { className: 'cover-kicker' }, 'THE GAME. THE NUMBERS. YOUR TAKE.'),
      h('h1', null, 'DON’T JUST', h('br'), 'WATCH.', h('br'), h('em', null, 'FEEL IT.')),
      h(
        'p',
        null,
        'Great games are more than numbers.',
        h('br'),
        'See every moment. Make your own call.'
      ),
      h(
        'div',
        { className: 'cover-actions' },
        h(
          'button',
          { className: 'cover-button', onClick: () => onNavigate('replays') },
          'Watch replay'
        ),
        h('button', { className: 'cover-text', onClick: () => onNavigate('live') }, 'Live games')
      ),
      h('span', { className: 'cover-foot' }, 'NBA • 30 TEAMS • EVERY NUMBER TELLS A STORY')
    ),
    h(
      'div',
      { className: 'cover-portrait' },
      h('span', { className: 'cover-word', 'aria-hidden': true }, 'HOOPS'),
      h('div', { className: 'cover-circle', 'aria-hidden': true }),
      h('img', {
        src: document.documentElement.dataset.club ? null : 'assets/anthony-edwards.png',
        width: 1040,
        height: 760,
        alt: 'Anthony Edwards, Minnesota Timberwolves',
        fetchpriority: 'high',
      }),
      h(
        'div',
        { className: 'portrait-caption' },
        h('span', null, 'THE FACES OF THE GAME'),
        h('b', null, 'ANTHONY', h('br'), 'EDWARDS'),
        h('button', { onClick: () => onNavigate('players') }, 'Explore players')
      ),
      h('span', { className: 'portrait-stamp' }, 'ALL', h('br'), 'GAME.'),
      h(
        'button',
        {
          type: 'button',
          className: 'mobile-feature',
          onClick: () => window.CourtData.showPlayer(featuredPlayers.MIN.id),
        },
        h('span', null, '#' + featuredPlayers.MIN.jersey + ' · ' + featuredPlayers.MIN.position),
        h('span', { className: 'mobile-averages' }),
        h('strong', null, 'View player →')
      )
    )
  );
}

function TeamHeroInformation({ team, data }) {
  const matches = (t) => t?.alias === team.alias || [team.name, team.club].includes(t?.name);
  const record = data.standings.find(matches);
  const now = new Date();
  const currentSeason = now.getUTCFullYear() - Number(now.getUTCMonth() < 8);
  const next =
    Number(data.year) === currentSeason &&
    data.upcoming.find((game) => matches(game.home) || matches(game.away));
  const facts = [];
  if (Number.isFinite(record?.wins) && Number.isFinite(record.losses))
    facts.push(record.wins + ' wins · ' + record.losses + ' losses');
  if (record?.rank?.conference && record.conference) {
    const conference = { EASTERN: 'East', WESTERN: 'West' }[
      record.conference.split(' ')[0].toUpperCase()
    ];
    facts.push('#' + record.rank.conference + ' in ' + (conference || record.conference));
  }
  const opponent = next && (matches(next.home) ? next.away : next.home);
  const tip =
    opponent?.name && next.scheduled
      ? 'Next game · ' +
        (matches(next.home) ? 'vs. ' : 'at ') +
        opponent.name +
        ' · ' +
        formatTipOff(next.scheduled)
      : '';
  return h(
    'div',
    { className: 'team-copy' },
    h(
      'span',
      { className: 'cover-kicker' },
      'COURTSIDE IQ   /   ' + team.alias + '   /   ' + data.season
    ),
    h(
      'h1',
      null,
      h('span', null, team.city),
      h('em', { style: { '--letters': team.club.length } }, team.club)
    ),
    h(
      'p',
      { className: 'team-record' },
      facts.join('   /   ') || 'Follow the numbers. Feel the game.'
    ),
    h('p', { className: 'team-next' }, tip),
    h(
      'div',
      { className: 'cover-actions' },
      h(
        'button',
        {
          className: 'cover-button',
          onClick: async (event) => {
            const finish = busyButton(event.currentTarget, 'Loading team…');
            try {
              await window.CourtData.exploreTeam(team.alias);
            } finally {
              finish();
            }
          },
        },
        'Explore team'
      ),
      h(
        'button',
        { className: 'cover-text', onClick: () => window.navigate('replays') },
        'Watch replay'
      )
    )
  );
}

function FeaturedPlayerHero({ team, data, visible }) {
  const player = featuredPlayers[team.alias];
  const { average, moved } = window.CourtData.spotlightData(player);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    const timer = setTimeout(async () => {
      await window.CourtData.ensureSpotlight(player);
      if (active && document.documentElement.dataset.club === team.alias) updateTeamHero(team);
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [player, data.version, visible]);
  return h(
    'div',
    { className: 'team-cover', 'data-alias': team.alias },
    h(TeamHeroInformation, { key: team.alias, team, data }),
    h(PlayerSpotlight, { team, player: moved ? null : player, year: data.year, average })
  );
}

let panel, host;
export function updateTeamHero(team) {
  const hero = document.querySelector('#dashboard .editorial-hero');
  if (!hero) return;
  if (panel && (!team || host !== hero)) {
    hero.querySelector('.team-outgoing')?.remove();
    panel.unmount();
    panel = host = null;
  }
  if (!team) {
    const original = hero.querySelector('.cover-portrait img');
    const player = featuredPlayers.MIN;
    const stats = window.CourtData.spotlightData(player);
    const line = statLine(player, window.CourtData.snapshot().year, stats.average);
    hero.querySelector('.mobile-averages').textContent =
      line
        ?.filter(([, v]) => v !== '—')
        .map(([label, v]) => v + ' ' + label)
        .join(' · ') || '';
    if (!original.hasAttribute('src')) original.src = 'assets/anthony-edwards.png';
    if (!original.parentElement.querySelector('.dribble'))
      watchPortrait(original.parentElement, original);
    return;
  }
  const visible = hero.closest('.view').classList.contains('active');
  if (!visible && (!panel || hero.querySelector('.team-cover')?.dataset.alias !== team.alias))
    return;
  if (!panel) {
    host = hero;
    panel = createRoot(hero);
  }
  const cover = hero.querySelector('.team-cover');
  if (
    cover &&
    cover.dataset.alias !== team.alias &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    // The outgoing text can fade independently of data updates and the new controls.
    hero.querySelector('.team-outgoing')?.remove();
    const old = document.createElement('div');
    old.className = 'team-outgoing';
    old.inert = true;
    for (const node of cover.querySelectorAll('.team-copy,.spotlight-info')) {
      const bounds = node.getBoundingClientRect(),
        area = hero.getBoundingClientRect();
      const copy = node.cloneNode(true);
      Object.assign(copy.style, {
        position: 'absolute',
        width: bounds.width + 'px',
        height: bounds.height + 'px',
        top: bounds.top - area.top + 'px',
        left: bounds.left - area.left + 'px',
        bottom: 'auto',
      });
      old.append(copy);
    }
    hero.append(old);
    old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 190, fill: 'forwards' }).onfinish =
      () => old.remove();
  }
  panel.render(h(FeaturedPlayerHero, { team, visible, data: window.CourtData.snapshot() }));
}
