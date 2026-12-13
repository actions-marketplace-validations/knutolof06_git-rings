# Contributing

## Plant a new species

This is the best first pull request here, and it is one line in [src/species.js](src/species.js):

```js
'Haskell': wood('Monkey Puzzle', 'Araucaria araucana', 'Beautiful. Nobody knows how to climb it.', ['#f1ddb4', '#cda872', '#7b5a33', '#4e4a44']),
```

1. **The key** is the language name exactly as GitHub's language bar spells it.
2. **The tree must be real**, and there should be a reason for it: the name, the place it grows, what it is used for, how it behaves.
3. **The sentence** has to be true for the tree, and make anyone who knows the language smile. Keep it under 50 characters, and tease without being mean.
4. **The four colours** are sapwood, heartwood, ring line and bark. Pick them from a photo of the real end grain.

If files on disk should count towards the language, add the extension to `EXTENSIONS` further down.

Look at it before you send it. The wood picker on the website does that, or:

```sh
npx http-server . # then open http://localhost:8080 and pick the language
```

Put a screenshot in the pull request.

## Change how trees grow

| File | What it decides |
| --- | --- |
| `src/sources/` | Where commits come from: `git log` or the GitHub API |
| `src/grow.js` | What the numbers mean: ring widths, droughts, fires, lean |
| `src/report.js` | The sentences on the signs |
| `src/shape.js` | The geometry, as curves around the pith |
| `src/svg.js`, `src/ansi.js` | Drawing that geometry as a picture or as terminal text |
| `src/lettering.js` | The alphabet on the signs |

Two rules keep the project what it is:

- **No dependencies.** `npx git-rings` should start at once, and the website has no build step.
- **Every mark means something.** If a detail in the wood would suggest a fact about the repo, it has to come from the data.

Run `npm test` before you open a pull request. `npm run gallery` redraws the gallery from live GitHub data; set `GITHUB_TOKEN` first.
