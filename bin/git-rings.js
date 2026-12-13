#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { print } from '../src/ansi.js';
import { grow, readings, sign, slice } from '../src/index.js';
import { fromGit } from '../src/sources/git.js';
import { fromGitHub, parseSlug } from '../src/sources/github.js';

const HELP = `
  Cut your repo open. Count the rings.

  Usage
    npx git-rings                   the repo you are in
    npx git-rings ../other-repo     another folder
    npx git-rings rust-lang/rust    any public repo on GitHub

  Installed globally (npm i -g git-rings), it also answers to \`git rings\`.

  Options
    -o, --output <file.svg>   save the picture
    -s, --style <style>       sign (default) or slice: only the wood, no background
    -u, --unit <unit>         one ring per week, month, quarter or year
        --name <name>         name on the sign
        --still               no growing animation in the SVG
        --json                print the measurements instead
    -h, --help
    -v, --version

  Set GITHUB_TOKEN to read more than about a dozen repos an hour from GitHub.
`;

const quote = (text) => (/^[\w./\\:~-]+$/.test(text) ? text : `"${text}"`);

async function main() {
  const { values: options, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      output: { type: 'string', short: 'o' },
      style: { type: 'string', short: 's', default: 'sign' },
      unit: { type: 'string', short: 'u' },
      name: { type: 'string' },
      still: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });
  if (options.help) return console.log(HELP);
  if (options.version) return console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  const draw = { sign, slice }[options.style];
  if (!draw) throw new Error(`Unknown style "${options.style}". Use sign or slice.`);
  if (positionals.length > 1) throw new Error('One repo at a time, please.');

  const note = (text) => process.stderr.write(`${text}\n`);
  const target = positionals[0] ?? '.';
  let history;
  if (existsSync(target)) history = await fromGit(target, { warn: note });
  else if (parseSlug(target)) {
    let told = false;
    history = await fromGitHub(target, {
      token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN,
      onWait: () => { if (!told) note('GitHub is counting the commits, this can take a few seconds...'); told = true; },
    });
  } else throw new Error(`There is no folder called ${target}, and it is not an owner/name on GitHub.`);

  const tree = grow({ ...history, name: options.name ?? history.name }, { unit: options.unit });

  if (options.output) {
    const file = resolve(options.output);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, draw(tree, { animate: !options.still }));
  }
  if (options.json) return console.log(JSON.stringify(tree, null, 2));
  show(tree);
  console.log(options.output ? `  Saved to ${options.output}\n` : `  Keep it: npx git-rings ${positionals[0] ? `${quote(positionals[0])} ` : ''}-o rings.svg\n`);
}

function show(tree) {
  const { stdout } = process;
  const depth = process.env.NO_COLOR ? 1 : stdout.isTTY ? stdout.getColorDepth() : /^(|0|false)$/.test(process.env.FORCE_COLOR ?? '') ? 1 : 24;
  const paint = (code, text) => (depth > 1 ? `\x1b[${code}m${text}\x1b[0m` : text);
  const columns = stdout.columns ?? 100;
  const { name, latin, why } = tree.species;
  const tone = { fire: '33', drought: '2' };
  const words = [
    paint('1', tree.name), '',
    paint('1', name), paint('2;3', latin), why, '',
    ...readings(tree).map(({ kind, text }) => (tone[kind] ? paint(tone[kind], text) : text)),
  ];
  const bare = (s) => s.replace(/\x1b\[[\d;]*m/g, '');
  const margin = 8 + Math.max(...words.map((w) => bare(w).length));
  const beside = columns - margin >= 36;
  const room = Math.min(56, columns - (beside ? margin : 4), ((stdout.rows ?? 50) - 4) * 2);
  const width = Math.max(20, Math.floor(room / 2) * 2);
  const picture = print(tree, { width, depth }).split('\n');

  console.log();
  if (beside) {
    const top = Math.max(0, Math.floor((picture.length - words.length) / 2));
    for (let i = 0; i < Math.max(picture.length, words.length); i++) {
      const left = picture[i] ?? '';
      console.log(`  ${left}${' '.repeat(Math.max(0, width - bare(left).length))}    ${words[i - top] ?? ''}`.trimEnd());
    }
  } else {
    console.log(picture.map((l) => `  ${l}`).join('\n') + '\n');
    console.log(words.map((w) => `  ${w}`).join('\n'));
  }
  console.log();
}

main().catch((error) => {
  console.error(`\n  ${error.message}\n`);
  process.exitCode = 1;
});
