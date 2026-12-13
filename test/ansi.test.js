import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { grow } from '../src/grow.js';
import { print } from '../src/ansi.js';

const NOW = Date.UTC(2040, 0, 1);
const strip = (s) => s.replace(/\x1b\[[\d;]*m/g, '');

function tree(months = 24, extra = {}) {
  const samples = Array.from({ length: months }, (_, i) => ({
    t: Date.UTC(2010, i, 15), commits: 5 + ((i * 7) % 40), added: 3000, deleted: i === 12 ? 20000 : 100,
  }));
  return grow({ name: 'owner/ansi', language: 'Rust', now: NOW, samples, authors: [{ commits: 20 }, { commits: 20 }], ...extra }, { unit: 'month' });
}

describe('print', () => {
  for (const width of [20, 40, 56]) {
    test(`should be at most ${width} columns wide and ${width / 2} rows tall at every colour depth`, () => {
      for (const depth of [24, 8, 4, 1]) {
        const lines = print(tree(), { width, depth }).split('\n');
        assert.equal(lines.length, width / 2, `depth ${depth}`);
        const widest = Math.max(...lines.map((l) => [...strip(l)].length));
        assert.ok(widest <= width, `depth ${depth}: ${widest} > ${width}`);
        assert.ok(widest >= width * 0.5, `depth ${depth}: picture too small (${widest})`);
      }
    });
  }

  test('should print no escape codes when depth is 1', () => {
    const out = print(tree(), { width: 40, depth: 1 });
    assert.doesNotMatch(out, /\x1b/);
    assert.ok(/\S/.test(out));
  });

  test('should print no escape codes when the depth is only 4 colours', () => {
    assert.doesNotMatch(print(tree(), { width: 40, depth: 4 }), /\x1b/);
  });

  test('should use truecolor at depth 24 and the 256 palette at depth 8', () => {
    assert.match(print(tree(), { width: 40, depth: 24 }), /\x1b\[0;38;2;\d+;\d+;\d+/);
    const eight = print(tree(), { width: 40, depth: 8 });
    assert.match(eight, /38;5;\d+/);
    assert.doesNotMatch(eight, /38;2;/);
  });

  test('should only emit well-formed escape sequences and reset at the end of lines', () => {
    for (const line of print(tree(), { width: 40, depth: 24 }).split('\n')) {
      assert.doesNotMatch(strip(line), /\x1b|\[\d/);
      if (/\x1b/.test(line)) assert.ok(line.endsWith('\x1b[0m'), 'line leaves colour open');
    }
  });

  test('should use default arguments', () => {
    const lines = print(tree()).split('\n');
    assert.equal(lines.length, 28);
  });

  test('should be deterministic', () => {
    assert.equal(print(tree(), { width: 30, depth: 24 }), print(tree(), { width: 30, depth: 24 }));
  });

  test('should print a one-ring tree and a dead cracked tree without failing', () => {
    assert.ok(/\S/.test(strip(print(tree(1), { width: 30, depth: 1 }))));
    const dead = tree(24, { now: Date.UTC(2090, 0, 1) });
    assert.ok(/\S/.test(strip(print(dead, { width: 30, depth: 1 }))));
  });
});
