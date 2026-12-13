// Every language is a wood.
//
// Adding yours is a one-line pull request: pick a real tree, give it a reason,
// and choose four colours from a photo of its end grain.
//
//   key     the language name exactly as GitHub's language bar spells it
//   colors  [sapwood, heartwood, ring line, bark]

const wood = (name, latin, why, colors) => ({ name, latin, why, colors });

export const SPECIES = {
  'JavaScript': wood('Black Locust', 'Robinia pseudoacacia', 'Grows anywhere. Nobody can stop it.', ['#f0d98c', '#c99b35', '#7d5413', '#54432f']),
  'TypeScript': wood('Blue Mahoe', 'Talipariti elatum', 'Like the others, but with blue in the grain.', ['#dfd9c0', '#7f9aa0', '#33525f', '#4b4c47']),
  'Python': wood('Snakewood', 'Brosimum guianense', 'The pattern really does look like a snake.', ['#e3b984', '#a4532b', '#4d1c0d', '#4a352a']),
  'Rust': wood('Coast Redwood', 'Sequoia sempervirens', 'Barely burns. Plans to outlive you.', ['#eec19a', '#b0532f', '#5f2212', '#6b3d2a']),
  'Go': wood('Quaking Aspen', 'Populus tremuloides', 'One root, a thousand trunks running at once.', ['#f4ead0', '#dccda6', '#7d6b45', '#a9a48f']),
  'Java': wood('Teak', 'Tectona grandis', 'Grown on Java, sold to enterprises.', ['#e2bd84', '#a3713a', '#54341a', '#5d4c3b']),
  'C': wood('English Oak', 'Quercus robur', 'Everything else is built on top of it.', ['#e8d0a2', '#b98b54', '#664322', '#4f4538']),
  'C++': wood('Lignum Vitae', 'Guaiacum officinale', 'One of the heaviest there is. It sinks.', ['#dcc98a', '#5f5b34', '#27260f', '#54503e']),
  'C#': wood('European Holly', 'Ilex aquifolium', 'Mind the leaves. They are sharp.', ['#f5f0e0', '#dfd8c0', '#96907a', '#6f7266']),
  'PHP': wood('Baobab', 'Adansonia digitata', 'Looks dead most of the year. Elephants love it.', ['#ecd9b6', '#c7a67b', '#80603f', '#7d6a5c']),
  'Ruby': wood('Bloodwood', 'Brosimum rubescens', 'Cut it and the heart is red.', ['#e8b48c', '#a12f2a', '#4d0f12', '#4e3a33']),
  'Swift': wood('Apple', 'Malus domestica', 'Grows best inside a walled garden.', ['#ecc9a4', '#bb7a56', '#6d3a26', '#5f5248']),
  'Objective-C': wood('Crab Apple', 'Malus sylvestris', 'What the orchard looked like before.', ['#e6c5a0', '#a86a4c', '#5b3023', '#544a42']),
  'Kotlin': wood('Karelian Birch', 'Betula pendula var. carelica', 'From the same shore as Kotlin Island.', ['#f3e0b8', '#d3a868', '#80562a', '#c9c2b4']),
  'Dart': wood('Port Orford Cedar', 'Chamaecyparis lawsoniana', 'What arrow shafts are made of.', ['#f3e1bd', '#d9b583', '#8f693c', '#6a4f3d']),
  'Shell': wood('Shellbark Hickory', 'Carya laciniosa', 'The shell peels off in long strips.', ['#ecd5ac', '#b88656', '#65401f', '#6d675d']),
  'PowerShell': wood('Shagbark Hickory', 'Carya ovata', 'Like shellbark, but with longer pieces.', ['#e9d1a8', '#ab7a4f', '#5c3a1f', '#75706a']),
  'HTML': wood('Balsa', 'Ochroma pyramidale', 'Yes, it counts as a hardwood. People argue.', ['#f7ecd6', '#ead6b3', '#b0966c', '#a39a88']),
  'CSS': wood('Rainbow Eucalyptus', 'Eucalyptus deglupta', 'Peel off a layer and the colour changes.', ['#efcfa6', '#c07f58', '#6b3a2b', '#5f8a5c']),
  'Markdown': wood('Paper Birch', 'Betula papyrifera', 'People have always written on it.', ['#f6e9cb', '#e0c596', '#9c7a4a', '#d8d3c6']),
  'Haskell': wood('Monkey Puzzle', 'Araucaria araucana', 'Beautiful. Nobody knows how to climb it.', ['#f1ddb4', '#cda872', '#7b5a33', '#4e4a44']),
  'OCaml': wood('Camel Thorn', 'Vachellia erioloba', 'Named for a camel that was really a giraffe.', ['#e5c08b', '#8f4a2a', '#431d10', '#453a31']),
  'Elixir': wood('Purpleheart', 'Peltogyne pubescens', 'Turns purple once it meets the air.', ['#dcbfa6', '#7c3f72', '#381737', '#4d4146']),
  'Erlang': wood('Scots Pine', 'Pinus sylvestris', 'What telephone poles are made of.', ['#f1d9a6', '#cd8e4f', '#7c451d', '#7d4a30']),
  'Zig': wood('Zebrawood', 'Microberlinia brazzavillensis', 'Nothing hidden. You can see every line.', ['#ecd09a', '#c49a5c', '#3d2614', '#55483c']),
  'Lua': wood('Brazilian Rosewood', 'Dalbergia nigra', 'From Brazil, found inside fine guitars.', ['#dcb88c', '#6d3826', '#2a110d', '#473a34']),
  'Perl': wood('Bristlecone Pine', 'Pinus longaeva', 'Ancient, twisted and still very much alive.', ['#f0d3a0', '#c2814a', '#6a3517', '#6d5b4d']),
  'Vim Script': wood('Strangler Fig', 'Ficus aurea', 'Once it takes hold, there is no getting out.', ['#eadfc0', '#b7a072', '#5e4a28', '#777468']),
  'COBOL': wood('Bog Oak', 'Quercus, subfossil', 'Buried for millennia. Still load-bearing.', ['#6e5a45', '#33291f', '#0f0b08', '#1f1a16']),
};

export const UNKNOWN = wood('Unidentified Pine', 'Pinus sp.', 'No wood for this language yet. Want to pick one?', ['#f0dcae', '#d0a566', '#83592b', '#5f4b3a']);

// GitHub counts these apart, but they grow on the same tree.
const GRAFTS = {
  'SCSS': 'CSS', 'Sass': 'CSS', 'Less': 'CSS', 'Stylus': 'CSS',
  'MDX': 'Markdown', 'Cython': 'Python', 'Jupyter Notebook': 'Python',
  'Vue': 'JavaScript', 'Svelte': 'JavaScript', 'CoffeeScript': 'JavaScript', 'Astro': 'TypeScript',
  'Blade': 'PHP', 'Hack': 'PHP', 'Raku': 'Perl', 'Luau': 'Lua', 'Objective-C++': 'Objective-C',
};

export const own = (table, key) => (Object.hasOwn(table, key) ? table[key] : undefined);

export function speciesFor(language) {
  const key = String(language ?? '');
  return own(SPECIES, key) ?? own(SPECIES, own(GRAFTS, key) ?? '') ?? UNKNOWN;
}

// File extensions, for repos we read from disk.
export const EXTENSIONS = {
  js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', jsx: 'JavaScript', vue: 'Vue', svelte: 'Svelte', coffee: 'CoffeeScript',
  ts: 'TypeScript', tsx: 'TypeScript', mts: 'TypeScript', cts: 'TypeScript', astro: 'Astro',
  py: 'Python', pyi: 'Python', pyx: 'Cython', rs: 'Rust', go: 'Go', java: 'Java', c: 'C', h: 'C',
  cpp: 'C++', cc: 'C++', cxx: 'C++', hpp: 'C++', hh: 'C++', cs: 'C#', php: 'PHP', rb: 'Ruby', rake: 'Ruby',
  swift: 'Swift', m: 'Objective-C', mm: 'Objective-C++', kt: 'Kotlin', kts: 'Kotlin', dart: 'Dart',
  sh: 'Shell', bash: 'Shell', zsh: 'Shell', fish: 'Shell', ps1: 'PowerShell', psm1: 'PowerShell',
  html: 'HTML', htm: 'HTML', css: 'CSS', scss: 'SCSS', sass: 'Sass', less: 'Less', styl: 'Stylus',
  hs: 'Haskell', ml: 'OCaml', mli: 'OCaml', ex: 'Elixir', exs: 'Elixir', erl: 'Erlang', hrl: 'Erlang',
  zig: 'Zig', vim: 'Vim Script', lua: 'Lua', luau: 'Luau', pl: 'Perl', pm: 'Perl', raku: 'Raku', cob: 'COBOL', cbl: 'COBOL',
  // Prose only decides the species when there is no code at all.
  md: 'Markdown', mdx: 'MDX',
};
export const PROSE = new Set(['Markdown', 'MDX']);
