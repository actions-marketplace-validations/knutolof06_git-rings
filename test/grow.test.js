import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { grow, pickUnit, label, worstDrought, bestRing, fires, UNITS } from '../src/grow.js';

const DAY = 864e5;
const NOW = Date.UTC(2025, 0, 1);
const month = (i, day = 15, base = 2020) => Date.UTC(base, i, day);

function history(samples, extra = {}) {
  return { name: 'acme/widget', language: 'JavaScript', now: NOW, samples, authors: [{ commits: 10 }, { commits: 10 }], ...extra };
}
const sample = (t, commits = 10, added = 0, deleted = 0) => ({ t, commits, added, deleted });
const monthly = (n, commits = 100) => Array.from({ length: n }, (_, i) => sample(month(i), commits));

describe('pickUnit', () => {
  test('should pick week when the span is 150 days or less', () => {
    assert.equal(pickUnit(0), 'week');
    assert.equal(pickUnit(150), 'week');
  });
  test('should pick month between 151 days and 3.5 years', () => {
    assert.equal(pickUnit(151), 'month');
    assert.equal(pickUnit(365 * 3.5), 'month');
  });
  test('should pick quarter between 3.5 and 30 years', () => {
    assert.equal(pickUnit(365 * 3.5 + 1), 'quarter');
    assert.equal(pickUnit(365 * 30), 'quarter');
  });
  test('should pick year beyond 30 years', () => {
    assert.equal(pickUnit(365 * 30 + 1), 'year');
  });
});

describe('label', () => {
  test('should label every unit', () => {
    const t = Date.UTC(2021, 4, 9);
    assert.equal(label('year', t), '2021');
    assert.equal(label('quarter', Date.UTC(2021, 3, 1)), 'Q2 2021');
    assert.equal(label('month', t), 'May 2021');
    assert.equal(label('week', t), 'May 9, 2021');
  });
});

describe('grow: rings', () => {
  test('should choose the unit from the age of the repo when none is requested', () => {
    const week = grow(history([sample(month(0)), sample(month(0) + 40 * DAY)]));
    assert.equal(week.unit, 'week');
    const mon = grow(history([sample(month(0)), sample(month(0) + 400 * DAY)]));
    assert.equal(mon.unit, 'month');
    const quarter = grow(history([sample(month(0)), sample(month(0) + 365 * 6 * DAY)], { now: Date.UTC(2030, 0, 1) }));
    assert.equal(quarter.unit, 'quarter');
    const year = grow(history([sample(Date.UTC(1992, 0, 5)), sample(Date.UTC(2024, 0, 5))]));
    assert.equal(year.unit, 'year');
  });

  test('should honour an explicit unit', () => {
    for (const unit of UNITS) assert.equal(grow(history(monthly(6)), { unit }).unit, unit);
  });

  test('should reject an unknown unit', () => {
    assert.throws(() => grow(history(monthly(3)), { unit: 'decade' }), /Unknown unit "decade"/);
  });

  test('should make one ring per period including quiet ones', () => {
    const samples = monthly(12).filter((_, i) => i !== 3 && i !== 4 && i !== 8);
    const tree = grow(history(samples), { unit: 'month' });
    assert.equal(tree.rings.length, 12);
    assert.deepEqual(tree.rings.filter((r) => r.commits === 0).length, 3);
    assert.ok(tree.rings.every((r) => r.width >= 0.07));
  });

  test('should make a single ring for a single commit', () => {
    const tree = grow(history([sample(month(2), 1)]), { unit: 'month' });
    assert.equal(tree.rings.length, 1);
    assert.equal(tree.rings[0].commits, 1);
  });

  test('should make no rings after the last commit', () => {
    const tree = grow(history(monthly(6), { now: Date.UTC(2030, 0, 1) }), { unit: 'month' });
    const last = tree.rings.at(-1);
    assert.equal(tree.rings.length, 6);
    assert.ok(tree.lastActive >= last.start && tree.lastActive < last.end);
    assert.equal(last.label, 'Jun 2020');
  });

  test('should make rings contiguous and ordered', () => {
    const tree = grow(history(monthly(30)), { unit: 'month' });
    tree.rings.forEach((r, i) => {
      assert.ok(r.end > r.start);
      if (i) assert.equal(r.start, tree.rings[i - 1].end);
    });
  });

  test('should start weekly rings on a Sunday and span seven days', () => {
    const wed = Date.UTC(2024, 2, 13);
    const tree = grow(history([sample(wed), sample(wed + 20 * DAY)]), { unit: 'week' });
    for (const r of tree.rings) {
      assert.equal(new Date(r.start).getUTCDay(), 0);
      assert.equal(r.end - r.start, 7 * DAY);
    }
    assert.equal(tree.rings[0].start, Date.UTC(2024, 2, 10));
  });

  test('should start quarterly and yearly rings on calendar boundaries', () => {
    const t = Date.UTC(2021, 4, 20);
    const q = grow(history([sample(t), sample(t + 200 * DAY)]), { unit: 'quarter' });
    assert.equal(q.rings[0].start, Date.UTC(2021, 3, 1));
    assert.equal(q.rings[0].label, 'Q2 2021');
    const y = grow(history([sample(t), sample(t + 800 * DAY)]), { unit: 'year' });
    assert.equal(y.rings[0].start, Date.UTC(2021, 0, 1));
    assert.equal(y.rings.length, 3);
  });

  test('should account for every commit and line exactly once', () => {
    const samples = [sample(month(0), 4, 100, 10), sample(month(0, 20), 6, 50, 5), sample(month(5), 7, 20, 20)];
    const tree = grow(history(samples), { unit: 'month' });
    assert.equal(tree.commits, 17);
    assert.equal(tree.rings.reduce((n, r) => n + r.added, 0), 170);
    assert.equal(tree.rings.reduce((n, r) => n + r.deleted, 0), 35);
    assert.equal(tree.rings[0].commits, 10);
  });

  test('should ignore unsorted input order', () => {
    const a = grow(history(monthly(8)), { unit: 'month' });
    const b = grow(history(monthly(8).reverse()), { unit: 'month' });
    assert.deepEqual(a.rings, b.rings);
  });

  test('should make busier rings wider and never thinner than the minimum', () => {
    const samples = monthly(6, 10);
    samples[3] = sample(month(3), 200);
    const tree = grow(history(samples), { unit: 'month' });
    assert.ok(tree.rings[3].width > tree.rings[1].width);
    assert.ok(tree.rings.every((r) => r.width >= 0.07 && r.width <= 1.45));
  });

  test('should ignore samples older than 1990 and samples from the future', () => {
    const samples = [sample(Date.UTC(1970, 0, 1), 50), ...monthly(4), sample(NOW + 30 * DAY, 50)];
    const tree = grow(history(samples), { unit: 'month' });
    assert.equal(tree.born, month(0));
    assert.equal(tree.commits, 400);
  });

  test('should refuse a repo without commits by humans', () => {
    assert.throws(() => grow(history([])), /still a seed/);
    assert.throws(() => grow(history([sample(month(0), 0, 100, 0)])), /still a seed/);
  });
});

describe('grow: stray ancient commits', () => {
  const body = () => [sample(Date.UTC(2020, 0, 10), 5000), sample(Date.UTC(2020, 6, 10), 5000)];

  test('should drop a handful of commits dated more than a year before all others', () => {
    const tree = grow(history([sample(Date.UTC(1995, 5, 1), 1), ...body()]), { unit: 'year' });
    assert.equal(tree.born, Date.UTC(2020, 0, 10));
    assert.equal(tree.rings.length, 1);
    assert.equal(tree.commits, 10000);
  });

  test('should keep early commits when they are less than a year before the rest', () => {
    const tree = grow(history([sample(Date.UTC(2019, 6, 1), 1), ...body()]), { unit: 'month' });
    assert.equal(tree.born, Date.UTC(2019, 6, 1));
  });

  test('should keep early commits when there are too many of them to be strays', () => {
    const tree = grow(history([sample(Date.UTC(1995, 5, 1), 6), ...body()]), { unit: 'year' });
    assert.equal(tree.born, Date.UTC(1995, 5, 1));
    assert.equal(tree.rings.length, 26);
  });

  test('should keep a lone early commit in a tiny repo', () => {
    const tree = grow(history([sample(Date.UTC(2010, 0, 1), 1), sample(Date.UTC(2020, 0, 1), 1)]), { unit: 'year' });
    assert.equal(tree.born, Date.UTC(2010, 0, 1));
  });
});

describe('grow: drought', () => {
  const droughtAt = (commits, others = 100) => {
    const samples = monthly(10, others);
    samples[5] = sample(month(5), commits);
    return grow(history(samples), { unit: 'month' }).rings[5].kind;
  };

  test('should call a ring a drought at 12% of the typical ring', () => {
    assert.equal(droughtAt(12), 'drought');
    assert.equal(droughtAt(0), 'drought');
  });
  test('should not call a ring a drought above 12% of the typical ring', () => {
    assert.equal(droughtAt(13), 'growth');
    assert.equal(droughtAt(50), 'growth');
  });
  test('should not judge repos whose typical ring has fewer than 4 commits', () => {
    const samples = monthly(10, 3);
    samples.splice(5, 1);
    assert.ok(grow(history(samples), { unit: 'month' }).rings.every((r) => r.kind === 'growth'));
  });
  test('should judge repos whose typical ring has exactly 4 commits', () => {
    const samples = monthly(10, 4);
    samples.splice(5, 1);
    assert.equal(grow(history(samples), { unit: 'month' }).rings[5].kind, 'drought');
  });
  test('should not judge the first and the last ring', () => {
    const samples = monthly(10, 100);
    samples[0] = sample(month(0), 1);
    samples[9] = sample(month(9), 1);
    const tree = grow(history(samples), { unit: 'month' });
    assert.equal(tree.rings[0].kind, 'growth');
    assert.equal(tree.rings[9].kind, 'growth');
  });
  test('should find the longest run of drought rings', () => {
    const samples = monthly(14, 100);
    for (const i of [2, 6, 7, 8, 11]) samples[i] = sample(month(i), 0, 1, 0);
    const tree = grow(history(samples), { unit: 'month' });
    assert.deepEqual(worstDrought(tree), { from: 6, to: 8 });
  });
  test('should report no drought when there is none', () => {
    assert.equal(worstDrought(grow(history(monthly(8)), { unit: 'month' })), null);
  });
});

describe('grow: fire', () => {
  const burn = (deleted, standing = 2000) => {
    const samples = monthly(6, 5);
    samples[0] = sample(month(0), 5, standing, 0);
    samples[3] = sample(month(3), 5, 0, deleted);
    return grow(history(samples), { unit: 'month' });
  };

  test('should call a ring a fire when it lost 12% of the standing code', () => {
    const tree = burn(240);
    assert.equal(tree.rings[3].kind, 'fire');
    assert.ok(Math.abs(tree.rings[3].severity - 0.12) < 1e-9);
  });
  test('should not call a ring a fire below 12%', () => {
    assert.equal(burn(239).rings[3].kind, 'growth');
  });
  test('should cap severity at 1', () => {
    assert.equal(burn(5000).rings[3].severity, 1);
  });
  test('should not judge fires while less than 1000 lines are standing', () => {
    assert.equal(burn(999, 999).rings[3].kind, 'growth');
    assert.equal(burn(1000, 1000).rings[3].kind, 'fire');
  });
  test('should never burn the first ring', () => {
    const samples = monthly(4, 5);
    samples[0] = sample(month(0), 5, 0, 5000);
    assert.ok(grow(history(samples), { unit: 'month' }).rings.every((r) => r.kind !== 'fire'));
  });
  test('should burn the last ring', () => {
    const samples = monthly(6, 5);
    samples[0] = sample(month(0), 5, 5000, 0);
    samples[5] = sample(month(5), 5, 0, 2500);
    assert.equal(grow(history(samples), { unit: 'month' }).rings[5].kind, 'fire');
  });
  test('should measure later fires against what is left after earlier ones', () => {
    const samples = monthly(6, 5);
    samples[0] = sample(month(0), 5, 2000, 0);
    samples[2] = sample(month(2), 5, 0, 1000);
    samples[4] = sample(month(4), 5, 0, 130);
    const tree = grow(history(samples), { unit: 'month' });
    assert.equal(tree.rings[2].kind, 'fire');
    assert.equal(tree.rings[4].kind, 'fire');
  });
  test('should list fires with the worst first', () => {
    const samples = monthly(8, 5);
    samples[0] = sample(month(0), 5, 10000, 0);
    samples[2] = sample(month(2), 5, 0, 1300);
    samples[5] = sample(month(5), 5, 0, 4000);
    const list = fires(grow(history(samples), { unit: 'month' }));
    assert.equal(list.length, 2);
    assert.ok(list[0].severity > list[1].severity);
  });
});

describe('grow: tree traits', () => {
  const traits = (extra, samples = monthly(6)) => grow(history(samples, extra), { unit: 'month' });

  test('should lean fully for a lone author and not at all for an even crowd', () => {
    assert.equal(traits({ authors: [{ commits: 50 }] }).lean, 1);
    assert.equal(traits({ authors: Array.from({ length: 10 }, () => ({ commits: 5 })) }).lean, 0);
  });
  test('should lean proportionally in between', () => {
    const tree = traits({ authors: [{ commits: 46 }, { commits: 27 }, { commits: 27 }] });
    assert.ok(Math.abs(tree.lean - 0.5) < 1e-9);
    assert.ok(Math.abs(tree.share - 0.46) < 1e-9);
  });
  test('should treat a history without authors as one person', () => {
    const tree = traits({ authors: [] });
    assert.equal(tree.share, 1);
    assert.equal(tree.contributors, 1);
  });
  test('should grow thicker bark with more contributors', () => {
    const bark = (n) => traits({ authors: Array.from({ length: n }, () => ({ commits: 1 })) }).bark;
    assert.ok(Math.abs(bark(1) - 0.06) < 1e-9);
    assert.ok(bark(10) > bark(1));
    assert.ok(bark(100) > bark(10));
    assert.equal(bark(5000), 1);
  });
  test('should prefer the real contributor count when authors are capped', () => {
    const tree = traits({ authors: [{ commits: 5 }], contributors: 100, more: true });
    assert.equal(tree.contributors, 100);
    assert.equal(tree.more, true);
    assert.ok(Math.abs(tree.bark - (0.06 + 2 / 3)) < 1e-9);
  });

  const idle = (days) => grow(history(monthly(3), { now: month(2) + days * DAY }), { unit: 'month' });
  test('should call a repo living until 180 idle days, then dormant, then deadwood at 730', () => {
    assert.equal(idle(0).status, 'living');
    assert.equal(idle(179).status, 'living');
    assert.equal(idle(180).status, 'dormant');
    assert.equal(idle(729).status, 'dormant');
    assert.equal(idle(730).status, 'deadwood');
  });
  test('should not dry a tree until half a year has passed', () => {
    assert.equal(idle(0).dryness, 0);
    assert.equal(idle(179).dryness, 0);
    assert.ok(idle(180).dryness > 0);
  });
  test('should dry in whole months and top out at 1', () => {
    assert.ok(Math.abs(idle(540).dryness - 13 / 43) < 1e-9);
    assert.equal(idle(540).dryness, idle(569).dryness);
    assert.equal(idle(20000).dryness, 1);
  });
  test('should measure the biggest contributor against the real total when the list is capped', () => {
    const authors = [{ commits: 60 }, { commits: 40 }];
    assert.equal(traits({ authors }).share, 0.6);
    assert.equal(traits({ authors, commits: 200 }).share, 0.3);
    assert.equal(traits({ authors, commits: 10 }).share, 0.6);
  });
  test('should strip control characters from the name', () => {
    assert.equal(traits({ name: '\x1b]0;hi\x07repo\n' }).name, ']0;hirepo');
  });
  test('should choose the species from the language', () => {
    assert.equal(traits({ language: 'Rust' }).species.name, 'Coast Redwood');
    assert.equal(traits({ language: null }).language, null);
  });
  test('should report the age in years', () => {
    const tree = grow(history([sample(Date.UTC(2020, 0, 1)), sample(Date.UTC(2023, 0, 1))]));
    assert.ok(Math.abs(tree.years - 3) < 0.01);
  });
});

describe('bestRing', () => {
  test('should return the ring with the most commits, the first on a tie', () => {
    const samples = monthly(5, 10);
    samples[1] = sample(month(1), 90);
    samples[3] = sample(month(3), 90);
    const tree = grow(history(samples), { unit: 'month' });
    assert.equal(bestRing(tree), tree.rings[1]);
  });
});
