// Geometry -> text. Half blocks give two pixels per character cell.

import { at, mix, shape } from './shape.js';

const SAMPLES = [0.17, 0.5, 0.83];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function cube([r, g, b]) {
  const step = (v) => (v < 48 ? 0 : v < 115 ? 1 : Math.min(5, Math.floor((v - 35) / 40)));
  return 16 + 36 * step(r) + 6 * step(g) + step(b);
}

// `depth` is what tty.WriteStream#getColorDepth() returns: 24, 8, 4 or 1.
export function print(tree, { width = 56, depth = 24 } = {}) {
  const geo = shape(tree);
  const [, , line, barkColor] = tree.species.colors;
  const bark = rgb(barkColor), furrow = rgb(mix(barkColor, '#000000', 0.5));
  const char = [26, 15, 9];
  const inside = (polygon, a, r) => {
    let hit = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [ai, ri] = polygon[i], [aj, rj] = polygon[j];
      const x = r * Math.cos(a), y = r * Math.sin(a);
      const xi = ri * Math.cos(ai), yi = ri * Math.sin(ai), xj = rj * Math.cos(aj), yj = rj * Math.sin(aj);
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  const dark = [...geo.scars.map((s) => s.outline), ...geo.cracks];
  const pixel = 2 * geo.size / width;

  // Rings thinner than a few pixels would blur into one brown patch, so
  // neighbours share a line until there is room for the next one.
  const mean = (curve) => curve.reduce((s, r) => s + r, 0) / curve.length;
  const edges = [], wood = [], ink = [];
  let from = 0;
  geo.radius.forEach((curve, i) => {
    const lastOne = i === geo.radius.length - 1;
    if (!lastOne && mean(curve) - (edges.length ? mean(edges.at(-1)) : 0) < pixel * 2.7) return;
    const middle = geo.colors[(from + i) >> 1];
    edges.push(curve);
    wood.push(rgb(mix(middle, '#fff1cf', 0.08)));
    ink.push(rgb(mix(middle, line, 0.85)));
    from = i + 1;
  });

  function colour(x, y) {
    const dx = x - geo.pith.x, dy = y - geo.pith.y, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    if (r > at(geo.bark, a)) return null;
    if (dark.some((polygon) => inside(polygon, a, r))) return char;
    let low = 0, high = edges.length;
    while (low < high) { const mid = (low + high) >> 1; if (at(edges[mid], a) < r) low = mid + 1; else high = mid; }
    if (low === edges.length) return Math.sin(a * 90) > 0.75 ? furrow : bark;
    return at(edges[low], a) - r < pixel * 0.95 ? ink[low] : wood[low];
  }

  // Average a few samples per pixel. Mostly empty pixels stay transparent.
  const rows = [];
  for (let py = 0; py < width; py++) {
    const row = [];
    for (let px = 0; px < width; px++) {
      const sum = [0, 0, 0];
      let hits = 0;
      for (const sy of SAMPLES) for (const sx of SAMPLES) {
        const c = colour(((px + sx) / width * 2 - 1) * geo.size, ((py + sy) / width * 2 - 1) * geo.size);
        if (c) { hits++; c.forEach((v, i) => { sum[i] += v; }); }
      }
      row.push(hits >= 5 ? sum.map((v) => Math.round(v / hits)) : null);
    }
    rows.push(row);
  }

  if (depth < 8) return shade(rows);
  const fg = (c) => (depth >= 24 ? `38;2;${c.join(';')}` : `38;5;${cube(c)}`);
  const bg = (c) => (depth >= 24 ? `48;2;${c.join(';')}` : `48;5;${cube(c)}`);
  const out = [];
  for (let y = 0; y < width; y += 2) {
    let text = '', style = '';
    for (let x = 0; x < width; x++) {
      const top = rows[y][x], bottom = rows[y + 1]?.[x] ?? null;
      const want = top && bottom ? `${fg(top)};${bg(bottom)}` : top ? fg(top) : bottom ? fg(bottom) : '';
      if (want !== style) { text += want ? `\x1b[0;${want}m` : '\x1b[0m'; style = want; }
      text += top ? '▀' : bottom ? '▄' : ' ';
    }
    out.push(text.trimEnd() + (style ? '\x1b[0m' : ''));
  }
  return out.join('\n');
}

// No colour: dark wood gets dense characters.
function shade(rows) {
  const ramp = ' .:-=+*#%@';
  const out = [];
  for (let y = 0; y + 1 < rows.length; y += 2) {
    out.push(rows[y].map((top, x) => {
      const c = top ?? rows[y + 1][x];
      if (!c) return ' ';
      return ramp[Math.min(9, 1 + Math.floor((1 - (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255) * 9))];
    }).join('').trimEnd());
  }
  return out.join('\n');
}
