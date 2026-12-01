(() => {
  const root = document.documentElement;
  const browserColor = document.querySelector('meta[name="theme-color"]');
  let savedTheme;
  try { savedTheme = localStorage.getItem('iq-theme'); } catch {}
  root.dataset.theme = savedTheme === 'light' ? 'light' : 'dark';

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('theme-toggle');
    function updateControls() {
      const light = root.dataset.theme === 'light';
      button.textContent = light ? '☾' : '☀';
      button.setAttribute('aria-label', light ? 'Бараан горимд шилжих' : 'Цайвар горимд шилжих');
      browserColor.content = getComputedStyle(root).getPropertyValue('--bg').trim();
    }
    button.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('iq-theme', root.dataset.theme); } catch {}
      updateControls();
    });
    updateControls();
  });
})();
