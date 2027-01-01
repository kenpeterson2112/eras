import { describe, expect, it } from 'vitest';
import { styleOf } from '../src/players/style.ts';
import { content } from '../src/rules/content/index.ts';
import { defaultSetup } from '../src/rules/new-game.ts';
import { watchedSetup, watchLink } from '../src/sim/link.ts';
import { planGames } from '../src/sim/plan.ts';
import { playGame } from '../src/sim/play.ts';
import type { GameRecord } from '../src/sim/play.ts';
import { median, report, winRate } from '../src/sim/report.ts';

describe('styles of play', () => {
  it('cover the four faces and the four corners between neighbours', () => {
    expect(content.archetypes.filter(({ faces }) => faces.length === 1)).toHaveLength(4);
    expect(new Set(content.archetypes.map(({ faces }) => [...faces].sort().join())).size).toBe(8);
  });

  it('are dealt from the seed, a different one to each civ', () => {
    const dealt = (seed: string) => [0, 1, 2, 3, 4].map((civ) => styleOf({ seed }, civ).id);
    expect(dealt('Punt')).toEqual(dealt('Punt'));
    expect(new Set(dealt('Punt')).size).toBe(5);
    expect(new Set(Array.from({ length: 40 }, (_, i) => dealt(String(i))[0])).size).toBe(8);
  });
});

describe('a simulated game', () => {
  const setup = defaultSetup('Punt', 'small');
  const game = playGame(setup, 200);

  it('is played to the end by the computer, the same way each time', () => {
    expect(game.ending).toBe('finished');
    expect(game.civs.filter(({ won }) => won)).toHaveLength(1);
    expect(playGame(setup, 200)).toEqual(game);
  }, 20_000);

  it('has every rival settle, build, research and work the land', () => {
    for (const civ of game.civs) {
      expect(civ.cities.length).toBeGreaterThan(2);
      expect(civ.techs.length).toBeGreaterThan(8);
      expect(civ.made.workshop).toBeGreaterThan(0);
      expect(civ.made.workers).toBeGreaterThan(0);
    }
    const winner = game.civs.find(({ won }) => won)!;
    expect(winner.leftEra).toEqual({ ancient: game.turns });
  });

  it('is called stalled when it runs out of turns', () => {
    const { ending, turns } = playGame(setup, 10);
    expect({ ending, turns }).toEqual({ ending: 'stalled', turns: 10 });
  });

  it('can be watched again from its address', () => {
    expect(watchedSetup(new URL(watchLink(setup)).search)).toEqual(setup);
    expect(watchedSetup('')).toBeUndefined();
    expect(watchedSetup('?watch=1&size=huge&shape=islands&leader=qin')).toBeUndefined();
  });

  it('is told of in the report, with what went wrong at the top', () => {
    const page = report([game], 200);
    expect(page).toContain('1 games: 1 finished, 0 stalled, 0 broken');
    const bad: GameRecord = { ...game, ending: 'broken', error: 'turn 9: two sides share tile 4' };
    expect(report([game, bad, { ...game, ending: 'stalled' }], 200)).toMatch(/Red flags[\s\S]*two sides share tile 4[\s\S]*1 stalled[\s\S]*## Styles/);
  });
});

describe('a batch', () => {
  it('goes through every size, shape and leader', () => {
    const setups = planGames({ games: 45, seed: 'a' });
    expect(new Set(setups.map(({ size, shape }) => `${size} ${shape}`)).size).toBe(9);
    expect(new Set(setups.map(({ seed }) => seed)).size).toBe(45);
    expect(new Set(setups.map(({ leader }) => leader)).size).toBe(content.leaders.length);
    expect(new Set(planGames({ games: 9, size: 'large', seed: 'a' }).map(({ size }) => size))).toEqual(new Set(['large']));
  });

  it('flags a win rate only when it is far from fair and not just luck', () => {
    const [civ] = playGame(defaultSetup('1', 'small'), 1).civs;
    const seats = (wins: number, games: number) => Array.from({ length: games }, (_, i) => ({ civ: { ...civ, won: i < wins }, of: 4 }));
    expect(winRate(seats(25, 100))).toMatchObject({ times: 1, strong: false, weak: false });
    expect(winRate(seats(50, 100))).toMatchObject({ times: 2, strong: true });
    expect(winRate(seats(2, 4))).toMatchObject({ times: 2, strong: false });
    expect(winRate(seats(5, 100))).toMatchObject({ weak: true });
    expect([median([3, 1, 2]), median([4, 1, 2, 3]), median([])]).toEqual([2, 2.5, 0]);
  });
});
