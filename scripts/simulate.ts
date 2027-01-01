// Plays a batch of games with the computer in every seat and writes a report.
//   npm run simulate -- --games 200 --size large --shape islands --seed a --turns 250 --out simulation
// Leave out the size or shape to go through all of them.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { content } from '../src/rules/content/index.ts';
import type { MapShape, MapSize } from '../src/rules/content/index.ts';
import type { Setup } from '../src/rules/state.ts';
import { planGames } from '../src/sim/plan.ts';
import { playGame } from '../src/sim/play.ts';
import type { GameRecord } from '../src/sim/play.ts';
import { report } from '../src/sim/report.ts';

interface Job {
  setup: Setup;
  turns: number;
}

if (isMainThread) await main();
else parentPort!.on('message', ({ setup, turns }: Job) => parentPort!.postMessage(playGame(setup, turns)));

async function main() {
  const { values } = parseArgs({
    options: {
      games: { type: 'string', default: '200' },
      size: { type: 'string', default: 'all' },
      shape: { type: 'string', default: 'all' },
      seed: { type: 'string', default: 'sim' },
      turns: { type: 'string', default: '250' },
      out: { type: 'string', default: 'simulation' },
    },
  });
  const whole = (name: 'games' | 'turns') => {
    const n = Number(values[name]);
    if (!Number.isInteger(n) || n < 1) stop(`--${name} needs a whole number above 0`);
    return n;
  };
  const among = (name: 'size' | 'shape', known: object) => {
    if (values[name] === 'all') return undefined;
    if (!(values[name] in known)) stop(`--${name} is one of all, ${Object.keys(known).join(', ')}`);
    return values[name];
  };
  const turns = whole('turns');
  const setups = planGames({
    games: whole('games'), seed: values.seed,
    size: among('size', content.map.sizes) as MapSize | undefined, shape: among('shape', content.map.shapes) as MapShape | undefined,
  });
  const games = await playAll(setups, turns);
  const page = report(games, turns);
  mkdirSync(values.out, { recursive: true });
  writeFileSync(join(values.out, 'report.md'), page);
  writeFileSync(join(values.out, 'games.json'), JSON.stringify(games));
  // Shows the report on the page of the run.
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, page);
  console.log(`Wrote ${join(values.out, 'report.md')} and ${join(values.out, 'games.json')}`);
  if (games.some(({ ending }) => ending === 'broken')) process.exitCode = 1;
}

function stop(reason: string): never {
  console.error(reason);
  process.exit(1);
}

/** Plays every game, several at a time, and keeps them in order. */
function playAll(setups: Setup[], turns: number): Promise<GameRecord[]> {
  return new Promise((resolve, reject) => {
    const games: GameRecord[] = [];
    let [begun, done] = [0, 0];
    for (let i = 0; i < Math.min(availableParallelism(), setups.length); i++) {
      const worker = new Worker(new URL(import.meta.url));
      let playing = 0;
      const next = () => {
        if (begun >= setups.length) return void worker.terminate();
        playing = begun++;
        worker.postMessage({ setup: setups[playing], turns } satisfies Job);
      };
      worker.on('error', reject);
      worker.on('message', (game: GameRecord) => {
        games[playing] = game;
        done++;
        if (done % 20 === 0) console.log(`${done} of ${setups.length} games played`);
        if (done === setups.length) resolve(games);
        next();
      });
      next();
    }
  });
}
