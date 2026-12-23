import { featuredPlayers } from '../../js/core/featuredPlayers.js';
import { NBAIdentity } from '../../shell/nba-identity.js';
const featured = new Map(Object.values(featuredPlayers).map((p) => [p.id, p.heroImage]));
export function portrait(p, large = false) {
  const el = NBAIdentity.avatar({ ...p, full_name: p.name }, 'player', large);
  const img = el.querySelector('img');
  if (img) {
    img.loading = large ? 'lazy' : 'eager';
    if (!img.complete || !img.naturalWidth) img.style.opacity = '0';
    img.onload = () => {
      img.style.opacity = '1';
    };
  }
  if (img && featured.has(p.id)) {
    const headshot = img.src;
    img.src = featured.get(p.id);
    img.onerror = () => {
      img.onerror = () => img.remove();
      img.src = headshot;
    };
  }
  return el;
}
