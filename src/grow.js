// History -> Tree. Everything the picture claims about a repo is decided here.
//
// History = {
//   name, language, now,
//   samples: [{ t, commits, added, deleted }],   any bucket size up to a week, bots left out
//   authors: [{ commits }],                      humans only
//   commits,                                     optional real total, when `authors` is capped
//   contributors,                                optional real count, when `authors` is capped
//   more,                                        optional, true when even that count is a minimum
// }

import { speciesFor } from './species.js';

const DAY = 864e5;
const EPOCH = Date.UTC(1990, 0, 1); // older than this is a broken clock, not an old repo
export const DROUGHT = 0.12; // a ring with at most this share of the usual commits
export const FIRE = 0.12; // a ring that loses at least this share of the code
export const UNITS = ['week', 'month', 'quarter', 'year'];

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

function floorTo(unit, t) {
  const d = new Date(t);
  const y = d.getUTCFullYear(), m = d.getUTCMonth();
  if (unit === 'year') return Date.UTC(y, 0, 1);
  if (unit === 'quarter') return Date.UTC(y, m - (m % 3), 1);
  if (unit === 'month') return Date.UTC(y, m, 1);
  return Date.UTC(y, m, d.getUTCDate() - d.getUTCDay()); // weeks start on Sunday, as on GitHub
}

function next(unit, t) {
  const d = new Date(t);
  const y = d.getUTCFullYear(), m = d.getUTCMonth();
  if (unit === 'year') return Date.UTC(y + 1, 0, 1);
  if (unit === 'quarter') return Date.UTC(y, m + 3, 1);
  if (unit === 'month') return Date.UTC(y, m + 1, 1);
  return t + 7 * DAY;
}

export function pickUnit(days) {
  if (days <= 150) return 'week';
  if (days <= 365 * 3.5) return 'month';
  if (days <= 365 * 30) return 'quarter';
  return 'year';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function label(unit, t) {
  const d = new Date(t);
  const y = d.getUTCFullYear(), m = d.getUTCMonth();
  if (unit === 'year') return `${y}`;
  if (unit === 'quarter') return `Q${m / 3 + 1} ${y}`;
  if (unit === 'month') return `${MONTHS[m]} ${y}`;
  return `${MONTHS[m]} ${d.getUTCDate()}, ${y}`;
}

function quantile(values, q) {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

export function grow(history, options = {}) {
  const now = history.now ?? Date.now();
  const samples = history.samples
    .filter((s) => s.t >= EPOCH && s.t <= now + DAY && (s.commits || s.added || s.deleted))
    .sort((a, b) => a.t - b.t);
  const committed = samples.filter((s) => s.commits > 0);
  // A handful of commits dated years before all others come from a wrong clock
  // or an import (Linux has some). They would add a drought that never happened.
  const few = committed.reduce((n, s) => n + s.commits, 0) * 0.0005;
  let stray = 0;
  for (let seen = 0; stray < committed.length && seen + committed[stray].commits <= few; stray++) seen += committed[stray].commits;
  if (stray && committed[stray].t - committed[0].t > 365 * DAY) committed.splice(0, stray);
  if (!committed.length) throw new Error('This is still a seed: no commits by humans yet.');

  const born = committed[0].t;
  const lastActive = committed.at(-1).t;
  const unit = options.unit ?? pickUnit((lastActive - born) / DAY);
  if (!UNITS.includes(unit)) throw new Error(`Unknown unit "${unit}". Use one of: ${UNITS.join(', ')}.`);

  // One ring per period, quiet ones included. A tree stops making rings when it
  // dies, so nothing is drawn after the last commit; cracks tell that part.
  const rings = [];
  for (let start = floorTo(unit, born); start <= lastActive; start = next(unit, start)) {
    rings.push({ start, end: next(unit, start), label: label(unit, start), commits: 0, added: 0, deleted: 0, kind: 'growth', severity: 0 });
  }
  let i = 0;
  for (const s of samples) {
    if (s.t < rings[0].start) continue;
    while (i < rings.length - 1 && s.t >= rings[i].end) i++;
    if (s.t >= rings[i].end) break;
    rings[i].commits += s.commits;
    rings[i].added += s.added;
    rings[i].deleted += s.deleted;
  }

  const active = rings.map((r) => r.commits).filter(Boolean);
  const typical = quantile(active, 0.5);
  const good = Math.max(1, quantile(active, 0.9));
  let standing = 0;
  rings.forEach((ring, index) => {
    ring.width = Math.max(0.07, clamp((ring.commits / good) ** 0.6, 0, 1.45));

    // Drought: far below this repo's own normal. The first and last ring are
    // only partly lived through, so they are not judged.
    const judged = index > 0 && index < rings.length - 1;
    if (judged && typical >= 4 && ring.commits <= typical * DROUGHT) ring.kind = 'drought';

    // Fire: the period ended with at least 12% less code than it started with.
    const lost = ring.deleted - ring.added;
    if (standing >= 1000 && lost / standing >= FIRE) {
      ring.kind = 'fire';
      ring.severity = clamp(lost / standing);
    }
    standing = Math.max(0, standing - lost);
  });

  const total = Math.max(history.commits ?? 0, history.authors.reduce((n, a) => n + a.commits, 0));
  const top = history.authors.reduce((n, a) => Math.max(n, a.commits), 0);
  const contributors = Math.max(history.contributors ?? 0, history.authors.length, 1);
  const share = total ? top / total : 1;
  const idle = Math.max(0, (now - lastActive) / DAY);

  return {
    name: String(history.name).replace(/\p{Cc}/gu, ''), // a folder name can hold terminal codes
    language: history.language ?? null,
    species: speciesFor(history.language),
    unit,
    born,
    lastActive,
    years: (lastActive - born) / (365.25 * DAY),
    commits: rings.reduce((n, r) => n + r.commits, 0),
    contributors,
    more: Boolean(history.more),
    share,
    rings,
    lean: clamp((share - 0.12) / 0.68),
    bark: clamp(0.06 + Math.log10(contributors) / 3),
    // Whole months, so a daily job does not redraw the tree for nothing.
    dryness: clamp((Math.floor(idle / 30) - 5) / 43),
    status: idle < 180 ? 'living' : idle < 730 ? 'dormant' : 'deadwood',
  };
}

// Longest run of drought rings, or null.
export function worstDrought(tree) {
  let best = null, run = null;
  tree.rings.forEach((ring, index) => {
    run = ring.kind === 'drought' ? { from: run?.from ?? index, to: index } : null;
    if (run && (!best || run.to - run.from > best.to - best.from)) best = run;
  });
  return best;
}

export const bestRing = (tree) => tree.rings.reduce((a, b) => (b.commits > a.commits ? b : a));
export const fires = (tree) => tree.rings.filter((r) => r.kind === 'fire').sort((a, b) => b.severity - a.severity);
