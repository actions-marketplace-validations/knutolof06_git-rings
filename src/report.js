// Tree -> words. Short enough to fit on the sign.

import { bestRing, fires, worstDrought } from './grow.js';

const count = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
const percent = (x) => `${Math.round(x * 100)}%`;

export function age(tree) {
  if (tree.years >= 2) return count(Math.floor(tree.years), 'year');
  const months = Math.floor(tree.years * 12);
  return months >= 1 ? count(months, 'month') : count(Math.max(1, Math.round(tree.years * 365.25)), 'day');
}

// [{ kind, text }], most basic first.
export function readings(tree) {
  const out = [];
  const say = (kind, text) => out.push({ kind, text });

  say('age', `${age(tree)} old, ${count(tree.rings.length, 'ring')}, one per ${tree.unit}`);

  const best = bestRing(tree);
  say('best', `Best ${tree.unit}: ${best.label}, ${count(best.commits, 'commit')}`);

  const drought = worstDrought(tree);
  if (drought && drought.to > drought.from) {
    say('drought', `Drought: ${tree.rings[drought.from].label} to ${tree.rings[drought.to].label}`);
  }
  const [worst] = fires(tree);
  if (worst) say('fire', `Fire: ${worst.label}, ${percent(worst.severity)} of the code gone`);

  if (tree.contributors === 1) say('lean', 'Grew alone: one contributor');
  else if (tree.share >= 0.35) say('lean', `Leans: one person made ${percent(tree.share)} of commits`);
  else say('lean', `Grew straight: ${tree.contributors.toLocaleString('en-US')}${tree.more ? '+' : ''} contributors`);

  if (tree.status !== 'living') {
    const when = new Date(tree.lastActive).getUTCFullYear();
    say('status', tree.status === 'dormant' ? 'Dormant: drying, starting to crack' : `Deadwood since ${when}`);
  }
  return out;
}

export function summary(tree) {
  const { name, latin } = tree.species;
  return `${tree.name} is ${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name} (${latin}). ${readings(tree).map((r) => r.text).join('. ')}.`;
}
