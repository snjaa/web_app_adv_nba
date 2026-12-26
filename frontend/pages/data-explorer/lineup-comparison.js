import { categories, lineupRows } from './lineup-model.js';

function statRow(key) {
  const row = document.createElement('div');
  row.className = 'lc-stat';
  row.dataset.metric = key;
  row.innerHTML = `<strong></strong><div class="lc-track"><i></i></div>
    <div class="lc-label"><b></b><small></small></div>
    <div class="lc-track"><i></i></div><strong></strong>`;
  return row;
}

export function createComparison(pool, state) {
  const section = document.createElement('section');
  section.className = 'lc-comparison';
  section.innerHTML = `<header><h3>Lineup comparison</h3><div role="group" aria-label="Statistics category"></div></header>
    <div class="lc-rows"></div>
    <p class="lc-note">Totals add five individual per-game averages. They do not predict a score or measure how the five play together.</p>`;
  const tabs = section.querySelector('[role=group]');
  const table = section.querySelector('.lc-rows');
  let frame;
  for (const name of Object.keys(categories)) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.textContent = name;
    tab.onclick = () => {
      if (state.lineupTab === name) return;
      state.lineupTab = name;
      table.replaceChildren();
      update(false);
    };
    tabs.append(tab);
  }

  function update(animate) {
    cancelAnimationFrame(frame);
    for (const tab of tabs.querySelectorAll('button'))
      tab.setAttribute('aria-pressed', String(state.lineupTab === tab.textContent));
    const rows = lineupRows(state.lineups, pool, state.lineupTab);
    if (!rows.length) {
      table.innerHTML = '<p role="status">Select five players on each side to compare.</p>';
      return;
    }
    if (!table.querySelector('.lc-stat')) table.replaceChildren(...rows.map((r) => statRow(r.key)));
    const counters = [];
    rows.forEach(({ label, values, diff, lower, winner, widths }, i) => {
      const row = table.children[i];
      row.querySelector('b').textContent = label;
      row.dataset.lead = winner === null ? '' : 'AB'[winner];
      const change = row.querySelector('small');
      const amount = diff < 0.05 ? '<0.1' : diff.toFixed(1);
      const message =
        diff === null
          ? 'Unavailable'
          : winner === null
            ? 'Even'
            : 'Side ' + 'AB'[winner] + ' ' + (lower ? '−' : '+') + amount;
      if (animate && message !== change.textContent) {
        change.animate(
          [
            { opacity: 0.25, transform: 'translateY(3px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 360 }
        );
      }
      change.textContent = message;
      row.querySelectorAll('i').forEach((bar, s) => {
        bar.style.width = widths[s] + '%';
      });
      row.querySelectorAll('strong').forEach((node, s) => {
        const from = Number(node.textContent),
          to = values[s];
        if (animate && Number.isFinite(from) && to !== null && from.toFixed(1) !== to.toFixed(1)) {
          counters.push({ node, from, to });
        } else node.textContent = to === null ? '—' : to.toFixed(1);
      });
    });
    if (!counters.length) return;
    const start = performance.now();
    function tick(now) {
      const t = Math.min(1, Math.max(0, (now - start) / 420));
      for (const { node, from, to } of counters)
        node.textContent = (t === 1 ? to : to + (from - to) * (1 - t) ** 3).toFixed(1);
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  return { section, update, stop: () => cancelAnimationFrame(frame) };
}
