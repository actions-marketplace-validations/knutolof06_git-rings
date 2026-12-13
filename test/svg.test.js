import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { grow, sign, slice } from '../src/index.js';

const NOW = Date.UTC(2040, 0, 1);

function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function history(seed, months, name = `owner/repo${seed}`, extra = {}) {
  const r = lcg(seed);
  const samples = [];
  for (let i = 0; i < months; i++) {
    samples.push({
      t: Date.UTC(2005, i, 15),
      commits: i === 0 || i === months - 1 ? 3 : Math.floor(r() * 120),
      added: Math.floor(r() * 5000) + (i === 0 ? 9000 : 0),
      deleted: r() < 0.2 ? Math.floor(r() * 12000) : Math.floor(r() * 800),
    });
  }
  return { name, language: 'Go', now: NOW, samples, authors: [{ commits: 40 }, { commits: 20 }], ...extra };
}
const tree = (seed = 1, months = 30, name, extra) => grow(history(seed, months, name, extra), { unit: 'month' });

// A tiny tag balancer: enough to catch a missing or misplaced closing tag.
function assertBalanced(svg) {
  const stack = [];
  const re = /<(\/?)([A-Za-z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  let m, last = 0;
  while ((m = re.exec(svg))) {
    const between = svg.slice(last, m.index);
    assert.doesNotMatch(between, /</, 'stray < outside a tag');
    last = re.lastIndex;
    const [, closing, tag, , selfClosing] = m;
    if (selfClosing) continue;
    if (closing) assert.equal(stack.pop(), tag, `unbalanced </${tag}>`);
    else stack.push(tag);
  }
  assert.doesNotMatch(svg.slice(last), /</, 'stray < after the last tag');
  assert.deepEqual(stack, [], 'unclosed tags');
}

function assertWellFormed(svg) {
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.endsWith('</svg>\n'));
  assert.doesNotMatch(svg, /NaN|undefined|Infinity|null/);
  assert.doesNotMatch(svg, /&(?!#\d+;)/, 'raw ampersand');
  assertBalanced(svg);
}

for (const [style, draw] of [['sign', sign], ['slice', slice]]) {
  describe(`${style}`, () => {
    test('should be byte-identical for the same input', () => {
      assert.equal(draw(tree(1)), draw(tree(1)));
      assert.equal(draw(tree(1), { animate: false }), draw(tree(1), { animate: false }));
    });

    test('should differ when only the name differs', () => {
      const a = draw(tree(1, 30, 'owner/alpha')), b = draw(tree(1, 30, 'owner/bravo'));
      assert.notEqual(a, b);
    });

    test('should differ when the history differs', () => {
      assert.notEqual(draw(tree(1, 30, 'same/name')), draw(tree(2, 30, 'same/name')));
    });

    test('should be well-formed and free of NaN for many shapes of history', () => {
      for (const [seed, months] of [[1, 1], [2, 2], [3, 7], [4, 24], [5, 60], [6, 105], [7, 130]]) {
        assertWellFormed(draw(tree(seed, months)));
        assertWellFormed(draw(tree(seed, months), { animate: false }));
      }
    });

    test('should be well-formed for a tree with a fire in the first and last ring', () => {
      const t = tree(8, 20);
      Object.assign(t.rings[0], { kind: 'fire', severity: 0.7 });
      Object.assign(t.rings.at(-1), { kind: 'fire', severity: 0.4 });
      assertWellFormed(draw(t));
    });

    test('should be well-formed for a dead, cracked tree', () => {
      assertWellFormed(draw(tree(9, 30, undefined, { now: Date.UTC(2090, 0, 1) })));
    });

    test('should escape hostile names', () => {
      const name = `<script>"&'`;
      const svg = draw(tree(1, 12, name));
      assertWellFormed(svg);
      assert.doesNotMatch(svg, /<script/i);
      assert.ok(svg.includes('&#60;script&#62;&#34;&#38;&#39;'));
    });

    test('should survive hostile names that look like markup and paths', () => {
      for (const name of ['</title><svg onload=alert(1)>', 'a/b" onmouseover="x', '../..', '', 'x/' + 'y'.repeat(300), 'Ünïcödé/İşlem \u{1F333}']) {
        const svg = draw(tree(1, 6, name));
        assertWellFormed(svg);
        assert.equal(svg.match(/<svg/g).length, 1);
        assert.equal(svg.match(/<\/title>/g).length, 1);
        assert.doesNotMatch(svg, /<[^>]*onload=|<[^>]*onmouseover=/);
      }
    });

    test('should not use script, foreign objects or external references', () => {
      const svg = draw(tree(1, 30));
      assert.doesNotMatch(svg, /<script|<foreignObject|<image|href=|javascript:/i);
    });

    test('should animate only when asked and leave the rest identical in size class', () => {
      assert.match(draw(tree(1)), /class="g"/);
      assert.doesNotMatch(draw(tree(1), { animate: false }), /class="g"|<style>/);
    });

    test('should describe the tree for screen readers', () => {
      const svg = draw(tree(1, 12, 'owner/alpha'));
      assert.match(svg, /<title>The tree rings of owner\/alpha<\/title>/);
      assert.match(svg, /<desc>owner\/alpha is a Quaking Aspen/);
      assert.match(svg, /role="img"/);
    });
  });
}

describe('sign and slice sizes', () => {
  test('should draw the sign at 1200 by 630', () => {
    assert.match(sign(tree()), /viewBox="0 0 1200 630" width="1200" height="630"/);
  });
  test('should draw the slice at the requested size', () => {
    assert.match(slice(tree()), /viewBox="0 0 800 800"/);
    assert.match(slice(tree(), { size: 300 }), /viewBox="0 0 300 300" width="300" height="300"/);
  });
  test('should give the slice no background', () => {
    assert.doesNotMatch(slice(tree()), /<rect/);
    assert.match(sign(tree()), /<rect width="1200"/);
  });
  test('should keep the output a reasonable size for a README', () => {
    assert.ok(sign(tree(1, 130)).length < 400_000);
  });
});

describe('privacy', () => {
  test('should not leak anything but the repo name from the history', () => {
    const h = history(1, 12, 'owner/alpha', { authors: [{ commits: 5, name: 'Zelda Secretperson', email: 'zelda@secret.example' }] });
    const svg = sign(grow(h, { unit: 'month' }));
    assert.doesNotMatch(svg, /Zelda|Secretperson|secret\.example|SECRETPERSON/i);
  });
});
