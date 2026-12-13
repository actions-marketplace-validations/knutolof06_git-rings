import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { grow, worstDrought } from '../src/grow.js';
import { age, readings, summary } from '../src/report.js';

const DAY = 864e5;
const NOW = Date.UTC(2025, 0, 1);
const sample = (t, commits = 10, added = 0, deleted = 0) => ({ t, commits, added, deleted });
const month = (i) => Date.UTC(2020, i, 15);

function tree(extra = {}, samples = Array.from({ length: 10 }, (_, i) => sample(month(i), 100))) {
  return grow({ name: 'acme/widget', language: 'Go', now: month(9) + 10 * DAY, samples, authors: [{ commits: 30 }, { commits: 30 }, { commits: 40 }], ...extra }, { unit: 'month' });
}
const texts = (t) => readings(t).map((r) => r.text);

describe('age', () => {
  test('should count whole years from two years up', () => {
    assert.equal(age({ years: 2 }), '2 years');
    assert.equal(age({ years: 12.9 }), '12 years');
  });
  test('should count months below two years, singular for one', () => {
    assert.equal(age({ years: 1.99 }), '23 months');
    assert.equal(age({ years: 0.1 }), '1 month');
    assert.equal(age({ years: 0.2 }), '2 months');
  });
  test('should count days below a month, never fewer than one', () => {
    assert.equal(age({ years: 0.01 }), '4 days');
    assert.equal(age({ years: 0 }), '1 day');
  });
  test('should group thousands', () => {
    assert.equal(age({ years: 1234 }), '1,234 years');
  });
});

describe('readings', () => {
  test('should start with age and ring count', () => {
    const [first] = readings(tree());
    assert.equal(first.kind, 'age');
    assert.match(first.text, /old, 10 rings, one per month$/);
  });
  test('should name the best period', () => {
    const samples = Array.from({ length: 6 }, (_, i) => sample(month(i), 10));
    samples[2] = sample(month(2), 77);
    assert.ok(texts(tree({}, samples)).includes('Best month: Mar 2020, 77 commits'));
  });
  test('should say a single commit in the singular', () => {
    const t = tree({ authors: [{ commits: 1 }] }, [sample(month(0), 1)]);
    assert.ok(texts(t).includes('Best month: Jan 2020, 1 commit'));
    assert.match(texts(t)[0], /1 ring,/);
  });
  test('should mention a drought only when it lasts at least two rings', () => {
    const base = Array.from({ length: 10 }, (_, i) => sample(month(i), 100));
    const one = base.map((s, i) => (i === 4 ? sample(s.t, 0, 1, 0) : s));
    assert.ok(!texts(tree({}, one)).some((x) => x.startsWith('Drought')));
    const two = base.map((s, i) => (i === 4 || i === 5 ? sample(s.t, 0, 1, 0) : s));
    assert.ok(texts(tree({}, two)).includes('Drought: May 2020 to Jun 2020'));
    assert.deepEqual(worstDrought(tree({}, two)), { from: 4, to: 5 });
  });
  test('should mention the worst fire with a rounded percentage', () => {
    const samples = Array.from({ length: 8 }, (_, i) => sample(month(i), 5));
    samples[0] = sample(month(0), 5, 10000, 0);
    samples[3] = sample(month(3), 5, 0, 2500);
    assert.ok(texts(tree({}, samples)).includes('Fire: Apr 2020, 25% of the code gone'));
  });
  test('should say grew alone for one contributor', () => {
    assert.ok(texts(tree({ authors: [{ commits: 9 }] })).includes('Grew alone: one contributor'));
  });
  test('should say leans when one person made at least 35% of commits', () => {
    const t = tree({ authors: [{ commits: 40 }, { commits: 30 }, { commits: 30 }] });
    assert.ok(texts(t).includes('Leans: one person made 40% of commits'));
  });
  test('should say grew straight with a plus sign when the count is a minimum', () => {
    const authors = Array.from({ length: 10 }, () => ({ commits: 10 }));
    assert.ok(texts(tree({ authors })).includes('Grew straight: 10 contributors'));
    assert.ok(texts(tree({ authors, contributors: 1500, more: true })).includes('Grew straight: 1,500+ contributors'));
  });
  test('should say nothing about status for a living tree', () => {
    assert.ok(!readings(tree()).some((r) => r.kind === 'status'));
  });
  test('should report dormant and deadwood trees', () => {
    const dormant = tree({ now: month(9) + 400 * DAY });
    assert.ok(texts(dormant).includes('Dormant: drying, starting to crack'));
    const dead = tree({ now: month(9) + 1500 * DAY });
    assert.ok(texts(dead).includes('Deadwood since 2020'));
  });
});

describe('summary', () => {
  test('should use an before a vowel and a before a consonant', () => {
    assert.match(summary(tree({ language: 'Elixir' })), /is a Purpleheart/);
    assert.match(summary(tree({ language: 'Ruby' })), /is a Bloodwood/);
    assert.match(summary(tree({ language: 'Perl' })), /is a Bristlecone/);
    assert.match(summary(tree({ language: 'Dart' })), /is a Port Orford/);
    assert.match(summary(tree({ language: 'Swift' })), /is an Apple/);
  });
  test('should contain every reading and the latin name', () => {
    const t = tree();
    const s = summary(t);
    assert.ok(s.startsWith('acme/widget is a'));
    assert.ok(s.includes(t.species.latin));
    for (const text of texts(t)) assert.ok(s.includes(text));
  });
});
