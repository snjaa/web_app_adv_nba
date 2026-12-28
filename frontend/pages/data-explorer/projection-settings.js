import { distribute } from './projection-engine.js';
import { sum, num } from './projection-stats.js';
import { fmt } from './projection-ui.js';
import { icon } from '../../js/components/NavigationIcon.js';

export function settingsPanel(dialog, initial, custom, opponents, simulate, apply) {
  const sliders = [
    ['total', 'Expected minutes', 0, 48, 0.1],
    ['rest', 'Rest days', 0, Math.max(initial.settings.rest || 0, 10), 1],
    ['pace', 'Pace · possessions per 48', 75, 130, 1],
    ['usage', 'Expected usage · %', 0, 100, 0.5],
  ];
  dialog.innerHTML =
    '<div class="pj-row"><h2 id="pj-title">Game settings</h2><button aria-label="Close"></button></div>' +
    '<div class="pj-form"><label>Opponent<select></select></label><label>Venue<select><option>Either</option><option>Home</option><option>Away</option></select></label></div>' +
    sliders
      .map(
        ([key, label, min, max, step]) =>
          '<label class="pj-slider">' +
          label +
          '<output></output><input type="range" name="' +
          key +
          '" min="' +
          min +
          '" max="' +
          max +
          '" step="' +
          step +
          '"></label>'
      )
      .join('') +
    '<label class="pj-check"><input type="checkbox"> Back-to-back</label><h3>Quarter rotation · minutes</h3><div class="pj-rot">' +
    [1, 2, 3, 4]
      .map(
        (i) =>
          '<label class="pj-slider">Q' +
          i +
          '<output></output><input type="range" name="q' +
          i +
          '" min="0" max="12" step=".1"></label>'
      )
      .join('') +
    '</div><p></p>' +
    '<div class="pj-preview" aria-live="polite"></div><div class="pj-row"><button class="pj-control">Reset to model defaults</button><button class="pj-control pj-apply">Apply changes</button></div>';
  const [close, reset, go] = dialog.querySelectorAll('button');
  close.append(icon('close'));
  close.onclick = () => dialog.close();
  const [opponent, venue] = dialog.querySelectorAll('select');
  opponent.replaceChildren(...opponents.map((t) => new Option(t.name, t.id)));
  const b2b = dialog.querySelector('[type=checkbox]');
  let draft = { ...custom },
    id = initial.match.opp?.id,
    preview;
  const controls = [...dialog.querySelectorAll('[type=range]')];
  function refresh() {
    preview = simulate(id, draft);
    const s = preview.settings;
    venue.value = s.venue;
    opponent.value = id;
    b2b.checked = s.rest === 0;
    controls.forEach((input, i) => {
      const k = input.name;
      const value = k === 'total' ? sum(s.rotation) : i >= 4 ? s.rotation[i - 4] : s[k];
      input.disabled =
        (k === 'usage' && !num(value)) || (!preview.available && (i === 0 || i >= 4));
      input.value = value ?? (k === 'pace' ? 100 : k === 'rest' ? 1 : 0);
      input.previousElementSibling.textContent = num(value)
        ? fmt(value, k === 'rest' ? 0 : 1)
        : k === 'usage'
          ? 'Unavailable'
          : 'Unknown';
    });
    const detail = dialog.querySelector('p');
    detail.textContent =
      'Quarter changes also adjust total minutes.' +
      (!num(s.usage) ? ' Usage needs team possession data.' : '') +
      (s.rest !== null ? '' : ' Rest history unavailable.');
    dialog.querySelector('.pj-preview').innerHTML = [
      ['Projected points', 'pts'],
      ['Fatigue index', 'load'],
    ]
      .map(
        ([name, key]) =>
          '<div class="pj-row">' +
          name +
          '<b>' +
          fmt(initial.full[key]) +
          ' → ' +
          fmt(preview.full[key]) +
          '</b></div>'
      )
      .join('');
  }
  for (const [i, input] of controls.entries())
    input.oninput = () => {
      const value = input.valueAsNumber;
      if (i === 0) draft.rotation = distribute(value, preview.defaults.rotation);
      else if (i >= 4)
        draft.rotation = preview.settings.rotation.map((m, j) => (j === i - 4 ? value : m));
      else draft[input.name] = value;
      refresh();
    };
  b2b.onchange = () => {
    draft.rest = b2b.checked ? 0 : 1;
    refresh();
  };
  opponent.onchange = () => {
    id = opponent.value;
    refresh();
  };
  venue.onchange = () => {
    draft.venue = venue.value;
    refresh();
  };
  reset.onclick = () => {
    draft = {};
    id = initial.match.opp?.id;
    refresh();
  };
  go.onclick = () => {
    dialog.close();
    apply(id, draft);
  };
  dialog.onclick = (e) => {
    const r = dialog.getBoundingClientRect();
    if (
      e.target === dialog &&
      (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    )
      dialog.close();
  };
  refresh();
  dialog.showModal();
}
