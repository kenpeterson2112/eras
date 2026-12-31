# Eras

A turn-based empire game for the browser, built in stages. Play it at
https://kenpeterson2112.github.io/eras/

## How it fits together

| Folder | What lives there |
| --- | --- |
| `data/` | Every number and list you might want to tune |
| `src/rules/` | The game itself, with no screen code |
| `src/players/` | Computer rivals, who send the same commands a person does |
| `src/sim/` | Whole games played by the computer, and the report on them |
| `src/saves/` | Saving and loading, in the browser's own storage |
| `src/world/` | The 3D world, drawn from what the player can see |
| `src/screens/` | React screens |
| `tests/` | Rule checks |
| `docs/` | The design decisions as a checklist, and the rivals' styles of play |

The rules never import anything from the world or the screens. `tests/boundaries.test.ts` checks that
on every change, and the rules are also compiled with no browser types.

Everything a player does is a command (`src/rules/commands.ts`). The rules check it and hand back the
next state of the game, so the same setup and commands always replay to the same game.

The game saves after every command and keeps the start of the last five turns. When `GameState` changes
shape, raise `SAVE_VERSION` in `src/saves/format.ts` and add an upgrade step there.

## Changing a number

Open a file in `data/` on GitHub, press the pencil button, change the number and commit.
The live game updates a few minutes later. A typo stops the build, names the file and
line, and leaves the live game as it was.

## Checking the balance

On GitHub open **Actions > Simulate games > Run workflow**. The computer plays every seat, and the page of the run
shows a report with the warnings at the top. Each game it lists has a link that plays the same game on the map.

On your own computer, `npm run simulate -- --games 200` writes the same report to `simulation/report.md`.
Changes in `data/` count at once, so change a number, run it again and compare.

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
