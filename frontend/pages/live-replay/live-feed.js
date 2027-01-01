import { esc, image, icon } from './broadcast.js';
import { stamp } from './history.js';
import { quarter } from './live-model.js';
function row(g, e, limit) {
  const team = g.clubs[e.k],
    actor = g.people.get(e.actor);
  const extra = [];
  if (e.assist && !e.description?.includes(e.assist.full_name))
    extra.push('Assist · ' + (g.people.get(e.assist.id)?.full_name || e.assist.full_name || ''));
  const after = e.i < limit ? g.events[e.i + 1] : null;
  if (e.shot && !e.shot.made && after?.q === e.q) {
    const board = after.statistics.find((v) => v.type === 'rebound')?.player;
    if (board)
      extra.push('Rebound · ' + (g.people.get(board.id)?.full_name || board.full_name || ''));
  }
  const badge = e.points
    ? '+' + e.points
    : e.shot
      ? 'MISS'
      : e.tags.includes('steal')
        ? 'STL'
        : e.tags.includes('block')
          ? 'BLK'
          : e.tags.includes('rebound')
            ? 'REB'
            : e.subs.length
              ? 'SUB'
              : e.tags.includes('foul')
                ? 'FOUL'
                : e.tags.includes('turnover')
                  ? 'TO'
                  : e.tags.includes('timeout')
                    ? 'TIME'
                    : e.type.includes('period')
                      ? 'PERIOD'
                      : e.tags.includes('injur')
                        ? 'INJ'
                        : '';
  const who = actor?.full_name || team?.alias || e.type.replace(/period/, ' period');
  return (
    '<span>' +
    esc(quarter(e.q)) +
    '<b>' +
    esc(e.clock || stamp(e.left)) +
    '</b></span>' +
    (team ? image(team.logo) : '<i></i>') +
    '<span><strong>' +
    esc(who) +
    '</strong>' +
    esc(e.description || e.type) +
    (extra.length ? '<small>' + esc(extra.join(' · ')) + '</small>' : '') +
    '</span>' +
    '<span><em class="' +
    (e.points ? 'made' : e.shot ? 'miss' : '') +
    '">' +
    (g.arena && badge
      ? icon(
          e.highlight
            ? 'highlight'
            : e.shot
              ? 'shot'
              : e.subs.length
                ? 'restart'
                : e.type.includes('period')
                  ? 'clock'
                  : 'tactics'
        )
      : '') +
    badge +
    '</em><b>' +
    e.score.join('–') +
    '</b></span>'
  );
}
// Match rows by provider ID so a manual reader keeps the same anchor during updates.
export function liveFeed(feed, g, ui) {
  let current, source, key, last, shown;
  const rows = new Map();
  return (snapshot, auto, reset, force) => {
    const nextKey = [ui.filter, ui.focus, ui.team].join('/');
    const refreshed = source !== g.events;
    if (reset || refreshed || key !== nextKey || shown !== snapshot.e.i) {
      shown = snapshot.e.i;
      const y = feed.scrollTop;
      const anchor =
        !reset && !auto && [...feed.children].find((n) => n.offsetTop + n.offsetHeight > y);
      const offset = anchor ? anchor.offsetTop - y : 0;
      const top = last?.id ? g.events.findIndex((x) => x.id === last.id) : -1;
      if (reset) {
        feed.replaceChildren();
        rows.clear();
        current = null;
      }
      const keep = new Set();
      let prev = null;
      for (let i = ui.list.length - 1; i >= 0; i--) {
        const e = ui.list[i],
          id = e.id || e.q + '-' + e.sequence + '-' + e.i;
        if (e.i > shown) continue;
        keep.add(id);
        let item = rows.get(id);
        if (!item) {
          const node = document.createElement('button');
          if (g.arena && e.k >= 0) node.style.setProperty('--tone', g.clubs[e.k].tone);
          item = { node };
          rows.set(id, item);
          if (!reset && refreshed && top >= 0 && e.i > top) node.classList.add('lg-new');
        }
        const html =
            item.html && !refreshed && item.hasNext === e.i < shown ? item.html : row(g, e, shown),
          { node } = item;
        item.hasNext = e.i < shown;
        if (html !== item.html) {
          node.innerHTML = html;
          item.html = html;
        }
        if (node.dataset.play !== String(e.i)) node.dataset.play = e.i;
        if (node.parentNode !== feed || node.previousElementSibling !== prev)
          feed.insertBefore(node, prev ? prev.nextElementSibling : feed.firstChild);
        prev = node;
      }
      for (const [id, { node }] of rows)
        if (!keep.has(id)) {
          node.remove();
          rows.delete(id);
        }
      if (!prev) feed.innerHTML = '<p>No matching plays yet.</p>';
      else feed.querySelector('p')?.remove();
      if (anchor?.isConnected) feed.scrollTop = anchor.offsetTop - offset;
      key = nextKey;
      source = g.events;
      last = source.at(-1);
    }
    const match = ui.list.findLast((x) => x.i <= snapshot.e.i);
    const target = match && feed.querySelector('[data-play="' + match.i + '"]');
    if (target !== current || force) {
      current?.removeAttribute('aria-current');
      current = target;
      if (current) {
        current.setAttribute('aria-current', 'true');
        if (auto) feed.scrollTop = current.offsetTop - feed.clientHeight * 0.3;
      }
    }
  };
}
