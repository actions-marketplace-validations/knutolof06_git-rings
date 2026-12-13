// Redraws gallery/ from live GitHub data: npm run gallery
// Uses GITHUB_TOKEN when it is set.

import { mkdirSync, writeFileSync } from 'node:fs';
import { grow, sign, slice } from '../src/index.js';
import { fromGitHub } from '../src/sources/github.js';

const REPOS = [
  'rust-lang/rust', 'torvalds/linux', 'python/cpython', 'elixir-lang/elixir',
  'facebook/react', 'rails/rails', 'laravel/laravel', 'ziglang/zig',
  'expressjs/express', 'openclaw/openclaw', 'atom/atom', 'sindresorhus/awesome',
];

const folder = new URL('../gallery/', import.meta.url);
mkdirSync(folder, { recursive: true });
const index = [];
for (const slug of REPOS) {
  const tree = grow(await fromGitHub(slug, { token: process.env.GITHUB_TOKEN, pause: 4000 }));
  const file = slug.replace('/', '-').toLowerCase();
  writeFileSync(new URL(`${file}.svg`, folder), slice(tree));
  writeFileSync(new URL(`${file}-sign.svg`, folder), sign(tree));
  index.push({ file, name: tree.name, species: tree.species.name });
  console.log(`${slug}: ${tree.species.name}, ${tree.rings.length} rings`);
}
writeFileSync(new URL('index.json', folder), `${JSON.stringify(index, null, 2)}\n`);
