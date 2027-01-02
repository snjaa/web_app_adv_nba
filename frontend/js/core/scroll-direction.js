// Track distance, not event count. Clamp rubber-band movement at both edges.
export function dockScroll() {
  let previous = 0,
    distance = 0,
    hidden = false;
  return (offset, max, mode = 'scroll') => {
    const y = Math.max(0, Math.min(max, offset));
    const delta = y - previous;
    previous = y;
    if (mode === 'show' || y <= 2 || y >= max - 2) {
      distance = 0;
      hidden = false;
    } else if (mode === 'pause') {
      distance = 0;
    } else if (delta) {
      if (Math.sign(distance) !== Math.sign(delta)) distance = 0;
      distance += delta;
      if (distance >= 40) hidden = true;
      if (distance <= -10) hidden = false;
    }
    return hidden;
  };
}
