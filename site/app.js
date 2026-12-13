import { FIRE, grow, readings, sign, slice, SPECIES, summary } from '../src/index.js';
import { lettering, measure } from '../src/lettering.js';
import { fromGitHub, parseSlug } from '../src/sources/github.js';

const $ = (id) => document.getElementById(id);
const DAY = 864e5;

// Headings use the same routed letters as the signs. The text stays for readers.
function routed(element, lines, size) {
  const weight = size * 0.15, gap = size * 0.62;
  const width = Math.max(...lines.map((line) => measure(line, size, 2.8))) + weight;
  const height = lines.length * size + (lines.length - 1) * gap + weight;
  const rows = lines.map((line, i) => lettering(line, { x: weight / 2, y: weight / 2 + size + i * (size + gap), size, weight, tracking: 2.8, color: 'currentColor' }));
  element.setAttribute('aria-label', lines.join(' '));
  element.innerHTML = `<svg aria-hidden="true" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${rows.join('')}</svg>`;
}
for (const heading of document.querySelectorAll('[data-routed]')) {
  routed(heading, heading.dataset.routed.split('|'), heading.tagName === 'H1' ? 44 : 28);
}

// Pictures go through <img>, so nothing in a repo's data can run in this page.
const urls = new WeakMap();
function paint(image, svg) {
  URL.revokeObjectURL(urls.get(image));
  urls.set(image, URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })));
  image.src = urls.get(image);
}

// --- Hero -------------------------------------------------------------------

let current = null;
let latest = 0;
let running = null;

function say(text, bad = false) {
  $('status').textContent = text;
  $('status').classList.toggle('bad', bad);
}

async function cut(input) {
  const slug = parseSlug(input);
  if (!slug) return say('Write it as owner/name, like rust-lang/rust.', true);
  const turn = ++latest;
  running?.abort(); // an outdated request would go on spending the hourly limit
  const { signal } = running = new AbortController();
  $('repo').value = slug;
  $('hero').classList.add('counting');
  say(`Cutting ${slug}...`);
  try {
    const history = await fromGitHub(slug, { fetch: (url, init) => fetch(url, { ...init, signal }), onWait: () => turn === latest && say('GitHub is counting the commits. The first time takes a few seconds...') });
    if (turn !== latest) return;
    show(grow(history), slug);
    say('');
  } catch (error) {
    if (turn === latest) say(error instanceof TypeError ? 'GitHub could not be reached. Check your connection and try again.' : error.message, true);
  } finally {
    if (turn === latest) $('hero').classList.remove('counting');
  }
}

function show(tree, asked) {
  current = { ...tree, asked };
  $('hero').classList.add('shown');
  paint($('trunk'), slice(tree));
  $('trunk').alt = `The tree rings of ${tree.name}, ${tree.species.name}`;
  routed($('name'), [tree.name.split('/').at(-1)], 40);
  $('name').setAttribute('aria-label', tree.name);
  const strong = document.createElement('strong'), latin = document.createElement('small');
  strong.textContent = tree.species.name;
  latin.textContent = `${tree.species.latin}. ${tree.species.why}`;
  $('wood').replaceChildren(strong, latin);
  $('facts').replaceChildren(...readings(tree).map(({ kind, text }) => Object.assign(document.createElement('li'), { className: kind, textContent: text })));
  $('reading').hidden = false;
  document.querySelector('h1').classList.add('quiet');
  $('pitch').hidden = true;
  $('name').focus({ preventScroll: true }); // so that screen readers hear the result
  // Same repo, other spelling: tidy the address without adding a step to go back through.
  const before = new URLSearchParams(location.search).get('repo');
  history[parseSlug(before ?? '')?.toLowerCase() === tree.name.toLowerCase() || before === current.asked ? 'replaceState' : 'pushState'](null, '', `?repo=${tree.name}`);
}

$('form').addEventListener('submit', (event) => { event.preventDefault(); cut($('repo').value); });
const fromAddress = () => { const repo = new URLSearchParams(location.search).get('repo'); if (repo) cut(repo); };
addEventListener('popstate', () => (location.search ? fromAddress() : location.reload()));

function save(blob, extension) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${current.name.replace('/', '-')}-rings.${extension}` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
$('svg').addEventListener('click', () => save(new Blob([sign(current)], { type: 'image/svg+xml' }), 'svg'));
$('png').addEventListener('click', async () => {
  const image = new Image(2400, 1260);
  const source = URL.createObjectURL(new Blob([sign(current, { animate: false })], { type: 'image/svg+xml' }));
  image.src = source;
  try {
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 2400, height: 1260 });
    canvas.getContext('2d').drawImage(image, 0, 0, 2400, 1260);
    canvas.toBlob((blob) => save(blob, 'png'), 'image/png');
  } catch {
    say('This browser could not turn the sign into a PNG. Try the SVG.', true);
  } finally {
    URL.revokeObjectURL(source);
  }
});
$('link').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(location.href); } catch { return say('Copying is blocked here. The link is in the address bar.', true); }
  $('link').textContent = 'Copied';
  setTimeout(() => { $('link').textContent = 'Copy link'; }, 1500);
});

// --- How to read one --------------------------------------------------------

const dials = $('dials').elements;
dials.language.replaceChildren(...Object.entries(SPECIES).map(([language, wood]) => new Option(`${language} (${wood.name})`, language, language === 'Rust', language === 'Rust')));

function demo() {
  const years = Number(dials.years.value), share = Number(dials.share.value) / 100;
  const crowd = Math.round(10 ** (Number(dials.crowd.value) / 10)), idle = Number(dials.idle.value), fire = Number(dials.fire.value) / 100;
  const now = Date.UTC(2026, 11, 31), start = now - idle * 30.4 * DAY - years * 365.25 * DAY, weeks = Math.round(years * 52);
  const samples = Array.from({ length: weeks }, (_, i) => {
    const busy = 14 + 9 * Math.sin(i / 17) + 6 * Math.sin(i / 41 + 2);
    return { t: start + i * 7 * DAY, commits: Math.max(1, Math.round(busy)), added: 400, deleted: 60 };
  });
  const when = Math.floor(weeks * 0.45);
  if (fire >= FIRE) {
    // Enough to lose that share of the code even after this ring's own growth.
    const standing = when * 340, ring = years > 3.5 ? 13 : 5;
    samples[when].deleted += Math.round(standing * fire) + ring * 340;
  }
  const others = Math.max(1, crowd - 1);
  const tree = grow({
    name: 'your/repo', language: dials.language.value, now, samples, contributors: crowd,
    authors: crowd === 1 ? [{ commits: 1 }] : [{ commits: share }, { commits: Math.min(share, 1 - share) }, { commits: Math.max(0, 1 - 2 * share) / others }],
  });
  paint($('sample'), slice(tree, { animate: false }));
  $('sample').alt = summary(tree);

  const out = (name, text) => {
    dials[name].parentElement.querySelector('output').textContent = text;
    dials[name].setAttribute('aria-valuetext', text);
  };
  out('years', years === 1 ? '1 year' : `${years} years`);
  out('share', crowd === 1 ? 'all commits' : `${dials.share.value}% of commits`);
  out('crowd', crowd.toLocaleString('en-US'));
  out('fire', fire < FIRE ? 'none' : `${dials.fire.value}% of the code`);
  out('idle', idle === 0 ? 'this month' : idle === 1 ? '1 month ago' : `${idle} months ago`);
}
let queued = false;
$('dials').addEventListener('input', () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; demo(); });
});
demo();

// --- Gallery ----------------------------------------------------------------

fetch('gallery/index.json').then((response) => response.json()).then((trees) => {
  $('gallery').replaceChildren(...trees.map(({ file, name, species }) => {
    const item = document.createElement('li'), button = Object.assign(document.createElement('button'), { type: 'button' });
    const image = Object.assign(new Image(400, 400), { src: `gallery/${file}.svg`, loading: 'lazy', alt: '' });
    button.append(image, Object.assign(document.createElement('strong'), { textContent: name }), Object.assign(document.createElement('span'), { textContent: species }));
    button.addEventListener('click', () => { scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); cut(name); });
    item.append(button);
    return item;
  }));
}).catch(() => { document.querySelector('.forest').hidden = true; });

fromAddress();
