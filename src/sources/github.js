// GitHub's statistics API -> History. Works in the browser and in Node.
// Nothing is cloned: GitHub already keeps weekly totals for every public repo.

const API = 'https://api.github.com';
const WEEK = 7 * 864e5;
const isBot = (author) => author?.type === 'Bot' || /\[bot\]$/.test(author?.login ?? '');
const limit = (text) => Object.assign(new Error(text), { limit: true });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// Accepts owner/name, or any address that points into a repo on GitHub.
export function parseSlug(input) {
  const [, host, rest] = String(input).trim().match(/^((?:https?:\/\/)?(?:www\.)?github\.com\/|(?:ssh:\/\/)?git@github\.com[:/])?(.*)$/is);
  const match = (host ? rest.replace(/^([^/]+\/[^/?#]+)[/?#].*$/s, '$1') : rest)
    .match(/^([a-z\d][a-z\d-]{0,38})\/([\w.-]{1,100}?)(?:\.git)?$/i);
  return match && !/^\.+$/.test(match[2]) ? `${match[1]}/${match[2]}` : null;
}

export async function fromGitHub(input, { token, fetch: get = fetch, onWait = () => {}, pause = 2500 } = {}) {
  const slug = parseSlug(input);
  if (!slug) throw new Error(`"${input}" is not a repo. Write it as owner/name.`);
  const headers = { accept: 'application/vnd.github+json', ...(token && { authorization: `Bearer ${token}` }) };

  async function call(path) {
    // The first request for a repo makes GitHub compute its statistics: it
    // answers 202 until they are ready.
    for (let attempt = 0; attempt < 12; attempt++) {
      const response = await get(`${API}/repos/${slug}${path}`, { headers });
      if (response.status === 202) { onWait(attempt); await wait(pause); continue; }
      if (response.status === 204) throw new Error(`${slug} is still a seed: no commits yet.`);
      if (response.ok) return response;
      if (response.status === 404) throw new Error(`No public repo called ${slug}.`);
      const { headers: seen } = response;
      if (response.status === 429 || (response.status === 403 && (seen.has('retry-after') || seen.get('x-ratelimit-remaining') === '0'))) {
        if (seen.get('x-ratelimit-remaining') !== '0') throw limit('GitHub asks to slow down. Try again in a minute.');
        const reset = Number(seen.get('x-ratelimit-reset'));
        throw limit(`GitHub allows 60 anonymous requests an hour and they are used up. Try again ${reset ? `after ${new Date(reset * 1000).toTimeString().slice(0, 5)}` : 'later'}.`);
      }
      throw Object.assign(new Error(`GitHub answered ${response.status} for ${slug}.`), { status: response.status });
    }
    throw new Error(`GitHub is still counting the commits of ${slug}. Try again in a minute.`);
  }

  const repo = await (await call('')).json();
  const people = await (await call('/stats/contributors')).json();
  if (!Array.isArray(people) || !people.length) throw new Error(`GitHub has no statistics for ${repo.full_name}.`);

  // The rest only adds detail, so the tree still grows without it. Weekly line
  // counts stop at 10,000 commits, and `people` at 100, so then we ask for totals.
  const optional = (error) => { if (error.limit) throw error; return null; };
  const count = (path) => (people.length < 100 ? null : call(path)
    .then((r) => Number(r.headers.get('link')?.match(/[?&]page=(\d+)>; rel="last"/)?.[1])).catch(optional));
  const [lines, listed, commits] = await Promise.all([
    call('/stats/code_frequency').then((r) => r.json()).catch(optional),
    count('/contributors?per_page=1&anon=true'),
    count('/commits?per_page=1'),
  ]);

  const weeks = new Map();
  const week = (t) => weeks.get(t) ?? weeks.set(t, { t, commits: 0, added: 0, deleted: 0 }).get(t);
  const authors = [];
  for (const person of people) {
    if (isBot(person.author)) continue;
    authors.push({ commits: person.total });
    for (const { w, c } of person.weeks) if (c) week(w * 1000).commits += c;
  }
  if (Array.isArray(lines)) {
    for (const [w, added, deleted] of lines) if (added || deleted) Object.assign(week(w * 1000), { added, deleted: Math.abs(deleted) });
  }

  const contributors = listed || authors.length;

  return {
    name: repo.full_name,
    language: repo.language ?? 'Markdown',
    now: Date.now(),
    // A week is stamped with its first day; the middle is the fairer guess.
    samples: [...weeks.values()].map((s) => ({ ...s, t: Math.min(s.t + WEEK / 2, Date.now()) })),
    authors,
    commits: commits || undefined,
    contributors,
    more: contributors === 500, // GitHub stops counting there for the very largest repos
  };
}
