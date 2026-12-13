// A single-stroke alphabet with round ends, like letters routed into a trail sign.
// Drawn as paths because an SVG inside a README cannot load a font.
// Cap height is 10, the baseline is y=10. Each glyph is [width, path].

const O = 'M4 0A4 5 0 1 0 4 10A4 5 0 1 0 4 0Z';
const GLYPHS = {
  A: [7, 'M0 10 3.5 0 7 10M1.2 6.7H5.8'],
  B: [6.2, 'M0 0V10H3.6A2.6 2.6 0 0 0 3.6 4.8H0M0 0H3.2A2.4 2.4 0 0 1 3.2 4.8'],
  C: [7.1, 'M7.1 1.9A4 5 0 1 0 7.1 8.1'],
  D: [6.8, 'M0 0V10H2.4A4.4 5 0 0 0 2.4 0Z'],
  E: [5.4, 'M5.4 0H0V10H5.4M0 4.9H4.6'],
  F: [5.2, 'M5.2 0H0V10M0 4.9H4.4'],
  G: [8, 'M7.1 1.9A4 5 0 1 0 7.97 5.6H4.8'],
  H: [6.6, 'M0 0V10M6.6 0V10M0 4.9H6.6'],
  I: [0, 'M0 0V10'],
  J: [4.6, 'M4.6 0V7.2A2.3 2.8 0 0 1 0 7.4'],
  K: [6.2, 'M0 0V10M6 0 0 6.2M2.2 4.1 6.2 10'],
  L: [5, 'M0 0V10H5'],
  M: [8.4, 'M0 10V0L4.2 6.4 8.4 0V10'],
  N: [6.8, 'M0 10V0L6.8 10V0'],
  O: [8, O],
  P: [6, 'M0 10V0H3.3A2.7 2.7 0 0 1 3.3 5.4H0'],
  Q: [8, O + 'M5 7.2 8 10.4'],
  R: [6.2, 'M0 10V0H3.3A2.7 2.7 0 0 1 3.3 5.4H0M3.2 5.4 6.2 10'],
  S: [6.2, 'M5.9 1.9C5.2 .6 4.2 0 3 0C1.3 0 .3 1.1 .3 2.5C.3 5.8 6.2 4 6.2 7.4C6.2 9 4.9 10 3.2 10C1.6 10 .5 9.2 0 7.8'],
  T: [6.6, 'M0 0H6.6M3.3 0V10'],
  U: [6.6, 'M0 0V6.7A3.3 3.3 0 0 0 6.6 6.7V0'],
  V: [7, 'M0 0 3.5 10 7 0'],
  W: [9.8, 'M0 0 2.5 10 4.9 1.6 7.3 10 9.8 0'],
  X: [6.6, 'M0 0 6.6 10M6.6 0 0 10'],
  Y: [6.8, 'M0 0 3.4 5 6.8 0M3.4 5V10'],
  Z: [6.4, 'M0 0H6.4L0 10H6.4'],
  0: [6.6, 'M3.3 0A3.3 5 0 1 0 3.3 10A3.3 5 0 1 0 3.3 0Z'],
  1: [2.6, 'M0 2.2 2.6 0V10'],
  2: [6, 'M.2 2.6A2.9 2.7 0 0 1 5.9 2.9C5.9 5.4 2 7 0 10H6'],
  3: [5.7, 'M.4 1.6C1 .6 1.9 0 3 0A2.5 2.35 0 0 1 3 4.7H2.2M3 4.7A2.7 2.65 0 0 1 3 10C1.6 10 .5 9.3 0 8'],
  4: [6.6, 'M4.9 10V0L0 7.2H6.6'],
  5: [5.9, 'M5.4 0H.9L.4 4.6C1.2 4 2 3.8 2.9 3.8A3 3.1 0 0 1 2.9 10C1.6 10 .6 9.4 0 8.3'],
  6: [6.2, 'M5 0C2 1.6 0 4.2 0 6.9A3.1 3.1 0 1 0 .4 5.4'],
  7: [5.8, 'M0 0H5.8L2 10'],
  8: [6, 'M3 0A2.4 2.3 0 1 0 3 4.6A2.4 2.3 0 1 0 3 0ZM3 4.6A3 2.7 0 1 0 3 10A3 2.7 0 1 0 3 4.6Z'],
  9: [6.2, 'M1.2 10C4.2 8.4 6.2 5.8 6.2 3.1A3.1 3.1 0 1 0 5.8 4.6'],
  '.': [0, 'M0 9.9V10'],
  ',': [0.7, 'M.7 9.7 0 11.6'],
  ':': [0, 'M0 3.4V3.5M0 9.1V9.2'],
  "'": [0, 'M0 0V2.4'],
  '-': [3.6, 'M0 5.4H3.6'],
  '+': [5, 'M0 5.4H5M2.5 2.9V7.9'],
  '_': [5, 'M0 10.8H5'],
  '/': [4.6, 'M4.6-.8 0 10.8'],
  '%': [8.4, 'M7 0 1.4 10M1.8 0A1.8 2.1 0 1 0 1.8 4.2A1.8 2.1 0 1 0 1.8 0ZM6.6 5.8A1.8 2.1 0 1 0 6.6 10A1.8 2.1 0 1 0 6.6 5.8Z'],
  '(': [1.8, 'M1.8-.8C-.6 2.6-.6 7.4 1.8 10.8'],
  ')': [1.8, 'M0-.8C2.4 2.6 2.4 7.4 0 10.8'],
  '#': [6.4, 'M2 0 1.2 10M5.2 0 4.4 10M0 3.2H6.4M0 6.8H6.4'],
  '?': [5.4, 'M0 2.2C.4.8 1.4 0 2.7 0C4.3 0 5.4 1 5.4 2.5C5.4 4.8 2.7 4.6 2.7 7.2M2.7 9.9V10'],
  '!': [0, 'M0 0V7M0 9.9V10'],
};

const SPACE = 4.2;
const PLAIN = { ı: 'i', ø: 'o', ł: 'l', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe' }; // letters NFD does not split

function letters(text) {
  return [...text.replace(/[ıøłđßæœ]/gi, (ch) => PLAIN[ch.toLowerCase()]).normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()]
    .filter((ch) => ch === ' ' || Object.hasOwn(GLYPHS, ch));
}

export function measure(text, size, tracking = 2.6) {
  const width = letters(text).reduce((w, ch) => w + (ch === ' ' ? SPACE : GLYPHS[ch][0]) + tracking, -tracking);
  return Math.max(0, width) * size / 10;
}

// `size` is the cap height and `y` the baseline, both in the units around it.
export function lettering(text, { x, y, size, weight = 1.5, tracking = 2.6, anchor = 'start', color }) {
  const scale = size / 10;
  const shift = { start: 0, middle: 0.5, end: 1 }[anchor] * measure(text, size, tracking);
  let pen = 0, out = '';
  for (const ch of letters(text)) {
    if (ch === ' ') { pen += SPACE + tracking; continue; }
    const [width, d] = GLYPHS[ch];
    out += `<path${pen ? ` transform="translate(${+pen.toFixed(2)})"` : ''} d="${d}"/>`;
    pen += width + tracking;
  }
  return `<g fill="none" stroke="${color}" stroke-width="${+(weight / scale).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" transform="translate(${+(x - shift).toFixed(1)} ${+(y - size).toFixed(1)}) scale(${+scale.toFixed(3)})">${out}</g>`;
}
