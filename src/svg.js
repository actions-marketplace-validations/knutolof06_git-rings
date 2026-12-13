// Geometry -> SVG string. No DOM, so the same code runs in Node and in a page.

import { fires, worstDrought } from './grow.js';
import { rng } from './random.js';
import { readings, summary } from './report.js';
import { at, mix, shape, STEPS } from './shape.js';
import { lettering, measure } from './lettering.js';

const TAU = Math.PI * 2;
const UNIT = 2000; // the trunk is drawn on whole numbers in a circle of this radius
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pair = (x, y) => `${x}${y < 0 ? '' : ' '}${y}`;

// A closed smooth curve in about 9 bytes per point: after one Q, every T mirrors
// the last control point. We track that mirrored point, so rounding never adds up.
function loop(points) {
  const n = points.length;
  let x = Math.round((points[n - 1][0] + points[0][0]) / 2), y = Math.round((points[n - 1][1] + points[0][1]) / 2);
  let cx = Math.round(points[0][0]), cy = Math.round(points[0][1]);
  let d = `M${pair(x, y)}`;
  for (let k = 1; k <= n; k++) {
    const [px, py] = points[k % n];
    const nx = Math.round((cx + px) / 2), ny = Math.round((cy + py) / 2);
    d += k === 1 ? `q${pair(cx - x, cy - y)} ${pair(nx - x, ny - y)}` : `${k === 2 ? 't' : ny - y < 0 && nx - x < 0 ? '' : ' '}${pair(nx - x, ny - y)}`;
    x = nx; y = ny;
    cx = 2 * nx - cx; cy = 2 * ny - cy;
  }
  return d + 'Z';
}

function sharp(points, close = true) {
  let x = 0, y = 0;
  return points.map(([px, py], i) => {
    const dx = Math.round(px) - x, dy = Math.round(py) - y;
    x += dx; y += dy;
    return (i ? 'l' : 'm') + pair(dx, dy);
  }).join('').replace('m', 'M') + (close ? 'Z' : '');
}

const polar = (curve) => Array.from(curve, (r, k) => {
  const a = (k / curve.length) * TAU;
  return [r * Math.cos(a) * UNIT, r * Math.sin(a) * UNIT];
});
const spot = ([a, r]) => [r * Math.cos(a) * UNIT, r * Math.sin(a) * UNIT];

// The trunk, centred on 0,0. `px` is its radius on screen, used to decide how
// much detail is worth its bytes.
function trunk(tree, geo, { px, id, animate }) {
  const [sap, heart, line, barkColor] = tree.species.colors;
  const random = rng(geo.seed ^ 0x5eed);
  const n = geo.radius.length;
  const k = UNIT / px; // one screen pixel
  const step = clamp(1600 / n, 12, 90);
  const late = (i) => (animate ? ` class="g" style="animation-delay:${Math.round(i * step)}ms"` : '');
  const out = [];

  // Bark: dark furrows, plates on top, then the pale living layer under them.
  const last = geo.radius[n - 1];
  const within = (f) => (a) => { const e = at(last, a); return e + (at(geo.bark, a) - e) * f; };
  const dark = mix(barkColor, '#000000', 0.62);
  let plates = '', lit = '', flakes = '';
  for (const { from, to, height } of geo.plates) {
    const gap = Math.min(0.007, (to - from) * 0.12), [a, b] = [from + gap, to - gap];
    const arc = (f, flip) => {
      const points = Array.from({ length: 7 }, (_, s) => { const t = a + ((b - a) * s) / 6; return spot([t, within(f)(t)]); });
      return flip ? points.reverse() : points;
    };
    const path = sharp([...arc(0.2), ...arc(0.93, true)]);
    if (height > 0.82) lit += path; else plates += path;
    for (let f = 0.34 + random() * 0.12; f < 0.86; f += 0.15 + random() * 0.14) flakes += sharp(arc(f), false);
  }
  out.push(`<g${late(n)}><path fill="${dark}" d="${sharp(polar(geo.bark))}"/>`
    + `<path fill="${barkColor}" d="${plates}"/><path fill="${mix(barkColor, '#ffffff', 0.1)}" d="${lit}"/>`
    + `<path fill="none" stroke="${dark}" stroke-opacity=".55" stroke-width="${Math.round(0.9 * k)}" d="${flakes}"/>`
    + `<path fill="${mix(barkColor, heart, 0.55)}" d="${loop(Array.from({ length: STEPS }, (_, s) => spot([(s / STEPS) * TAU, within(0.2)((s / STEPS) * TAU)])))}"/></g>`);

  // Rings, outermost first. The stroke is the dark latewood line.
  const grain = ['', '', ''];
  for (let i = n - 1; i >= 0; i--) {
    const ring = tree.rings[i], curve = geo.radius[i], before = geo.radius[i - 1];
    const wide = (curve.reduce((s, r) => s + r, 0) - (before ? before.reduce((s, r) => s + r, 0) : 0)) / curve.length * px;
    const stroke = ring.kind === 'drought' ? 1 : clamp(wide * 0.15, 0.6, 2.3);
    const ink = i === n - 1 ? mix(sap, line, 0.5) : mix(geo.colors[i], line, clamp(0.62 + wide * 0.02, 0.62, 0.9));
    out.push(`<path${late(i)} fill="${geo.colors[i]}" stroke="${ink}" stroke-width="${Math.round(stroke * k)}" d="${loop(polar(curve))}"/>`);
    // Wide rings show their own fine grain, denser towards the outer edge.
    const cuts = wide > 34 ? [0.16, 0.3, 0.43, 0.54, 0.64, 0.73, 0.81, 0.88, 0.94] : wide > 17 ? [0.28, 0.5, 0.68, 0.81, 0.91] : wide > 8 ? [0.5, 0.74, 0.89] : wide > 5 ? [0.76] : [];
    for (const f of cuts) {
      const base = before ?? new Float64Array(curve.length);
      const wobble = curve.map((r, s) => base[s] + (r - base[s]) * (f + 0.025 * Math.sin(s * 0.35 + i)));
      const layer = f < 0.5 ? 0 : f < 0.8 ? 1 : 2;
      grain[layer] += loop(polar(wobble));
    }
  }

  out.push(`<g${late(n)} fill="none">`);
  grain.forEach((d, layer) => {
    if (d) out.push(`<path stroke="${line}" stroke-opacity="${[0.16, 0.24, 0.36][layer]}" stroke-width="${Math.round(0.7 * k)}" d="${d}"/>`);
  });

  // Medullary rays.
  const rays = ['', ''];
  for (let r = 0; r < 170; r++) {
    const a = random() * TAU, edge = at(last, a);
    const from = Math.sqrt(random()) * 0.85, to = Math.min(0.985, from + 0.08 + random() * 0.4);
    rays[r % 2] += sharp([spot([a, edge * from]), spot([a + (random() - 0.5) * 0.02, edge * to])], false);
  }
  out.push(`<path stroke="${line}" stroke-opacity=".17" stroke-width="${Math.round(0.8 * k)}" d="${rays[0]}"/>`
    + `<path stroke="#fff4d8" stroke-opacity=".2" stroke-width="${Math.round(0.9 * k)}" d="${rays[1]}"/>`);

  // The chainsaw leaves shallow arcs across the cut.
  let saw = '';
  const tilt = random() * TAU;
  for (let s = -17; s <= 17; s++) {
    const off = (s + (random() - 0.5) * 0.7) * UNIT / 17;
    const turn = (x, y) => [x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt)].map(Math.round);
    const [x0, y0] = turn(-UNIT, off), [x1, y1] = turn(0, off + 190), [x2, y2] = turn(UNIT, off);
    saw += `M${pair(x0, y0)}Q${pair(x1, y1)} ${pair(x2, y2)}`;
  }
  out.push(`<path clip-path="url(#${id}c)" stroke="#2a1608" stroke-opacity=".055" stroke-width="${Math.round(3.2 * k)}" d="${saw}"/>`);
  out.push(`<path fill="#000" filter="url(#${id}t)" d="${loop(polar(last))}"/>`);

  // Burns: a stain that bleeds towards the pith, then char.
  for (const scar of geo.scars) {
    const half = scar.outline.length / 2, face = scar.outline.slice(0, half), deep = scar.outline.slice(half);
    for (const f of [1.1, 0.7, 0.35]) {
      const stain = deep.map(([a, r]) => [scar.angle + (a - scar.angle) * (1 - 0.18 * f), r - (at(geo.radius[scar.index], a) - r) * 1.5 * f]);
      out.push(`<path fill="#3a1a08" fill-opacity=".17" d="${sharp([...face, ...stain].map(spot))}"/>`);
    }
    out.push(`<path fill="#1a0f09" d="${sharp(scar.outline.map(spot))}"/>`);
  }
  for (const crack of geo.cracks) {
    out.push(`<path fill="#1b100a" stroke="${mix(line, '#000000', 0.3)}" stroke-opacity=".5" stroke-width="${Math.round(k)}" stroke-linejoin="round" d="${sharp(crack.map(spot))}"/>`);
  }
  out.push(`<circle r="${Math.round(2.6 * k)}" fill="${mix(line, '#000000', 0.35)}"/></g>`);

  const defs = `<clipPath id="${id}c"><path d="${loop(polar(last))}"/></clipPath>`
    + `<filter id="${id}t" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".8 .7" numOctaves="3" seed="${geo.seed % 997}"/>`
    + `<feColorMatrix values="0 0 0 0 .16 0 0 0 0 .08 0 0 0 0 .03 0 0 0 -1.1 .62"/><feComposite in2="SourceGraphic" operator="in"/></filter>`;
  return { defs, body: out.join('') };
}

const MOTION = '<style>@media (prefers-reduced-motion:no-preference){.g{animation:g .5s ease-out backwards}@keyframes g{from{opacity:0}}}</style>';

function open(width, height, tree) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img">`
    + `<title>${escape(`The tree rings of ${tree.name}`)}</title><desc>${escape(summary(tree))}</desc>`;
}

// Only the cut, on a transparent background.
export function slice(tree, { size = 800, animate = true } = {}) {
  const geo = shape(tree);
  const px = size / 2 - 4;
  const id = `r${geo.seed.toString(36)}s`;
  const { defs, body } = trunk(tree, geo, { px, id, animate });
  return open(size, size, tree) + (animate ? MOTION : '') + `<defs>${defs}</defs>`
    + `<g transform="translate(${size / 2 + geo.pith.x * px} ${size / 2 + geo.pith.y * px}) scale(${+(px / UNIT).toFixed(5)})">${body}</g></svg>\n`;
}

const PAINT = { board: '#23392f', edge: '#e9d9b0', text: '#f3e6c4', soft: '#b9c4a5', fire: '#ff9a5c', dry: '#d9c48a' };

// The whole reading, on a trail sign.
export function sign(tree, { animate = true } = {}) {
  const geo = shape(tree);
  const W = 1200, H = 630, px = 272;
  const id = `r${geo.seed.toString(36)}`;
  const { defs, body } = trunk(tree, geo, { px, id, animate });
  const left = 654, width = 486;
  const fit = (string, size, tracking) => Math.min(size, size * width / Math.max(1, measure(string, size, tracking)));
  const slash = tree.name.lastIndexOf('/');
  const owner = slash > 0 ? tree.name.slice(0, slash) : '', repo = tree.name.slice(slash + 1);
  const { name, latin, why } = tree.species;
  const facts = readings(tree);
  const big = fit(repo, 58, 2.8);

  // Stack the lines, then centre the whole block on the board.
  const text = [];
  let y = 0;
  const put = (words, gap, size, weight, color, tracking) => {
    y += gap + size;
    const line = { x: left + weight / 2, y, size, weight, color, tracking };
    text.push((top) => lettering(words, { ...line, y: line.y + top }));
  };
  if (owner) put(owner, 0, fit(owner, 15), 2, PAINT.soft);
  put(repo, owner ? 18 : 0, big, big * 0.15, PAINT.text, 2.8);
  put(name, 30, fit(name, 18), 2.6, PAINT.text);
  put(latin, 13, fit(latin, 10.5), 1.4, PAINT.soft);
  put(why, 11, fit(why, 10.5), 1.4, PAINT.soft);
  facts.forEach(({ kind, text: words }, i) => {
    put(words, i ? 12 : 28, fit(words, 12.5), 1.7, kind === 'fire' ? PAINT.fire : kind === 'drought' ? PAINT.dry : PAINT.text);
  });
  const strip = y + 46, top = (H - (strip + 48 + 28)) / 2;

  return open(W, H, tree) + (animate ? MOTION : '') + `<defs>${defs}</defs>`
    + `<rect width="${W}" height="${H}" rx="26" fill="${PAINT.board}"/>`
    + `<rect x="13" y="13" width="${W - 26}" height="${H - 26}" rx="16" fill="none" stroke="${PAINT.edge}" stroke-width="3"/>`
    + `<g transform="translate(${328 + geo.pith.x * px} ${H / 2 + geo.pith.y * px}) scale(${+(px / UNIT).toFixed(5)})">${body}</g>`
    + text.map((line) => line(top)).join('') + core(tree, geo, left, strip + top, width) + '</svg>\n';
}

// What a forester pulls out with an increment borer: pith on the left, bark on
// the right. This is the part you can actually read dates off.
function core(tree, geo, x, middle, width) {
  const y = Math.round(middle);
  const n = tree.rings.length, [, , line, barkColor] = tree.species.colors;
  const height = 48, cap = 9, inner = width - cap;
  const total = tree.rings.reduce((s, r) => s + r.width, 0);
  const edge = [0];
  for (const ring of tree.rings) edge.push(edge.at(-1) + (ring.width / total) * inner);
  const round = (v) => +v.toFixed(1);
  let out = '', marks = '';
  tree.rings.forEach((ring, i) => {
    const w = edge[i + 1] - edge[i];
    out += `<rect x="${round(x + edge[i])}" y="${y}" width="${round(w + 0.4)}" height="${height}" fill="${geo.colors[i]}"/>`;
    const late = clamp(w * 0.16, 0.5, 2.4);
    out += `<rect x="${round(x + edge[i + 1] - late)}" y="${y}" width="${round(late)}" height="${height}" fill="${mix(geo.colors[i], line, 0.75)}"/>`;
  });
  for (const ring of fires(tree).slice(0, 4)) {
    const i = tree.rings.indexOf(ring), w = Math.max(5, (edge[i + 1] - edge[i]) * 0.5), cx = x + edge[i + 1];
    out += `<path fill="#170d08" d="M${round(cx - w)} ${y}H${round(cx)}V${y + height}H${round(cx - w * 0.7)}l${round(w * 0.25)}-12-${round(w * 0.35)}-10 ${round(w * 0.3)}-11Z"/>`;
    marks += `<path fill="${PAINT.fire}" d="M${round(cx - 4.5)} ${y - 13}h9l-4.5 8Z"/>`;
  }
  const dry = worstDrought(tree);
  if (dry && dry.to > dry.from) {
    marks += `<path fill="none" stroke="${PAINT.dry}" stroke-width="2" stroke-linecap="round" d="M${round(x + edge[dry.from])} ${y - 8}H${round(x + edge[dry.to + 1])}"/>`;
  }
  out += `<rect x="${round(x + inner)}" y="${y}" width="${cap}" height="${height}" fill="${barkColor}"/>`;

  // Old trees are dated by year, young ones by month or week, wherever it fits.
  const yearOf = (ring) => new Date(ring.start).getUTCFullYear();
  const young = tree.unit === 'week' || (tree.unit === 'month' && n <= 24);
  let free = -Infinity;
  tree.rings.forEach((ring, i) => {
    const turn = i === 0 || yearOf(ring) !== yearOf(tree.rings[i - 1]);
    if (!turn && !young) return;
    const words = !young || (turn && i && tree.unit === 'month') ? `${yearOf(ring)}`
      : i === 0 && tree.unit === 'month' ? ring.label : ring.label.replace(/,? \d{4}$/, '');
    const from = x + edge[i], w = measure(words, 10);
    if (from < free || from + w > x + width) return;
    marks += `<path stroke="${PAINT.soft}" stroke-width="1.5" d="M${round(from)} ${y + height + 5}v7"/>` + lettering(words, { x: from, y: y + height + 28, size: 10, weight: 1.35, color: PAINT.soft });
    free = from + w + 16;
  });
  return `<clipPath id="r${geo.seed.toString(36)}k"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="7"/></clipPath><g clip-path="url(#r${geo.seed.toString(36)}k)">${out}</g>${marks}`;
}
