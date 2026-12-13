import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../bin/git-rings.js', import.meta.url));
const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
let sandbox, repo, empty;

const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

function commit(dir, date, author, file, content) {
  writeFileSync(join(dir, file), content);
  git(dir, 'add', '--', file);
  const stamp = `${date}T12:00:00Z`;
  execFileSync('git', ['-C', dir, 'commit', '-q', '-m', 'work'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_AUTHOR_NAME: author, GIT_AUTHOR_EMAIL: 'x@example.com', GIT_AUTHOR_DATE: stamp, GIT_COMMITTER_NAME: author, GIT_COMMITTER_EMAIL: 'x@example.com', GIT_COMMITTER_DATE: stamp },
  });
}
function init(name) {
  const dir = join(sandbox, name);
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q');
  for (const [k, v] of [['user.name', 'Local User'], ['user.email', 'local@example.com'], ['core.autocrlf', 'false']]) git(dir, 'config', k, v);
  return dir;
}

function cli(args, { cwd = sandbox, env = {} } = {}) {
  const base = { ...process.env };
  for (const key of ['NO_COLOR', 'FORCE_COLOR', 'GITHUB_TOKEN', 'GH_TOKEN']) delete base[key];
  const result = spawnSync(process.execPath, [BIN, ...args], { cwd, env: { ...base, ...env }, encoding: 'utf8', timeout: 60_000 });
  return { code: result.status, out: result.stdout, err: result.stderr };
}

before(() => {
  sandbox = mkdtempSync(join(tmpdir(), 'git rings clï '));
  repo = init('rëpo with spaces');
  const lines = (n) => Array.from({ length: n }, (_, i) => `line ${i}\n`).join('');
  commit(repo, '2021-01-05', 'Zelda Uniquename', 'a.js', lines(30));
  commit(repo, '2021-02-10', 'Zelda Uniquename', 'a.js', lines(40));
  commit(repo, '2021-05-20', 'Quentin Otherperson', 'b.js', lines(10));
  empty = init('empty one');
});
after(() => { rmSync(sandbox, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });

describe('cli: information', () => {
  test('should print help and exit 0', () => {
    for (const flag of ['--help', '-h']) {
      const r = cli([flag]);
      assert.equal(r.code, 0);
      assert.match(r.out, /Usage/);
      assert.match(r.out, /--json/);
    }
  });
  test('should print the version and exit 0', () => {
    for (const flag of ['--version', '-v']) {
      const r = cli([flag]);
      assert.equal(r.code, 0);
      assert.equal(r.out.trim(), VERSION);
    }
  });
});

describe('cli: failures exit 1 with a readable message and nothing on stdout', () => {
  const fails = (args, pattern, options) => {
    const r = cli(args, options);
    assert.equal(r.code, 1, `args ${JSON.stringify(args)}: ${r.err}`);
    assert.match(r.err, pattern);
    assert.equal(r.out, '');
    assert.doesNotMatch(r.err, /\n\s+at /, 'no stack trace');
  };

  test('should fail for an unknown style', () => fails(['--style', 'poster', repo], /Unknown style "poster"/));
  test('should fail for an unknown unit', () => fails(['--unit', 'decade', repo], /Unknown unit "decade"/));
  test('should fail for an unknown option', () => fails(['--bogus', repo], /bogus/));
  test('should fail for more than one repo', () => fails([repo, repo], /One repo at a time/));
  test('should fail for a missing folder that is not a slug', () => fails(['no-such-folder'], /There is no folder called no-such-folder/));
  test('should fail for junk that is neither folder nor slug', () => fails(['../surely-missing-folder/..;x'], /There is no folder called/));
  test('should fail for an empty repo', () => fails([empty], /still a seed/));
  test('should fail for a folder that is not a repo', () => {
    const plain = join(sandbox, 'plain folder');
    mkdirSync(plain, { recursive: true });
    fails([plain], /is not a git repository/);
  });
  test('should not write the output file when the repo fails', () => {
    const file = join(sandbox, 'never.svg');
    cli(['-o', file, empty]);
    assert.equal(existsSync(file), false);
  });
});

describe('cli: --json', () => {
  test('should print the measurements as JSON and exit 0', () => {
    const r = cli(['--json', repo]);
    assert.equal(r.code, 0, r.err);
    const tree = JSON.parse(r.out);
    assert.equal(tree.name, 'rëpo with spaces');
    assert.equal(tree.commits, 3);
    assert.equal(tree.contributors, 2);
    assert.equal(tree.species.name, 'Black Locust');
    assert.equal(tree.unit, 'week');
    assert.ok(Array.isArray(tree.rings) && tree.rings.length > 10);
    assert.equal(tree.status, 'deadwood');
  });
  test('should honour --unit and --name', () => {
    const tree = JSON.parse(cli(['--json', '-u', 'month', '--name', 'acme/custom', repo]).out);
    assert.equal(tree.unit, 'month');
    assert.equal(tree.rings.length, 5);
    assert.equal(tree.name, 'acme/custom');
  });
  test('should read the repo from the current folder when none is given', () => {
    const r = cli(['--json'], { cwd: repo });
    assert.equal(r.code, 0, r.err);
    assert.equal(JSON.parse(r.out).commits, 3);
  });
  test('should not print a picture next to the JSON', () => {
    const r = cli(['--json', repo]);
    assert.doesNotMatch(r.out, /[▀▄]|Keep it/);
  });
});

describe('cli: output file', () => {
  test('should write an SVG, create missing folders and say where it went', () => {
    const file = join(sandbox, 'out dir', 'ü', 'rings.svg');
    const r = cli(['-o', file, repo]);
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /Saved to /);
    assert.doesNotMatch(r.out, /Keep it/);
    const svg = readFileSync(file, 'utf8');
    assert.match(svg, /^<svg /);
    assert.match(svg, /viewBox="0 0 1200 630"/);
    assert.match(svg, /class="g"/);
  });
  test('should write the slice style and honour --still', () => {
    const file = join(sandbox, 'slice.svg');
    assert.equal(cli(['-o', file, '-s', 'slice', '--still', repo]).code, 0);
    const svg = readFileSync(file, 'utf8');
    assert.match(svg, /viewBox="0 0 800 800"/);
    assert.doesNotMatch(svg, /class="g"/);
  });
  test('should resolve a relative output path against the current folder', () => {
    const r = cli(['-o', 'relative.svg', repo], { cwd: sandbox });
    assert.equal(r.code, 0, r.err);
    assert.ok(existsSync(join(sandbox, 'relative.svg')));
  });
  test('should write the file and print JSON when both are asked for', () => {
    const file = join(sandbox, 'both.svg');
    const r = cli(['--json', '-o', file, repo]);
    assert.equal(r.code, 0);
    assert.equal(JSON.parse(r.out).commits, 3);
    assert.ok(readFileSync(file, 'utf8').startsWith('<svg'));
  });
  test('should write identical bytes on every run', () => {
    const a = join(sandbox, 'same-a.svg'), b = join(sandbox, 'same-b.svg');
    cli(['-o', a, repo]); cli(['-o', b, repo]);
    assert.equal(readFileSync(a, 'utf8'), readFileSync(b, 'utf8'));
  });
  test('should draw a different picture for a different --name', () => {
    const a = join(sandbox, 'n-a.svg'), b = join(sandbox, 'n-b.svg');
    cli(['-o', a, '--name', 'one/a', repo]); cli(['-o', b, '--name', 'one/b', repo]);
    assert.notEqual(readFileSync(a, 'utf8'), readFileSync(b, 'utf8'));
  });
  test('should escape a hostile --name in the SVG', () => {
    const file = join(sandbox, 'hostile.svg');
    const r = cli(['-o', file, '--name', `<script>"&'`, repo]);
    assert.equal(r.code, 0, r.err);
    const svg = readFileSync(file, 'utf8');
    assert.doesNotMatch(svg, /<script/i);
    assert.ok(svg.includes('&#60;script&#62;'));
  });
});

describe('cli: terminal picture', () => {
  test('should print the reading beside a picture without colour when piped', () => {
    const r = cli([repo]);
    assert.equal(r.code, 0, r.err);
    assert.doesNotMatch(r.out, /\x1b/);
    assert.match(r.out, /rëpo with spaces/);
    assert.match(r.out, /Black Locust/);
    assert.match(r.out, /Robinia pseudoacacia/);
    assert.match(r.out, /Deadwood since 2021/);
    assert.match(r.out, /Keep it: npx git-rings .*-o rings\.svg/);
  });
  test('should quote a folder with spaces in the suggested command', () => {
    const hint = /Keep it: npx git-rings (.*) -o rings\.svg/.exec(cli([repo]).out)[1];
    assert.match(hint, /^(".*"|'.*')$/, `the suggested command breaks on spaces: ${hint}`);
  });
  test('should suggest a command that is copy-pasteable from the current folder', () => {
    const r = cli([], { cwd: repo });
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /Keep it: npx git-rings -o rings\.svg/);
  });
  test('should use colour when FORCE_COLOR is set', () => {
    assert.match(cli([repo], { env: { FORCE_COLOR: '1' } }).out, /\x1b\[/);
  });
  test('should treat FORCE_COLOR=0 and false as no colour', () => {
    for (const value of ['0', 'false']) assert.doesNotMatch(cli([repo], { env: { FORCE_COLOR: value } }).out, /\x1b/, value);
  });
  test('should not use colour when NO_COLOR is set, even with FORCE_COLOR', () => {
    assert.doesNotMatch(cli([repo], { env: { FORCE_COLOR: '1', NO_COLOR: '1' } }).out, /\x1b/);
  });
  test('should keep every line of the picture reasonably short', () => {
    // The "Keep it" hint repeats the path it was given, which can be any length.
    const picture = cli([repo]).out.split('Keep it:')[0];
    for (const line of picture.split('\n')) assert.ok([...line].length <= 120, line);
  });
});

describe('cli: privacy', () => {
  test('should never print or save contributor names', () => {
    const file = join(sandbox, 'privacy.svg');
    const outputs = [cli([repo]), cli(['--json', repo]), cli(['-o', file, repo]), cli(['-o', file, '-s', 'slice', repo]), cli([repo], { env: { FORCE_COLOR: '1' } })];
    const everything = outputs.map((r) => r.out + r.err).join('\n') + readFileSync(file, 'utf8');
    assert.doesNotMatch(everything, /Zelda|Uniquename|Quentin|Otherperson|example\.com/i);
  });
});
