import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES, UNKNOWN, EXTENSIONS, speciesFor } from '../src/species.js';
import { lettering, measure } from '../src/lettering.js';

const HEX = /^#[0-9a-f]{6}$/i;
const everything = [...Object.entries(SPECIES), ['(unknown)', UNKNOWN]];
const normalise = (text) => text.replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
const drawn = (text) => (lettering(text, { x: 0, y: 10, size: 10, color: '#000' }).match(/<path/g) ?? []).length;

describe('species data', () => {
  for (const [key, species] of everything) {
    test(`should have four valid hex colours for ${key}`, () => {
      assert.equal(species.colors.length, 4);
      for (const color of species.colors) assert.match(color, HEX);
    });

    test(`should be fully drawable by the lettering for ${key}`, () => {
      for (const field of ['name', 'latin', 'why']) {
        const text = species[field];
        assert.equal(typeof text, 'string');
        assert.ok(text.length > 0);
        const wanted = [...normalise(text)].filter((ch) => ch !== ' ');
        assert.equal(drawn(text), wanted.length, `${key}.${field} loses characters: ${text}`);
      }
    });
  }

  test('should give every species a different name', () => {
    const names = everything.map(([, s]) => s.name);
    assert.equal(new Set(names).size, names.length);
  });
});

describe('speciesFor', () => {
  test('should return the species for a known language', () => {
    assert.equal(speciesFor('Rust'), SPECIES.Rust);
    assert.equal(speciesFor('C++'), SPECIES['C++']);
  });
  test('should graft related languages onto their tree', () => {
    assert.equal(speciesFor('SCSS'), SPECIES.CSS);
    assert.equal(speciesFor('Vue'), SPECIES.JavaScript);
    assert.equal(speciesFor('Jupyter Notebook'), SPECIES.Python);
  });
  test('should fall back to the unknown species for unlisted or missing languages', () => {
    for (const language of ['Brainfuck', '', null, undefined, 'rust']) assert.equal(speciesFor(language), UNKNOWN);
  });
  test('should not be fooled by names from the object prototype', () => {
    for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf', 'prototype']) {
      assert.equal(speciesFor(name), UNKNOWN, name);
    }
  });
  test('should map every language detected from a file extension to a real species', () => {
    for (const [extension, language] of Object.entries(EXTENSIONS)) {
      assert.notEqual(speciesFor(language), UNKNOWN, `${extension} -> ${language}`);
    }
  });
});

describe('lettering', () => {
  const opts = { x: 0, y: 10, size: 10, color: '#123456' };

  test('should draw nothing for empty text', () => {
    assert.equal(measure('', 10), 0);
    assert.equal(drawn(''), 0);
  });
  test('should be case insensitive', () => {
    assert.equal(lettering('Rings', opts), lettering('RINGS', opts));
  });
  test('should fold accents and the dotless i into plain letters', () => {
    assert.equal(lettering('ÇIŞIKLI İğne', opts), lettering('CISIKLI Igne', opts));
  });
  test('should not draw characters it has no glyph for', () => {
    assert.equal(drawn('A\u{1F600}B'), 2);
    assert.equal(drawn('A\u0000B'), 2);
  });
  test('should measure wider for longer text and scale with size', () => {
    assert.ok(measure('ABC', 10) > measure('AB', 10));
    assert.ok(Math.abs(measure('ABC', 20) - 2 * measure('ABC', 10)) < 1e-9);
    assert.ok(measure('A A', 10) > measure('AA', 10));
  });
  test('should centre and right-align by shifting the origin', () => {
    const width = measure('HELLO', 10);
    const start = (anchor) => Number(/translate\((-?[\d.]+)/.exec(lettering('HELLO', { ...opts, anchor }))[1]);
    assert.equal(start('start'), 0);
    assert.ok(Math.abs(start('middle') + width / 2) < 0.1);
    assert.ok(Math.abs(start('end') + width) < 0.1);
  });
  test('should emit only finite numbers', () => {
    const out = lettering('The quick brown fox, 0123456789 %/#?!', opts);
    assert.doesNotMatch(out, /NaN|undefined|Infinity/);
  });
});
