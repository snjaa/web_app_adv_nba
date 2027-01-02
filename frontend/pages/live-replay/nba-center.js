async function api(params, signal) {
  const r = await fetch('/api/nba?' + new URLSearchParams(params), {
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(30000)])
      : AbortSignal.timeout(30000),
    credentials: 'same-origin',
  });
  let v;
  try {
    v = await r.json();
  } catch {
    throw Error('The NBA connection is unavailable. Retry in a moment.');
  }
  if (!r.ok) throw Object.assign(Error(v.error || 'NBA feed unavailable.'), { status: r.status });
  return v;
}
function whenActive(id, load) {
  const root = document.getElementById(id);
  // Remote portraits or logos may be missing. Keep the adjacent name and score aligned.
  root.addEventListener(
    'error',
    (e) => {
      const img = e.target;
      if (img instanceof HTMLImageElement) img.dataset.failed = '';
    },
    true
  );
  root.addEventListener(
    'load',
    (e) => {
      if (e.target instanceof HTMLImageElement) delete e.target.dataset.failed;
    },
    true
  );
  const init = () => {
    if (!root.classList.contains('active')) return;
    observer.disconnect();
    load(root);
  };
  const observer = new MutationObserver(init);
  observer.observe(root, { attributes: true, attributeFilter: ['class'] });
  init();
}
whenActive('replays', (root) => import('./library.js').then(({ library }) => library(root, api)));
whenActive('live', (root) => import('./live.js').then(({ live }) => live(root, api)));
