import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { grow } from '../src/grow.js';
import { shape, STEPS, at } from '../src/shape.js';

const NOW = Date.UTC(2040, 0, 1);
const HEX = /^#[0-9a-f]{6}$/;

function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function randomHistory(seed, months) {
  const r = lcg(seed);
  const samples = [];
  for (let i = 0; i < months; i++) {
    const edge = i === 0 || i === months - 1;
    const commits = edge ? 1 + Math.floor(r() * 50) : r() < 0.2 ? 0 : Math.floor(r() * 300);
    const added = Math.floor(r() * 6000) + (i === 0 ? 8000 : 0);
    const deleted = r() < 0.15 ? Math.floor(r() * 25000) : Math.floor(r() * 1500);
    samples.push({ t: Date.UTC(2005, i, 15), commits, added, deleted });
  }
  const authors = Array.from({ length: 1 + Math.floor(r() * 12) }, () => ({ commits: 1 + Math.floor(r() * 100) }));
  const language = ['Rust', 'Python', 'COBOL', null, 'Nonsense'][Math.floor(r() * 5)];
  return { name: `owner${seed}/repo-${Math.floor(r() * 1000)}`, language, now: NOW, samples, authors };
}

function assertSound(tree, geo, where) {
  const n = tree.rings.length;
  assert.equal(geo.radius.length, n, where);
  for (let i = 0; i < n; i++) {
    assert.equal(geo.radius[i].length, STEPS, where);
    for (let k = 0; k < STEPS; k++) {
      const r = geo.radius[i][k];
      assert.ok(Number.isFinite(r) && r >= 0, `${where}: ring ${i} angle ${k} is ${r}`);
      if (i) assert.ok(r >= geo.radius[i - 1][k], `${where}: ring ${i} crosses ring ${i - 1} at angle ${k}`);
    }
  }
  const outer = geo.radius[n - 1];
  assert.equal(geo.bark.length, STEPS * 4, where);
  geo.bark.forEach((r, k) => {
    assert.ok(Number.isFinite(r), where);
    if (k % 4 === 0) assert.ok(r > outer[k / 4], `${where}: bark below the outer ring at ${k}`);
  });
  assert.ok(Number.isFinite(geo.pith.x) && Number.isFinite(geo.pith.y), where);
  assert.ok(Number.isFinite(geo.size) && geo.size > 0 && geo.size <= 1, where);
  const points = [...geo.scars.flatMap((s) => s.outline), ...geo.cracks.flat()];
  for (const [a, r] of points) assert.ok(Number.isFinite(a) && Number.isFinite(r) && r > 0, `${where}: bad scar or crack point`);
  assert.equal(geo.colors.length, n, where);
  for (const c of geo.colors) assert.match(c, HEX, where);
  for (const p of geo.plates) assert.ok(p.to > p.from && Number.isFinite(p.height), where);
}

describe('shape: rings never cross', () => {
  const sizes = [1, 2, 3, 5, 12, 24, 60, 101, 120, 150];
  let fireCount = 0;

  for (const months of sizes) {
    test(`should keep rings nested and finite for random histories of ${months} ring(s)`, () => {
      for (let seed = 1; seed <= 6; seed++) {
        const tree = grow(randomHistory(seed * 97 + months, months), { unit: 'month' });
        assert.equal(tree.rings.length, months);
        fireCount += tree.rings.filter((r) => r.kind === 'fire').length;
        assertSound(tree, shape(tree), `seed ${seed}, ${months} rings`);
      }
    });
  }

  test('should have exercised fires in the random histories', () => {
    assert.ok(fireCount > 5, `only ${fireCount} fires were generated`);
  });

  test('should keep rings nested for many random trees of any size', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const months = 1 + (seed * 7) % 70;
      const tree = grow(randomHistory(seed, months), { unit: 'month' });
      assertSound(tree, shape(tree), `seed ${seed}`);
    }
  });

  test('should survive a fire in the first ring', () => {
    for (const months of [1, 2, 10, 110]) {
      const tree = grow(randomHistory(5, months), { unit: 'month' });
      tree.rings[0].kind = 'fire';
      tree.rings[0].severity = 0.9;
      assertSound(tree, shape(tree), `${months} rings`);
    }
  });

  test('should survive a fire in the last ring', () => {
    for (const months of [1, 2, 10, 110]) {
      const tree = grow(randomHistory(6, months), { unit: 'month' });
      const last = tree.rings.at(-1);
      last.kind = 'fire';
      last.severity = 1;
      assertSound(tree, shape(tree), `${months} rings`);
    }
  });

  test('should survive fires in every ring, with severities from 0 to 1', () => {
    for (const severity of [0, 0.12, 0.5, 1]) {
      const tree = grow(randomHistory(7, 40), { unit: 'month' });
      for (const r of tree.rings) Object.assign(r, { kind: 'fire', severity });
      assertSound(tree, shape(tree), `severity ${severity}`);
    }
  });

  test('should survive extreme traits', () => {
    for (const [lean, bark, dryness] of [[0, 0.06, 0], [1, 1, 1], [1, 0.06, 1], [0, 1, 0.5]]) {
      const tree = { ...grow(randomHistory(8, 30), { unit: 'month' }), lean, bark, dryness };
      assertSound(tree, shape(tree), `${lean}/${bark}/${dryness}`);
    }
  });

  test('should survive ring widths at both extremes', () => {
    const tree = grow(randomHistory(9, 20), { unit: 'month' });
    tree.rings.forEach((r, i) => { r.width = i % 2 ? 0.07 : 1.45; });
    assertSound(tree, shape(tree), 'extreme widths');
  });
});

describe('shape: determinism and scars', () => {
  test('should produce identical geometry for the same tree', () => {
    const tree = grow(randomHistory(3, 30), { unit: 'month' });
    const a = shape(tree), b = shape(tree);
    assert.deepEqual(a.radius.map((x) => [...x]), b.radius.map((x) => [...x]));
    assert.deepEqual(a.scars, b.scars);
    assert.deepEqual(a.cracks, b.cracks);
  });

  test('should produce different geometry for a different name', () => {
    const history = randomHistory(3, 30);
    const a = shape(grow(history, { unit: 'month' }));
    const b = shape(grow({ ...history, name: 'someone/else' }, { unit: 'month' }));
    assert.notEqual(a.seed, b.seed);
    assert.notDeepEqual([...a.radius[10]], [...b.radius[10]]);
  });

  test('should make one scar per fire, at most four, none without fires', () => {
    const tree = grow(randomHistory(3, 30), { unit: 'month' });
    for (const r of tree.rings) Object.assign(r, { kind: 'growth', severity: 0 });
    assert.equal(shape(tree).scars.length, 0);
    for (const i of [3, 8, 9, 14, 20, 25]) Object.assign(tree.rings[i], { kind: 'fire', severity: 0.3 });
    assert.equal(shape(tree).scars.length, 4);
    for (const r of tree.rings) Object.assign(r, { kind: 'growth', severity: 0 });
    Object.assign(tree.rings[8], { kind: 'fire', severity: 0.3 });
    assert.equal(shape(tree).scars.length, 1);
  });

  test('should only crack dry trees', () => {
    const tree = grow(randomHistory(4, 20), { unit: 'month' });
    assert.equal(shape({ ...tree, dryness: 0 }).cracks.length, 0);
    assert.ok(shape({ ...tree, dryness: 0.5 }).cracks.length >= 2);
    assert.ok(shape({ ...tree, dryness: 1 }).cracks.length > shape({ ...tree, dryness: 0.2 }).cracks.length);
  });

  test('should draw young trees smaller than old ones', () => {
    const young = shape(grow(randomHistory(2, 3), { unit: 'month' }));
    const old = shape(grow(randomHistory(2, 40), { unit: 'month' }));
    assert.ok(young.size < old.size);
  });

  test('should interpolate polar curves with at() across the wrap-around', () => {
    const curve = Float64Array.from({ length: 4 }, (_, k) => k + 1);
    assert.equal(at(curve, 0), 1);
    assert.ok(Math.abs(at(curve, Math.PI * 2) - 1) < 1e-9);
    assert.ok(Math.abs(at(curve, -Math.PI / 2) - 4) < 1e-9);
    assert.ok(Math.abs(at(curve, (Math.PI * 2 * 3.5) / 4) - 2.5) < 1e-9);
  });
});
