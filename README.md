# Eras

A turn-based empire game for the browser, built in stages. Play it at
https://kenpeterson2112.github.io/eras/

## How it fits together

| Folder | What lives there |
| --- | --- |
| `data/` | Every number and list you might want to tune |
| `src/rules/` | The game itself, with no screen code |
| `src/world/` | The 3D world, drawn from what the player can see |
| `src/screens/` | React screens |
| `tests/` | Rule checks |
| `docs/` | The design decisions as a checklist |

The rules never import anything from the world or the screens. `tests/boundaries.test.ts` checks that
on every change, and the rules are also compiled with no browser types.

## Changing a number

Open a file in `data/` on GitHub, press the pencil button, change the number and commit.
The live game updates a few minutes later. A typo stops the build, names the file and
line, and leaves the live game as it was.

## Working on the code

Needs Node 22.18 or later.

```
npm install
npm run dev      # play it locally
npm test         # rule checks
npm run build    # data check, type check and build
```

Merging to `main` publishes to GitHub Pages. That needs **Settings > Pages > Source** set to
**GitHub Actions** once.
