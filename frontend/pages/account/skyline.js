import { teams } from '../../js/core/theme.js';
// Adapted from Courtside-Profile. Only fixed SVG shapes and theme tokens.
let scene = 0;
export function skyline(alias) {
  const id = ++scene;
  const sun = 'var(--sky-gold)',
    ink = 'var(--sky-ink)';
  let seed = 731 + [...teams.keys()].indexOf(alias);
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  let art =
    '<defs><linearGradient id="haze" x2="0" y2="1"><stop stop-color="white" stop-opacity="0"/><stop offset="1" stop-color="' +
    sun +
    '" stop-opacity=".46"/></linearGradient><linearGradient id="solar" x2="0" y2="1"><stop stop-color="var(--sky-sun)"/><stop offset=".76" stop-color="' +
    sun +
    '"/></linearGradient></defs><path fill="url(#haze)" d="M0 0h750v194H0Z"/><circle cx="539" cy="116" r="80" fill="url(#solar)"/>';
  for (let i = 0; i < 9; i++)
    art +=
      '<rect x="' +
      (250 + rand() * 460) +
      '" y="' +
      (25 + rand() * 90) +
      '" rx="3" width="' +
      (35 + rand() * 95) +
      '" height="' +
      (rand() * 4 + 1) +
      '" fill="#fff" opacity=".18"/>';
  art +=
    '<path d="M0 119L99 135 213 122 320 154 461 121 563 146 720 80 780 101V201H0Z" fill="' +
    ink +
    '" opacity=".27"/>';
  for (let j = 0; j < 2; j++) {
    art += '<g fill="' + ink + '" opacity="' + (0.4 + j * 0.37) + '">';
    for (let x = 18; x < 750;) {
      let w = rand() * 24 + 9,
        h = rand() * (j ? 46 : 72) + 9;
      if (x > 432 && x < 618) h *= 0.43;
      let y = 193 - h;
      art += '<path d="M' + x + ' 196v-' + (196 - y) + 'h' + w + 'V196Z"/>';
      if (rand() > 0.5)
        art += '<rect x="' + (x + 4) + '" y="' + (y - 6) + '" width="' + (w - 7) + '" height="8"/>';
      for (let a = x + 3; a < x + w - 3; a += 6)
        for (let b = y + 5; b < 187; b += 8)
          if (rand() < 0.18)
            art +=
              '<rect x="' +
              a +
              '" y="' +
              b +
              '" width="2" height="3" fill="' +
              sun +
              '" opacity=".7"/>';
      x += w + rand() * 4;
    }
    art += '</g>';
  }
  art +=
    '<path fill="' +
    ink +
    '" opacity=".73" d="M381 181 398 75 414 181ZM660 192V107H671V94H680V67H683V94H693V107H704V192Z"/>';
  if (alias === 'GSW' || alias === 'BKN') {
    art +=
      '<g stroke="' +
      sun +
      '" fill="none"><path d="M76 176Q196 129 271 21 Q470 233 637 54Q695 122 790 141" stroke-width="3"/>';
    for (let i = 0; i < 3; i++) {
      const xy = [
        [76, 176, 196, 129, 271, 21],
        [271, 21, 470, 233, 637, 54],
        [637, 54, 695, 122, 790, 141],
      ][i];
      for (let k = 1; k < (i === 1 ? 33 : 16); k++) {
        let u = k / (i === 1 ? 33 : 16),
          v = 1 - u,
          x = xy[0] * v * v + 2 * u * v * xy[2] + u * u * xy[4],
          y = xy[1] * v * v + 2 * u * v * xy[3] + u * u * xy[5];
        if (y < 153 + x * 0.02)
          art +=
            '<path d="M' +
            x +
            ' ' +
            y +
            'V' +
            (153 + x * 0.02) +
            '" stroke-width="1.25" opacity=".87"/>';
      }
    }
    art +=
      '<path d="M162 156L750 168" stroke-width="7"/><path d="M151 164L750 174" stroke-width="2"/>';
    for (const [x, y] of [
      [271, 21],
      [637, 54],
    ]) {
      art +=
        '<g transform="translate(' +
        x +
        ' ' +
        y +
        ')"><path d="M-10 -8l-4 ' +
        (212 - y) +
        'M10 -8l4 ' +
        (212 - y) +
        '" stroke-width="7"/>';
      for (let z = 0; z < 164 - y; z += 26) art += '<path d="M-11 ' + z + 'h22" stroke-width="5"/>';
      art += '</g>';
    }
    art += '</g>';
  } else {
    if (alias === 'CHI')
      art +=
        '<path fill="' +
        ink +
        '" d="M630 195V84H642V47H650V17H653V47H666V17H669V47H677V113H687V195Z"/>';
    if (alias === 'BOS')
      art +=
        '<path fill="' +
        ink +
        '" d="M618 193V91L667 62V193ZM405 193V109H451V193ZM411 109V87H445V109ZM425 87V56H431V87Z"/>';
    if (alias === 'LAL' || alias === 'LAC')
      art +=
        '<g fill="' +
        ink +
        '"><path d="M656 203Q670 120 649 86Q669 103 666 203ZM651 91q-27-16-52 6 7-26 45-17-29-25-45-14 16-22 49 4-1-25-26-29 29-8 36 30 25-28 48-11-26 1-42 21 36-9 45 21-26-19-53-12Z"/></g>';
    art +=
      '<g transform="translate(537 116) rotate(-28)" stroke="' +
      ink +
      '" opacity=".52" stroke-width="4" fill="none"><path d="M-80 0H80M0-80V80M-56-56Q18 0-56 56M56-56Q-18 0 56 56"/></g>';
  }
  art += '<rect x="0" y="192" width="750" height="38" fill="' + ink + '" opacity=".91"/>';
  for (let i = 0; i < 78; i++)
    art +=
      '<rect x="' +
      rand() * 740 +
      '" y="' +
      (193 + rand() * 28) +
      '" rx="1" width="' +
      (rand() * 35 + 5) +
      '" height="' +
      (1 + rand() * 1.7) +
      '" opacity="' +
      rand() * 0.48 +
      '" fill="' +
      (i % 4 ? '#fff' : sun) +
      '"/>';
  const template = document.createElement('template');
  template.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 750 222" preserveAspectRatio="xMaxYMid slice">' +
    art +
    '</svg>';
  const svg = template.content.firstElementChild;
  for (const key of ['solar', 'haze']) {
    svg.querySelector('#' + key).id = key + id;
    svg.querySelector('[fill="url(#' + key + ')"]').setAttribute('fill', 'url(#' + key + id + ')');
  }
  return svg;
}
