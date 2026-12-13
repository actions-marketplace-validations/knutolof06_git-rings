import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { fromGitHub, parseSlug } from '../src/sources/github.js';
import { grow } from '../src/grow.js';

const WEEK = 7 * 864e5;
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const week = (y, m, d) => Math.floor(Date.UTC(y, m, d) / 1000);

// routes: { '/stats/contributors': [response, ...] }; the last response repeats.
function fakeFetch(routes) {
  const calls = [];
  const fn = async (url, init = {}) => {
    const path = url.replace('https://api.github.com/repos/acme/widget', '');
    calls.push({ url, path, headers: init.headers });
    const queue = routes[path];
    if (!queue) throw new Error(`unexpected request ${url}`);
    const next = queue.length > 1 ? queue.shift() : queue[0];
    return typeof next === 'function' ? next() : next.clone();
  };
  fn.calls = calls;
  return fn;
}

const person = (login, total, weeks, type = 'User') => ({ author: login === null ? null : { login, type }, total, weeks: weeks.map(([w, c]) => ({ w, c })) });
const W1 = week(2022, 0, 2), W2 = week(2022, 0, 9), W3 = week(2022, 0, 16);

function routes(extra = {}) {
  return {
    '': [json({ full_name: 'acme/widget', language: 'Go' })],
    '/stats/contributors': [json([person('ann', 5, [[W1, 3], [W2, 2]]), person('bob', 4, [[W2, 4], [W3, 0]])])],
    '/stats/code_frequency': [json([[W1, 100, -20], [W2, 50, -5]])],
    ...extra,
  };
}
const run = (r, options = {}) => fromGitHub('acme/widget', { pause: 0, ...options, fetch: fakeFetch(r) });

describe('parseSlug', () => {
  test('should accept owner/name', () => {
    assert.equal(parseSlug('acme/widget'), 'acme/widget');
    assert.equal(parseSlug('  acme/widget\n'), 'acme/widget');
    assert.equal(parseSlug('rust-lang/rust'), 'rust-lang/rust');
    assert.equal(parseSlug('a/b.c-d_e'), 'a/b.c-d_e');
  });
  test('should accept GitHub URLs in their usual forms', () => {
    for (const url of [
      'https://github.com/acme/widget', 'http://github.com/acme/widget', 'https://www.github.com/acme/widget',
      'github.com/acme/widget', 'https://github.com/acme/widget/', 'https://github.com/acme/widget/tree/main/src',
      'https://github.com/acme/widget?tab=readme', 'https://github.com/acme/widget#readme',
    ]) assert.equal(parseSlug(url), 'acme/widget', url);
  });
  test('should accept git@ and .git forms', () => {
    assert.equal(parseSlug('git@github.com:acme/widget.git'), 'acme/widget');
    assert.equal(parseSlug('git@github.com:acme/widget'), 'acme/widget');
    assert.equal(parseSlug('https://github.com/acme/widget.git'), 'acme/widget');
    assert.equal(parseSlug('acme/widget.git'), 'acme/widget');
  });
  test('should keep dots that are part of the name', () => {
    assert.equal(parseSlug('acme/widget.js'), 'acme/widget.js');
    assert.equal(parseSlug('acme/.github'), 'acme/.github');
  });
  test('should reject junk', () => {
    const junk = [
      '../..', '..', '.', './', 'a/..', 'a/.', '../a', './a', '', '   ', 'widget', 'acme/', '/widget', '-a/b', 'a b/c', 'a/b c',
      'a/b;rm -rf /', 'a/$(whoami)', 'https://gitlab.com/acme/widget', 'ftp://github.com/acme/widget', 'git@gitlab.com:acme/widget.git',
      'C:\\repos\\widget', 'a'.repeat(40) + '/b', 'a/' + 'b'.repeat(101), '@acme/widget', 'acme//widget', null, undefined,
    ];
    for (const input of junk) assert.equal(parseSlug(input), null, JSON.stringify(input));
  });
});

describe('fromGitHub', () => {
  test('should refuse something that is not a repo without calling the network', async () => {
    const fetch = fakeFetch({});
    await assert.rejects(fromGitHub('../..', { fetch, pause: 0 }), /"..\/.." is not a repo/);
    assert.equal(fetch.calls.length, 0);
  });

  test('should build a history from the statistics', async () => {
    const h = await run(routes());
    assert.equal(h.name, 'acme/widget');
    assert.equal(h.language, 'Go');
    assert.deepEqual(h.authors, [{ commits: 5 }, { commits: 4 }]);
    assert.equal(h.contributors, 2);
    assert.equal(h.more, false);
    const byWeek = new Map(h.samples.map((s) => [s.t, s]));
    assert.equal(byWeek.get(W1 * 1000 + WEEK / 2).commits, 3);
    assert.equal(byWeek.get(W2 * 1000 + WEEK / 2).commits, 6);
    assert.deepEqual([byWeek.get(W1 * 1000 + WEEK / 2).added, byWeek.get(W1 * 1000 + WEEK / 2).deleted], [100, 20]);
    assert.equal(byWeek.get(W3 * 1000 + WEEK / 2), undefined);
  });

  test('should produce a history that grows into a tree', async () => {
    const tree = grow(await run(routes()), { unit: 'week' });
    assert.equal(tree.commits, 9);
    assert.equal(tree.rings.length, 2);
  });

  test('should never put a week in the future', async () => {
    const future = Math.floor(Date.now() / 1000) + 86400 * 3;
    const h = await run(routes({ '/stats/contributors': [json([person('ann', 1, [[future, 1]])])] }));
    assert.ok(h.samples.every((s) => s.t <= Date.now()));
  });

  test('should fall back to Markdown when the repo has no language', async () => {
    const h = await run(routes({ '': [json({ full_name: 'acme/widget', language: null })] }));
    assert.equal(h.language, 'Markdown');
  });

  test('should use the canonical name GitHub reports', async () => {
    const h = await run(routes({ '': [json({ full_name: 'Acme/Widget', language: 'Go' })] }));
    assert.equal(h.name, 'Acme/Widget');
  });

  test('should skip bots by type and by login', async () => {
    const h = await run(routes({
      '/stats/contributors': [json([
        person('ann', 5, [[W1, 5]]),
        person('dependabot[bot]', 50, [[W1, 50]], 'Bot'),
        person('some-app[bot]', 20, [[W1, 20]], 'User'),
        person('a-bot', 2, [[W1, 2]], 'Bot'),
      ])],
    }));
    assert.deepEqual(h.authors, [{ commits: 5 }]);
    assert.equal(h.samples.reduce((n, s) => n + s.commits, 0), 5);
    assert.equal(h.contributors, 1);
  });

  test('should keep people whose account was deleted', async () => {
    const h = await run(routes({ '/stats/contributors': [json([person(null, 7, [[W1, 7]]), person('ann', 1, [[W1, 1]])])] }));
    assert.deepEqual(h.authors, [{ commits: 7 }, { commits: 1 }]);
  });

  test('should keep a human whose name merely contains bot', async () => {
    const h = await run(routes({ '/stats/contributors': [json([person('abbot', 3, [[W1, 3]]), person('robotics-lab', 2, [[W1, 2]])])] }));
    assert.equal(h.authors.length, 2);
  });

  test('should not expose logins in the history', async () => {
    const h = await run(routes({ '/stats/contributors': [json([person('verysecretlogin', 3, [[W1, 3]])])] }));
    assert.doesNotMatch(JSON.stringify(h), /verysecretlogin/);
  });

  test('should wait through 202 answers and then succeed', async () => {
    const waits = [];
    const f = routes({ '/stats/contributors': [json({}, 202), json({}, 202), json([person('ann', 3, [[W1, 3]])])] });
    const fetch = fakeFetch(f);
    const h = await fromGitHub('acme/widget', { fetch, pause: 0, onWait: (n) => waits.push(n) });
    assert.deepEqual(waits, [0, 1]);
    assert.equal(h.authors[0].commits, 3);
    assert.equal(fetch.calls.filter((c) => c.path === '/stats/contributors').length, 3);
  });

  test('should give up with a friendly message when GitHub keeps answering 202', async () => {
    const fetch = fakeFetch(routes({ '/stats/contributors': [json({}, 202)] }));
    await assert.rejects(fromGitHub('acme/widget', { fetch, pause: 0 }), /still counting the commits of acme\/widget/);
    assert.equal(fetch.calls.filter((c) => c.path === '/stats/contributors').length, 12);
  });

  test('should say there is no public repo on 404', async () => {
    await assert.rejects(run(routes({ '': [json({ message: 'Not Found' }, 404)] })), /^Error: No public repo called acme\/widget\.$/);
  });

  test('should say there is no public repo on 404 from the statistics too', async () => {
    await assert.rejects(run(routes({ '/stats/contributors': [json({}, 404)] })), /No public repo called acme\/widget/);
  });

  test('should explain the rate limit and when it resets', async () => {
    const reset = Math.floor(Date.UTC(2030, 0, 1, 12, 0) / 1000);
    for (const status of [403, 429]) {
      const limited = json({ message: 'rate limit' }, status, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) });
      await assert.rejects(run(routes({ '': [limited] })), /60 anonymous requests an hour.*Try again after \d\d:\d\d\./);
    }
  });

  test('should not call a plain 403 a rate limit', async () => {
    const err = await run(routes({ '': [json({}, 403, { 'x-ratelimit-remaining': '12' })] })).catch((e) => e);
    assert.match(err.message, /GitHub answered 403 for acme\/widget/);
    assert.equal(err.status, 403);
    assert.doesNotMatch(err.message, /anonymous/);
  });

  test('should surface server errors with their status', async () => {
    const err = await run(routes({ '': [json({}, 500)] })).catch((e) => e);
    assert.equal(err.status, 500);
  });

  test('should tolerate missing code_frequency', async () => {
    for (const answer of [json({}, 500), json({}, 404), json({}, 202), json({}), json(null), new Response('not json', { status: 200 })]) {
      const h = await run(routes({ '/stats/code_frequency': [answer] }));
      assert.equal(h.samples.length, 2, 'commits still counted');
      assert.ok(h.samples.every((s) => s.added === 0 && s.deleted === 0));
    }
  });

  test('should tolerate a network failure of code_frequency', async () => {
    const boom = () => { throw new TypeError('fetch failed'); };
    const h = await run(routes({ '/stats/code_frequency': [boom] }));
    assert.equal(h.authors.length, 2);
  });

  test('should fail when there are no contributor statistics', async () => {
    await assert.rejects(run(routes({ '/stats/contributors': [json([])] })), /no statistics for acme\/widget/);
    await assert.rejects(run(routes({ '/stats/contributors': [json({ message: 'x' })] })), /no statistics/);
  });

  test('should send the token only when one is given', async () => {
    const anon = fakeFetch(routes());
    await fromGitHub('acme/widget', { fetch: anon, pause: 0 });
    assert.ok(anon.calls.every((c) => !('authorization' in c.headers)));
    const authed = fakeFetch(routes());
    await fromGitHub('acme/widget', { fetch: authed, pause: 0, token: 'tkn123' });
    assert.ok(authed.calls.every((c) => c.headers.authorization === 'Bearer tkn123'));
  });

  test('should accept URLs and ask for the normalised repo', async () => {
    const fetch = fakeFetch(routes());
    await fromGitHub('https://github.com/acme/widget.git', { fetch, pause: 0 });
    assert.equal(fetch.calls[0].url, 'https://api.github.com/repos/acme/widget');
  });

  test('should count contributors beyond the 100 listed from the link header', async () => {
    const many = Array.from({ length: 100 }, (_, i) => person(`user${i}`, 1, [[W1, 1]]));
    const link = '<https://api.github.com/repositories/1/contributors?per_page=1&anon=true&page=321>; rel="last"';
    const fetch = fakeFetch(routes({
      '/stats/contributors': [json(many)],
      '/contributors?per_page=1&anon=true': [json([{}], 200, { link })],
    }));
    const h = await fromGitHub('acme/widget', { fetch, pause: 0 });
    assert.equal(h.contributors, 321);
    assert.equal(h.more, false);
    assert.equal(h.authors.length, 100);
  });

  test('should flag a count of 500 as a minimum', async () => {
    const many = Array.from({ length: 100 }, (_, i) => person(`user${i}`, 1, [[W1, 1]]));
    const link = '<https://api.github.com/x?per_page=1&anon=true&page=500>; rel="last"';
    const h = await run(routes({ '/stats/contributors': [json(many)], '/contributors?per_page=1&anon=true': [json([{}], 200, { link })] }));
    assert.equal(h.contributors, 500);
    assert.equal(h.more, true);
  });

  test('should fall back to the listed count when the contributor count is unavailable', async () => {
    const many = Array.from({ length: 100 }, (_, i) => person(`user${i}`, 1, [[W1, 1]]));
    for (const answer of [json({}, 500), json([{}], 200)]) {
      const h = await run(routes({ '/stats/contributors': [json(many)], '/contributors?per_page=1&anon=true': [answer] }));
      assert.equal(h.contributors, 100);
    }
  });

  test('should not ask for the contributor count below 100 people', async () => {
    const fetch = fakeFetch(routes());
    await fromGitHub('acme/widget', { fetch, pause: 0 });
    assert.ok(fetch.calls.every((c) => !c.path.startsWith('/contributors')));
  });
});

describe('fromGitHub: limits and empty repos', () => {
  const crowd = () => json(Array.from({ length: 100 }, (_, i) => person(`p${i}`, 10, [[W1, 10]])));
  const last = (n) => json([{}], 200, { link: `<https://api.github.com/x?per_page=1&page=${n}>; rel="last"` });

  test('should say that an empty repo has no commits', async () => {
    await assert.rejects(run(routes({ '/stats/contributors': [new Response(null, { status: 204 })] })), /acme\/widget is still a seed/);
  });
  test('should read the real number of commits when the contributor list is full', async () => {
    const h = await run(routes({ '/stats/contributors': [crowd()], '/contributors?per_page=1&anon=true': [last(321)], '/commits?per_page=1': [last(4000)] }));
    assert.equal(h.commits, 4000);
    assert.equal(grow(h).share, 10 / 4000);
  });
  test('should not hide a rate limit hit halfway', async () => {
    const limited = json({}, 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1700000000' });
    await assert.rejects(run(routes({ '/stats/code_frequency': [limited] })), /60 anonymous requests/);
  });
  test('should explain a secondary rate limit', async () => {
    await assert.rejects(run(routes({ '': [json({}, 429)] })), /slow down/);
    await assert.rejects(run(routes({ '': [json({}, 403, { 'retry-after': '60' })] })), /slow down/);
  });
  test('should not mistake a deeper folder path for a repo', () => {
    for (const path of ['docs/images/logo', './docs/images', 'a/b/', 'C:/code/repo']) assert.equal(parseSlug(path), null, path);
  });
});
