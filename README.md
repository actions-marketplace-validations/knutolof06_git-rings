<h1 align="center">git-rings</h1>
<p align="center"><b>Cut your repo open. Count the rings.</b></p>

<p align="center">
  <img src="gallery/expressjs-express-sign.svg" width="860" alt="The tree rings of expressjs/express: 17 years old, 71 rings, burnt three times, leaning towards one contributor">
</p>

A tree keeps its history in its wood: wide rings for good years, thin ones for drought, black scars for fire. So does your repo. git-rings reads the commits and shows you the cut.

```sh
npx git-rings
```

Run it inside any repo. No install, no dependencies, and nothing leaves your machine. For someone else's repo, name it (`npx git-rings rust-lang/rust`) or use the [website](https://knutolof06.github.io/git-rings/).

<p align="center">
  <img src=".github/terminal.png" width="760" alt="git-rings in a terminal: a pixelated cross-section next to its age, species and worst fire">
</p>

## The forest

<table>
  <tr>
    <td align="center"><img src="gallery/rust-lang-rust.svg" width="190" alt=""><br><b>rust</b><br>Coast Redwood</td>
    <td align="center"><img src="gallery/elixir-lang-elixir.svg" width="190" alt=""><br><b>elixir</b><br>Purpleheart</td>
    <td align="center"><img src="gallery/torvalds-linux.svg" width="190" alt=""><br><b>linux</b><br>English Oak</td>
    <td align="center"><img src="gallery/rails-rails.svg" width="190" alt=""><br><b>rails</b><br>Bloodwood</td>
  </tr>
  <tr>
    <td align="center"><img src="gallery/python-cpython.svg" width="190" alt=""><br><b>cpython</b><br>Snakewood</td>
    <td align="center"><img src="gallery/openclaw-openclaw.svg" width="190" alt=""><br><b>openclaw</b><br>Blue Mahoe, one year old</td>
    <td align="center"><img src="gallery/laravel-laravel.svg" width="190" alt=""><br><b>laravel</b><br>Baobab, lost 96% of its code in 2013</td>
    <td align="center"><img src="gallery/atom-atom.svg" width="190" alt=""><br><b>atom</b><br>Black Locust, dead since 2022</td>
  </tr>
</table>

## How to read one

| In the wood | In the repo |
| --- | --- |
| One ring | A week, month, quarter or year, depending on the repo's age |
| Wide ring | Many commits, compared with this repo's own normal |
| Thin dark rings | Drought: at least 88% fewer commits than usual |
| Burn | Fire: the code shrank by 12% or more within one ring. Later rings heal over it. Repos under 1,000 lines are too green to burn |
| Pith off centre | One person made most of the commits. Trees pushed from one side lean too |
| Thick bark | Many contributors |
| Cracks | No commits for half a year or more. Dead wood dries and splits |
| Species | The main language. Python is Snakewood, Rust is Redwood, C is Oak, [and so on](src/species.js) |

The same repo always grows the same tree. Bots do not grow wood, so their commits are left out, and no contributor is ever named in the picture.

## Put it in your README

Save this as `.github/workflows/rings.yml`:

```yaml
name: Tree rings
on:
  schedule: [{ cron: '0 6 * * 1' }]
  workflow_dispatch:
permissions:
  contents: write
jobs:
  grow:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: knutolof06/git-rings@v0
```

Run it once from the Actions tab, then add the picture:

```md
[![The tree rings of this repo](.github/rings.svg)](https://github.com/knutolof06/git-rings)
```

It only commits when the tree has changed. Set `style: slice` for the wood alone on a transparent background, `output` for another path, or `commit: false` to handle the file yourself.

## Options

```
npx git-rings [folder | owner/name] [options]

  -o, --output <file.svg>   save the picture
  -s, --style <style>       sign (default) or slice: only the wood, no background
  -u, --unit <unit>         one ring per week, month, quarter or year
      --name <name>         name on the sign
      --still               no growing animation in the SVG
      --json                print the measurements instead
```

As a library:

```js
import { grow, slice } from 'git-rings';

const tree = grow({
  name: 'my/repo',
  language: 'Go',
  samples: [{ t: Date.UTC(2026, 0, 5), commits: 12, added: 900, deleted: 40 }],
  authors: [{ commits: 12 }],
});
const svg = slice(tree);
```

`git-rings/git` and `git-rings/github` export `fromGit(folder)` and `fromGitHub('owner/name')`, which collect that history for you.

## What it cannot see

Reading a local clone gives the full picture. `owner/name` uses GitHub's statistics API instead of cloning, and that API has limits: it counts the commits of the 100 most active people, and it gives no line counts for repos with more than 10,000 commits, so those never show fires. Without a `GITHUB_TOKEN` you get about a dozen repos an hour.

## Your language has no wood yet?

Then it grows as an Unidentified Pine. Pick a real tree with a good reason behind it and add one line to [src/species.js](src/species.js). [How to choose one](CONTRIBUTING.md).

## This repo

Still a sapling. The Action redraws it every week.

<img src=".github/rings.svg" width="640" alt="The tree rings of git-rings itself">

## License

[MIT](LICENSE)
