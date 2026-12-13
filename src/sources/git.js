// A local clone -> History, read from `git log`.

import { execFileSync, spawn } from 'node:child_process';
import { basename, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { EXTENSIONS, own, PROSE } from '../species.js';
import { parseSlug } from './github.js';

const DAY = 864e5;
const isBot = (name) => /\[bot\]|^(dependabot|renovate|greenkeeper|github-actions|semantic-release-bot)\b/i.test(name);
// Generated files would look like growth spurts and forest fires.
const isNoise = (path) => /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|composer\.lock|Cargo\.lock|Gemfile\.lock|poetry\.lock|uv\.lock|Pipfile\.lock|go\.sum|flake\.lock)$|(^|\/)(node_modules|vendor|third_party|dist)\/|\.min\.(js|css)$|\.(svg|map|snap)$/.test(path);

function git(cwd, ...args) {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', maxBuffer: 1 << 29, stdio: ['ignore', 'pipe', 'pipe'] });
}
const attempt = (fn) => { try { return fn(); } catch { return null; } };

export async function fromGit(path = '.', { warn = () => {} } = {}) {
  const cwd = resolve(path);
  let root = attempt(() => git(cwd, 'rev-parse', '--show-toplevel').trim());
  if (!root) {
    try { git(cwd, 'rev-parse', '--git-dir'); root = cwd; } catch (error) { // a bare repo has no top level
      if (error.code === 'ENOENT') throw new Error('git is not installed, or not on the PATH.');
      if (/dubious ownership/.test(error.stderr)) throw new Error(error.stderr.trim());
      throw new Error(`${cwd} is not a git repository.`);
    }
  }
  if (attempt(() => git(root, 'rev-parse', '--verify', 'HEAD')) === null) throw new Error('This is still a seed: no commits yet.');
  if (attempt(() => git(root, 'rev-parse', '--is-shallow-repository').trim()) === 'true') {
    warn('This is a shallow clone, so most of the rings are missing. Run `git fetch --unshallow` first.');
  }

  const remote = attempt(() => git(root, 'remote', 'get-url', 'origin').trim());
  const days = new Map();
  const authors = new Map();
  let sample = null;

  const log = spawn('git', ['-C', root, '-c', 'core.quotepath=off', '-c', 'log.showSignature=false', 'log', '--numstat',
    '--no-ext-diff', '--no-textconv', '--no-color', '--format=%x01%at%x02%aN', 'HEAD'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let trouble = '';
  log.stderr.on('data', (chunk) => { trouble = (trouble + chunk).slice(-2000); });
  const closed = new Promise((done, fail) => { log.on('error', fail); log.on('close', done); });
  for await (const line of createInterface({ input: log.stdout, crlfDelay: Infinity })) {
    if (line[0] === '\x01') {
      const [seconds, author] = line.slice(1).split('\x02');
      const t = Math.floor(Number(seconds) * 1000 / DAY) * DAY;
      sample = days.get(t) ?? days.set(t, { t, commits: 0, added: 0, deleted: 0 }).get(t);
      if (!isBot(author)) {
        sample.commits++;
        authors.set(author, (authors.get(author) ?? 0) + 1);
      }
    } else if (line && sample) {
      const [added, deleted, file] = line.split('\t');
      if (file === undefined || added === '-' || isNoise(file)) continue;
      sample.added += Number(added);
      sample.deleted += Number(deleted);
    }
  }
  const code = await closed;
  if (code !== 0) throw new Error(`git log failed: ${trouble.trim()}`);

  return {
    name: (remote && parseSlug(remote)) ?? basename(root).replace(/\.git$/, ''),
    language: attempt(() => mainLanguage(root)),
    now: Date.now(),
    samples: [...days.values()],
    authors: [...authors.values()].map((commits) => ({ commits })),
  };
}

// The language with the most bytes, roughly as GitHub's language bar counts it.
function mainLanguage(root) {
  const bytes = new Map();
  for (const entry of git(root, 'ls-tree', '-r', '-l', '-z', 'HEAD').split('\0')) {
    const [info, file] = entry.split('\t');
    if (!file || isNoise(file)) continue;
    const language = own(EXTENSIONS, /\.([a-z\d]+)$/i.exec(file)?.[1]?.toLowerCase());
    if (language) bytes.set(language, (bytes.get(language) ?? 0) + (Number(info.trim().split(/\s+/)[3]) || 0));
  }
  const ranked = [...bytes].sort((a, b) => b[1] - a[1]);
  return (ranked.find(([language]) => !PROSE.has(language)) ?? ranked[0])?.[0] ?? null;
}
