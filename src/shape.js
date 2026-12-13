// Tree -> geometry. Rings are polar curves around the pith: radius[i][k] is the
// outer edge of ring i at angle k. Nothing here knows about SVG or terminals.

import { hash, noise3, rng } from './random.js';

export const STEPS = 144;          // angular samples per ring
const TAU = Math.PI * 2;
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const apart = (a, b) => Math.abs(((a - b + Math.PI * 3) % TAU) - Math.PI);

export function shape(tree) {
  const seed = hash(tree.name.toLowerCase());
  const random = rng(seed);
  const noise = noise3(seed);
  const n = tree.rings.length;
  const angle = (k) => (k / STEPS) * TAU;
  const leanAngle = random() * TAU;

  // Where the fires hit. Spread out, so that no two scars overlap.
  const scars = [];
  const burnt = tree.rings.map((ring, index) => ({ ring, index })).filter((r) => r.ring.kind === 'fire')
    .sort((a, b) => b.ring.severity - a.ring.severity).slice(0, 4);
  const firstScar = random() * TAU;
  burnt.forEach(({ ring, index }, s) => {
    scars.push({ index, severity: ring.severity, angle: (firstScar + s * 2.4) % TAU, half: 0 });
  });

  const sum = tree.rings.reduce((t, r) => t + r.width, 0) + 0.35;
  let edge = new Float64Array(STEPS).fill(0.35 / sum * 0.6);
  const ideal = Float64Array.from(edge);
  const grown = scars.map(() => 0);
  const radius = [];

  tree.rings.forEach((ring, i) => {
    const w = ring.width / sum;
    const wild = Math.min(1, 0.09 / w); // very wide rings stay calm, or saplings turn into blobs
    const outer = new Float64Array(STEPS);
    for (let k = 0; k < STEPS; k++) {
      const a = angle(k), x = Math.cos(a), y = Math.sin(a);
      const full = w * (1 + wild * (0.34 * noise(x * 1.7, y * 1.7, i * 0.31) + 0.16 * noise(x * 4.5 + 9, y * 4.5, i * 0.6)));
      let rate = 1, healed = 1;
      scars.forEach((scar, s) => {
        if (i <= scar.index) return;
        // The wound closes from its sides as new wood rolls over it.
        const open = scar.half * (1 - clamp(grown[s] / (0.06 + 0.2 * scar.severity)));
        const off = apart(a, scar.angle);
        if (open > 0.01) {
          rate *= smooth(open * 0.75, open * 1.1 + 0.02, off);
          rate += 0.75 * Math.exp(-(((off - open * 1.35 - 0.03) / (scar.half * 0.3)) ** 2));
          if (off < open * 1.1 + 0.05) healed = 0;
        }
      });
      const missing = ideal[k] - edge[k];
      outer[k] = edge[k] + Math.max(0, full * rate) + (healed && missing > 0 ? missing * 0.16 : 0);
      ideal[k] += full;
    }
    scars.forEach((scar, s) => {
      if (i > scar.index) grown[s] += w;
      // A fire burns a patch of a certain length, so a thin stem is hit hardest.
      if (i === scar.index) scar.half = Math.min(0.95, (0.05 + 0.17 * scar.severity) / at(outer, scar.angle));
    });
    radius.push(outer);
    edge = outer;
  });

  // Lobes and lean apply to the whole trunk, so rings stay nested.
  const e = 0.5 * tree.lean;
  const form = (a, rho) => {
    const x = Math.cos(a), y = Math.sin(a), off = a - leanAngle;
    const lobes = 1 + rho * (0.085 * noise(x * 1.1 + 5, y * 1.1, rho * 0.8) + 0.03 * noise(x * 3.1, y * 3.1 + 7, rho * 1.5));
    return lobes * (e * Math.cos(off) + Math.sqrt(1 - (e * Math.sin(off)) ** 2));
  };
  for (let i = 0; i < n; i++) {
    const inner = radius[i - 1];
    for (let k = 0; k < STEPS; k++) {
      const r = radius[i][k] * form(angle(k), radius[i][k]);
      radius[i][k] = inner ? Math.max(inner[k], r) : r;
    }
  }

  // Bark: thick plates with deep furrows between them. More contributors, thicker bark.
  const outermost = radius[n - 1];
  const thickness = 0.028 + 0.085 * tree.bark;
  const bark = new Float64Array(STEPS * 4);
  const plates = [];
  for (let a = 0; a < TAU - 0.03;) {
    const width = Math.min(TAU - a, 0.045 + 0.1 * random());
    plates.push({ from: a, to: TAU - a - width < 0.03 ? TAU : a + width, height: 0.62 + 0.38 * random(), tilt: (random() - 0.5) * 0.5 });
    a = plates.at(-1).to;
  }
  let p = 0;
  for (let k = 0; k < bark.length; k++) {
    const a = (k / bark.length) * TAU;
    while (p < plates.length - 1 && a >= plates[p].to) p++;
    const plate = plates[p], u = ((a - plate.from) / (plate.to - plate.from)) * 2 - 1;
    const dome = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 3.5));
    const chip = 0.07 * noise(Math.cos(a) * 30, Math.sin(a) * 30, 8);
    bark[k] = at(outermost, a) + thickness * (0.34 + dome * (plate.height * (1 + plate.tilt * u) * 0.66 + chip));
  }

  // Fit into a circle of radius 1 around the middle of the trunk, not the pith.
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  bark.forEach((r, k) => {
    const a = (k / bark.length) * TAU, x = r * Math.cos(a), y = r * Math.sin(a);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  });
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let reach = 0;
  bark.forEach((r, k) => {
    const a = (k / bark.length) * TAU;
    reach = Math.max(reach, Math.hypot(r * Math.cos(a) - cx, r * Math.sin(a) - cy));
  });
  // Young trees are drawn smaller.
  const size = 0.62 + 0.38 * clamp(n / 20);
  const scale = size / reach;
  for (const ring of radius) for (let k = 0; k < STEPS; k++) ring[k] *= scale;
  for (let k = 0; k < bark.length; k++) bark[k] *= scale;

  return {
    seed, radius, bark, plates, size,
    pith: { x: -cx * scale, y: -cy * scale },
    scars: scars.map((scar) => burn({ ...scar, scale: size }, radius[scar.index], random)),
    cracks: cracks(tree.dryness, bark, radius[0], random),
    colors: tint(tree, noise),
  };
}

// Radius of a sampled polar curve at any angle.
export function at(curve, a) {
  const p = ((((a / TAU) % 1) + 1) % 1) * curve.length;
  const k = Math.floor(p) % curve.length, f = p - Math.floor(p);
  return curve[k] * (1 - f) + curve[(k + 1) % curve.length] * f;
}

// Charred wood, as a closed list of [angle, radius]. The first half is the burnt face.
function burn(scar, edge, random) {
  const steps = 36, face = [], depth = [];
  const wave = [random() * TAU, random() * TAU, random() * TAU];
  for (let s = 0; s <= steps; s++) {
    const u = (s / steps) * 2 - 1;
    const a = scar.angle + u * scar.half, r = at(edge, a);
    const rough = 1 + 0.2 * Math.sin(u * 4 + wave[0]) + 0.13 * Math.sin(u * 11 + wave[1]) + 0.07 * Math.sin(u * 27 + wave[2]);
    const bite = Math.sqrt(1 - u * u) * (0.022 + 0.07 * scar.severity) * rough;
    face.push([a, r]);
    depth.push([a, Math.max(r * 0.35, r - bite * scar.scale)]);
  }
  return { ...scar, outline: [...face, ...depth.reverse()] };
}

// Checks: dead wood dries, shrinks and splits. They open at the bark.
function cracks(dryness, bark, core, random) {
  if (dryness <= 0) return [];
  const list = [];
  const count = 2 + Math.round(dryness * 5);
  const first = random() * TAU;
  for (let c = 0; c < count; c++) {
    const main = c === 0;
    const reach = main ? 0.35 + 0.65 * dryness : (0.25 + 0.4 * random()) * (0.4 + 0.6 * dryness);
    const open = (main ? 0.075 : 0.03) * (0.3 + 0.7 * dryness);
    const left = [], right = [];
    let a = first + (c / count) * TAU + (random() - 0.5) * 0.5;
    const steps = 12, outer = at(bark, a), inner = Math.max(at(core, a) * 0.5, outer * (1 - reach));
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      a += (random() - 0.5) * 0.028;
      const r = u === 0 ? at(bark, a) * 1.02 : outer + (inner - outer) * u;
      const half = (open * outer * (1 - u) ** 0.8) / 2 / r;
      left.push([a - half * (0.8 + 0.4 * random()), r]);
      right.push([a + half * (0.8 + 0.4 * random()), r]);
    }
    list.push([...left, ...right.reverse()]);
  }
  return list;
}

export function mix(a, b, t) {
  const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const from = parse(a), to = parse(b);
  return '#' + from.map((v, i) => Math.round(clamp(v + (to[i] - v) * t, 0, 255)).toString(16).padStart(2, '0')).join('');
}

// Pale sapwood outside, darker heartwood inside, and no two rings quite alike.
function tint(tree, noise) {
  const [sap, heart, line] = tree.species.colors;
  const sum = tree.rings.reduce((t, r) => t + r.width, 0);
  let reach = 0;
  return tree.rings.map((ring, i) => {
    reach += ring.width / sum;
    let color = mix(heart, sap, smooth(0.5, 0.86, reach + 0.05 * noise(i * 0.4, 2, 2)));
    const shade = noise(i * 0.9, 1, 1);
    color = shade > 0 ? mix(color, '#fff6df', shade * 0.2) : mix(color, line, -shade * 0.2);
    if (ring.kind === 'drought') color = mix(color, line, 0.4);
    return color;
  });
}
