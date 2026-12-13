import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fromGit } from '../src/sources/git.js';
import { grow } from '../src/grow.js';

const DAY = 864e5;
let sandbox;

before(() => { sandbox = mkdtempSync(join(tmpdir(), 'git rings tést ')); });
after(() => { rmSync(sandbox, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });

const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
let counter = 0;

function init(name = 'repö dir') {
  const dir = join(sandbox, String(++counter), name);
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q');
  git(dir, 'config', 'user.name', 'Local User');
  git(dir, 'config', 'user.email', 'local@example.com');
  git(dir, 'config', 'diff.renames', 'true');
  git(dir, 'config', 'core.autocrlf', 'false');
  return dir;
}

// ops: { write: { path: content }, move: [[from, to]], remove: [path] }
function commit(dir, { date, author = 'Ann Author', write = {}, move = [], remove = [], message = 'work' }) {
  for (const [file, content] of Object.entries(write)) {
    const full = join(dir, file);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
    git(dir, 'add', '--', file);
  }
  for (const [from, to] of move) { mkdirSync(dirname(join(dir, to)), { recursive: true }); git(dir, 'mv', from, to); }
  for (const file of remove) git(dir, 'rm', '-q', '--', file);
  const stamp = `${date}T12:00:00Z`;
  execFileSync('git', ['-C', dir, 'commit', '-q', '--allow-empty', '-m', message], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: author, GIT_AUTHOR_EMAIL: 'a@example.com', GIT_AUTHOR_DATE: stamp,
      GIT_COMMITTER_NAME: author, GIT_COMMITTER_EMAIL: 'a@example.com', GIT_COMMITTER_DATE: stamp,
    },
  });
}
const lines = (n, prefix = 'line') => Array.from({ length: n }, (_, i) => `${prefix} ${i}\n`).join('');
const day = (iso) => Date.parse(`${iso}T00:00:00Z`);
const byDay = (h) => new Map(h.samples.map((s) => [s.t, s]));
const total = (h, key) => h.samples.reduce((n, s) => n + s[key], 0);

describe('fromGit: basics', () => {
  test('should bucket commits per author day with their line counts', async () => {
    const dir = init();
    commit(dir, { date: '2021-03-10', write: { 'a.js': lines(10) } });
    commit(dir, { date: '2021-03-10', write: { 'a.js': lines(10) + lines(5, 'more') } });
    commit(dir, { date: '2021-04-02', author: 'Bea Builder', write: { 'b.js': lines(3) }, remove: ['a.js'] });
    const h = await fromGit(dir);
    const days = byDay(h);
    assert.equal(h.samples.length, 2);
    assert.deepEqual({ ...days.get(day('2021-03-10')) }, { t: day('2021-03-10'), commits: 2, added: 15, deleted: 0 });
    assert.deepEqual({ ...days.get(day('2021-04-02')) }, { t: day('2021-04-02'), commits: 1, added: 3, deleted: 15 });
    assert.ok(Math.abs(h.now - Date.now()) < 60_000);
  });

  test('should list one author entry per person with their commit counts', async () => {
    const dir = init();
    commit(dir, { date: '2021-01-01', author: 'Ann Author', write: { 'a.js': 'x\n' } });
    commit(dir, { date: '2021-01-02', author: 'Ann Author', write: { 'a.js': 'y\n' } });
    commit(dir, { date: '2021-01-03', author: 'Zoë Ünsal', write: { 'a.js': 'z\n' } });
    const h = await fromGit(dir);
    assert.deepEqual(h.authors.map((a) => a.commits).sort(), [1, 2]);
    assert.doesNotMatch(JSON.stringify(h), /Ann|Author|Zoë|Ünsal|example\.com/);
  });

  test('should name the history after the folder when there is no remote', async () => {
    const dir = init('my repö.git');
    commit(dir, { date: '2021-01-01', write: { 'a.js': 'x\n' } });
    assert.equal((await fromGit(dir)).name, 'my repö');
  });

  test('should name the history after a GitHub remote', async () => {
    const dir = init();
    commit(dir, { date: '2021-01-01', write: { 'a.js': 'x\n' } });
    git(dir, 'remote', 'add', 'origin', 'git@github.com:acme/widget.git');
    assert.equal((await fromGit(dir)).name, 'acme/widget');
  });

  test('should fall back to the folder name for a remote that is not GitHub', async () => {
    const dir = init('plain');
    commit(dir, { date: '2021-01-01', write: { 'a.js': 'x\n' } });
    git(dir, 'remote', 'add', 'origin', 'https://example.com/team/thing.git');
    assert.equal((await fromGit(dir)).name, 'plain');
  });

  test('should work from a subfolder of the repo', async () => {
    const dir = init('top level');
    commit(dir, { date: '2021-01-01', write: { 'sub dir/a.js': 'x\n' } });
    assert.equal((await fromGit(join(dir, 'sub dir'))).name, 'top level');
  });

  test('should grow into a tree', async () => {
    const dir = init();
    commit(dir, { date: '2021-01-01', write: { 'a.js': lines(20) } });
    commit(dir, { date: '2021-06-01', write: { 'a.js': lines(30) } });
    const tree = grow(await fromGit(dir), { unit: 'month' });
    assert.equal(tree.rings.length, 6);
    assert.equal(tree.commits, 2);
  });
});

describe('fromGit: what is ignored', () => {
  test('should treat a pure rename as neither growth nor fire', async () => {
    const dir = init();
    commit(dir, { date: '2021-01-01', write: { 'old.js': lines(40) } });
    commit(dir, { date: '2021-02-01', move: [['old.js', 'src/new.js']], message: 'rename' });
    const days = byDay(await fromGit(dir));
    assert.equal(days.get(day('2021-02-01')).commits, 1);
    assert.equal(days.get(day('2021-02-01')).added, 0);
    assert.equal(days.get(day('2021-02-01')).deleted, 0);
  });

  test('should count only the edit when a file is renamed and changed', async () => {
    const dir = init();
    commit(dir, { date: '2021-01-01', write: { 'old.js': lines(40) } });
    commit(dir, { date: '2021-02-01', move: [['old.js', 'new.js']], write: {} });
    commit(dir, { date: '2021-03-01', write: { 'new.js': lines(40) + 'extra\n' } });
    const h = await fromGit(dir);
    assert.equal(total(h, 'added'), 41);
    assert.equal(total(h, 'deleted'), 0);
    for (const s of h.samples) assert.ok(Number.isFinite(s.added) && Number.isFinite(s.deleted));
  });

  test('should skip binary files instead of producing NaN', async () => {
    const dir = init();
    commit(dir, { date: '2021-01-01', write: { 'a.js': lines(4), 'logo.bin': Buffer.from([0, 1, 2, 0, 255, 254, 0, 0]) } });
    const h = await fromGit(dir);
    assert.equal(total(h, 'added'), 4);
    assert.equal(total(h, 'deleted'), 0);
  });

  test('should ignore lockfiles and generated files', async () => {
    const dir = init();
    commit(dir, {
      date: '2021-01-01',
      write: {
        'src/a.js': lines(5),
        'package-lock.json': lines(1000), 'sub/yarn.lock': lines(1000), 'pnpm-lock.yaml': lines(1000), 'go.sum': lines(1000),
        'Cargo.lock': lines(1000), 'dist/out.js': lines(1000), 'node_modules/x/index.js': lines(1000), 'vendor/v.js': lines(1000),
        'app.min.js': lines(1000), 'icon.svg': lines(1000), 'bundle.js.map': lines(1000),
      },
    });
    assert.equal(total(await fromGit(dir), 'added'), 5);
  });

  test('should keep files that only look like lockfiles', async () => {
    const dir = init();
    commit(dir, { date: '2021-01-01', write: { 'my-package-lock.json': lines(7), 'distance/a.js': lines(3) } });
    assert.equal(total(await fromGit(dir), 'added'), 10);
  });

  test('should read files whose names are not ASCII', async () => {
    const dir = init();
    commit(dir, { date: '2021-01-01', write: { 'dosya-ü ş.js': lines(6), 'dist/ü.js': lines(100) } });
    assert.equal(total(await fromGit(dir), 'added'), 6);
  });

  test('should not count bots as commits or authors', async () => {
    const dir = init();
    commit(dir, { date: '2021-01-01', author: 'Ann Author', write: { 'a.js': 'x\n' } });
    for (const [i, bot] of ['dependabot[bot]', 'renovate[bot]', 'github-actions[bot]', 'Renovate Bot', 'dependabot-preview[bot]', 'greenkeeper[bot]'].entries()) {
      commit(dir, { date: `2021-02-0${i + 1}`, author: bot, write: { 'a.js': `y${i}\n` } });
    }
    const h = await fromGit(dir);
    assert.equal(total(h, 'commits'), 1);
    assert.deepEqual(h.authors, [{ commits: 1 }]);
  });

  test('should count humans whose names merely resemble bots', async () => {
    const dir = init();
    commit(dir, { date: '2021-01-01', author: 'Abbot Smith', write: { 'a.js': 'x\n' } });
    commit(dir, { date: '2021-01-02', author: 'Robot Fan', write: { 'a.js': 'y\n' } });
    assert.equal(total(await fromGit(dir), 'commits'), 2);
  });

  test('should refuse to grow a repo that only bots committed to', async () => {
    const dir = init();
    commit(dir, { date: '2021-01-01', author: 'dependabot[bot]', write: { 'a.js': 'x\n' } });
    const h = await fromGit(dir);
    assert.throws(() => grow(h), /still a seed/);
  });
});

describe('fromGit: language', () => {
  const language = async (files) => {
    const dir = init();
    commit(dir, { date: '2021-01-01', write: files });
    return (await fromGit(dir)).language;
  };

  test('should pick the language with the most bytes', async () => {
    assert.equal(await language({ 'a.py': lines(50), 'b.js': lines(5) }), 'Python');
  });
  test('should prefer code over prose even when prose is larger', async () => {
    assert.equal(await language({ 'README.md': lines(500), 'a.go': lines(3) }), 'Go');
  });
  test('should use prose when there is nothing else', async () => {
    assert.equal(await language({ 'README.md': lines(5) }), 'Markdown');
  });
  test('should ignore generated files when picking the language', async () => {
    assert.equal(await language({ 'dist/huge.js': lines(2000), 'a.rs': lines(3) }), 'Rust');
  });
  test('should be null for files nobody recognises', async () => {
    assert.equal(await language({ 'data.xyz': lines(5) }), null);
  });
  test('should read the language of the latest commit, not of history', async () => {
    const dir = init();
    commit(dir, { date: '2021-01-01', write: { 'old.js': lines(100) } });
    commit(dir, { date: '2021-02-01', write: { 'new.rs': lines(10) }, remove: ['old.js'] });
    assert.equal((await fromGit(dir)).language, 'Rust');
  });
});

describe('fromGit: problems', () => {
  test('should say a repo without commits is still a seed', async () => {
    const dir = init();
    await assert.rejects(fromGit(dir), /still a seed: no commits yet/);
  });

  test('should say a folder that is not a repo is not one', async () => {
    const dir = join(sandbox, 'not a repö');
    mkdirSync(dir, { recursive: true });
    await assert.rejects(fromGit(dir), /is not a git repository/);
  });

  test('should warn about a shallow clone and still read what is there', async () => {
    const dir = init();
    commit(dir, { date: '2021-01-01', write: { 'a.js': lines(3) } });
    commit(dir, { date: '2021-02-01', write: { 'a.js': lines(6) } });
    writeFileSync(join(dir, '.git', 'shallow'), git(dir, 'rev-parse', 'HEAD'));
    const warnings = [];
    const h = await fromGit(dir, { warn: (text) => warnings.push(text) });
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /shallow clone/);
    assert.match(warnings[0], /git fetch --unshallow/);
    assert.equal(total(h, 'commits'), 1);
  });

  test('should not warn for a complete repo', async () => {
    const dir = init();
    commit(dir, { date: '2021-01-01', write: { 'a.js': 'x\n' } });
    const warnings = [];
    await fromGit(dir, { warn: (text) => warnings.push(text) });
    assert.deepEqual(warnings, []);
  });

  test('should not crash without a warn callback on a shallow clone', async () => {
    const dir = init();
    commit(dir, { date: '2021-01-01', write: { 'a.js': 'x\n' } });
    writeFileSync(join(dir, '.git', 'shallow'), git(dir, 'rev-parse', 'HEAD'));
    await fromGit(dir);
  });
});
