import { describe, expect, it } from 'vitest';
import { playRivals } from '../src/players/rivals.ts';
import { buildable, buildSlots, costOf, storeSize, turnsLeft } from '../src/rules/cities/build.ts';
import { feed, foodBox, pantrySize, turnsToGrow } from '../src/rules/cities/growth.ts';
import { cityYield, tileYield, workedTiles } from '../src/rules/cities/yields.ts';
import { applyCommand } from '../src/rules/commands.ts';
import type { Command, GameEvent } from '../src/rules/commands.ts';
import { content } from '../src/rules/content/index.ts';
import { distance } from '../src/rules/map/hex.ts';
import { defaultSetup, newGame } from '../src/rules/new-game.ts';
import { playerView } from '../src/rules/sight.ts';
import type { City, GameState, Item } from '../src/rules/state.ts';
import { reachable } from '../src/rules/units/movement.ts';
import { workerLevel } from '../src/rules/units/workers.ts';
import { city, drawn, gameOn, knowing, unit } from './drawn.ts';

const field = () => drawn('ggggggggg', 'ggggggggg', 'ggggggggg', 'ggggggggg', 'ggggggggg');
const at = (row: number, column: number) => row * 9 + column;
const HOME = at(2, 4);
/** Two realms that know nothing yet. */
const PLAIN = { contested: {}, research: [knowing(), knowing()] };
const home = (changes: Partial<City> = {}): City => ({ ...city(HOME), ...changes });

function play(state: GameState, ...commands: Command[]): { state: GameState; events: GameEvent[] } {
  let events: GameEvent[] = [];
  for (const command of commands) {
    const result = applyCommand(state, 0, command);
    if (!result.ok) throw new Error(result.reason);
    ({ state, events } = result);
  }
  return { state, events };
}
const refusal = (state: GameState, command: Command) => {
  const result = applyCommand(state, 0, command);
  return result.ok ? null : result.reason;
};
/** Ends the turn, lets the other civ pass, and gives the events of our own turn. */
function endTurn(state: GameState) {
  const { state: mid, events } = play(state, { type: 'end-turn' });
  return { state: playRivals(mid, 0).state, events };
}
const made = (state: GameState, which = state.cities[0]) => cityYield(state, which, workedTiles(state, which.civ).get(which.id)!);
const UNIT = (id: string): Item => ({ kind: 'unit', id });
const BUILDING = (id: string): Item => ({ kind: 'building', id });

describe('worked tiles', () => {
  it('works the city tile for free, plus one tile per citizen', () => {
    for (const size of [1, 2, 5]) {
      const state = gameOn(field(), [], [home({ size })]);
      expect(workedTiles(state, 0).get(state.cities[0].id)).toHaveLength(size);
      expect(made(state)).toEqual({ food: 2 + 2 * size, wood: 2, ore: 2 });
    }
  });

  it('feeds the city first, then favours what it is told to', () => {
    const map = field();
    map.terrain[HOME - 1] = 'forest';
    map.terrain[HOME + 1] = 'hills';
    const wood = gameOn(map, [], [home({ focus: 'wood', size: 1 })]);
    expect(workedTiles(wood, 0).get(wood.cities[0].id)).toEqual([HOME - 1]);
    const ore = gameOn(map, [], [home({ focus: 'ore', size: 1 })]);
    expect(workedTiles(ore, 0).get(ore.cities[0].id)).toEqual([HOME + 1]);
    const food = gameOn(map, [], [home({ focus: 'food', size: 1 })]);
    expect(made(food).food).toBe(4);
  });

  it('puts a citizen on the tile the player picks, and lets it go again', () => {
    const map = field();
    map.terrain[HOME - 1] = 'forest';
    const start = gameOn(map, [], [home()]);
    const id = start.cities[0].id;
    const pinned = play(start, { type: 'pin', city: id, tile: HOME - 1 }).state;
    expect(workedTiles(pinned, 0).get(id)).toEqual([HOME - 1]);
    const moved = play(pinned, { type: 'pin', city: id, tile: HOME + 1 }).state;
    expect(workedTiles(moved, 0).get(id)).toEqual([HOME + 1]);
    expect(play(moved, { type: 'pin', city: id, tile: HOME + 1 }).state.cities[0].pins).toEqual([]);
    expect(refusal(start, { type: 'pin', city: id, tile: at(2, 8) })).toMatch(/cannot work/);
  });

  it('hands a shared tile to whichever city asked last, as often as the player likes', () => {
    const [east, west] = [{ ...city(HOME + 3), size: 2 }, home({ size: 2 })];
    let state = gameOn(field(), [], [west, east]);
    const shared = HOME + 1;
    for (const taker of [east, west, east]) {
      state = play(state, { type: 'pin', city: taker.id, tile: shared }).state;
      const worked = workedTiles(state, 0);
      for (const { id } of [east, west]) expect(worked.get(id)!.includes(shared)).toBe(id === taker.id);
    }
  });

  it('never works one tile for two cities', () => {
    const cities = [home({ size: 8 }), { ...city(HOME + 3), size: 8 }];
    const worked = [...workedTiles(gameOn(field(), [], cities), 0).values()].flat();
    expect(new Set(worked).size).toBe(worked.length);
    expect(worked).not.toContain(HOME);
  });
});

describe('growth', () => {
  it('needs 10 food for size 2 and 5 more each size, and gets steeper', () => {
    expect([1, 2, 3, 8].map((size) => foodBox(home({ size })))).toEqual([10, 15, 20, 45]);
    const step = (size: number) => foodBox(home({ size: size + 1 })) - foodBox(home({ size }));
    expect(step(12)).toBeGreaterThan(step(9));
    expect(step(9)).toBeGreaterThan(5);
  });

  it('grows when the box fills, on the turn it said it would', () => {
    let state = gameOn(field(), [], [home()]);
    const turns = turnsToGrow(state.cities[0], made(state).food - 2)!;
    for (let i = 1; i < turns; i++) state = endTurn(state).state;
    expect(state.cities[0].size).toBe(1);
    const { state: grown, events } = endTurn(state);
    expect(grown.cities[0].size).toBe(2);
    expect(events).toContainEqual({ type: 'resized', civ: 0, city: state.cities[0].id, size: 2, grew: true });
  });

  it('stops at size 8', () => {
    const big = home({ size: 8, food: 44 });
    expect(feed(PLAIN, big, 40)).toBe(0);
    expect(big).toMatchObject({ size: 8, food: 45 });
  });

  it('uses up the box when food runs short, then shrinks, but never below 1', () => {
    const hungry = home({ size: 3, food: 5 });
    expect(feed(PLAIN, hungry, 2)).toBe(0);
    expect(hungry.food).toBe(1);
    expect(feed(PLAIN, hungry, 2)).toBe(-1);
    expect(hungry).toMatchObject({ size: 2, food: 0 });
    expect(feed(PLAIN, home(), 0)).toBe(0);
  });

  it('gives a Granary its three perks', () => {
    const plain = home({ size: 5 });
    const stocked = { ...plain, buildings: ['granary'] };
    expect(foodBox(stocked)).toBe(Math.ceil(foodBox(plain) * 0.75));
    expect(pantrySize(PLAIN, plain)).toBe(0);
    expect(pantrySize(PLAIN, stocked)).toBe(Math.floor(foodBox(plain) / 4));
    expect(made(gameOn(field(), [], [stocked])).food).toBe(Math.floor(made(gameOn(field(), [], [plain])).food * 1.2));
  });

  it('fills the pantry with what the box has no room for, and eats from it first', () => {
    const stocked = home({ buildings: ['granary'], food: 7 });
    expect(feed(PLAIN, stocked, 5)).toBe(1);
    expect(stocked).toMatchObject({ size: 2, food: 0, pantry: 2 });
    expect(feed(PLAIN, stocked, 3)).toBe(0);
    expect(stocked).toMatchObject({ size: 2, food: 0, pantry: 1 });
  });
});

describe('building', () => {
  it('opens a slot at sizes 1, 5, 7, 15 and 25', () => {
    expect([1, 4, 5, 6, 7, 15, 25, 40].map((size) => buildSlots(home({ size })))).toEqual([1, 1, 2, 2, 3, 4, 5, 5]);
  });

  it('pays both parts of a cost and delivers the unit, when it said it would', () => {
    let state = gameOn(field(), [], [home({ wood: 2 })]);
    state = play(state, { type: 'build', city: state.cities[0].id, item: UNIT('warriors') }).state;
    const [turns] = turnsLeft(state, state.cities[0], made(state));
    for (let i = 1; i < turns!; i++) state = endTurn(state).state;
    expect(state.units).toEqual([]);
    const done = endTurn(state);
    expect(done.state.units).toMatchObject([{ type: 'warriors', civ: 0, tile: HOME, movesLeft: 1 }]);
    expect(done.state.units[0].fresh).toBe(true);
    expect(endTurn(done.state).state.units[0].fresh).toBeUndefined();
    expect(done.state.cities[0].projects).toEqual([]);
    expect(done.events).toContainEqual({ type: 'built', civ: 0, city: state.cities[0].id, item: UNIT('warriors') });
  });

  it('works on as many projects at once as it has slots, each up to a limit', () => {
    let state = gameOn(field(), [], [home({ size: 5, wood: 45 })]);
    state.research[0] = knowing('pottery');
    const id = state.cities[0].id;
    for (const item of ['palisade', 'granary', 'workshop']) state = play(state, { type: 'build', city: id, item: BUILDING(item) }).state;
    const [first, second, third] = endTurn(state).state.cities[0].projects;
    expect([first.wood, second.wood, third.wood]).toEqual([10, 10, 0]);
  });

  it('takes a citizen for settlers, and waits until there is one to spare', () => {
    let state = gameOn(field(), [], [home({ wood: 30 })]);
    const id = state.cities[0].id;
    state = play(state, { type: 'build', city: id, item: UNIT('settlers') }).state;
    for (let i = 0; i < 3; i++) state = endTurn(state).state;
    expect(state.units).toEqual([]);
    for (let i = 0; i < 8 && !state.units.length; i++) state = endTurn(state).state;
    expect(state.units).toMatchObject([{ type: 'settlers' }]);
    expect(state.cities[0].size).toBe(1);
  });

  it('launches ships onto the water, and only from the coast', () => {
    const inland = gameOn(field(), [], [home()]);
    expect(refusal(inland, { type: 'build', city: inland.cities[0].id, item: UNIT('galley') })).toMatch(/cannot build/);
    expect(refusal(inland, { type: 'build', city: inland.cities[0].id, item: BUILDING('harbour') })).toMatch(/cannot build/);
    const map = field();
    map.terrain[HOME + 1] = 'shallows';
    const port = home({ buildings: ['harbour'] });
    let state = gameOn(map, [], [port]);
    expect(refusal(state, { type: 'build', city: port.id, item: UNIT('galley') })).toMatch(/cannot build/);
    state.research[0] = knowing('seafaring');
    state = play(state, { type: 'build', city: port.id, item: UNIT('galley') }).state;
    state.cities[0].projects[0] = { ...state.cities[0].projects[0], ...costOf(state, 0, UNIT('galley')) };
    expect(endTurn(state).state.units).toMatchObject([{ type: 'galley', tile: HOME + 1 }]);
    const pinned = play(state, { type: 'pin', city: port.id, tile: HOME + 1 }).state;
    expect(made(pinned).food).toBe(4);
  });

  it('allows one Palace, one of each building, and nothing that waits for a tech', () => {
    const cities = [home({ buildings: ['palace', 'granary'] }), city(HOME + 3)];
    const state = gameOn(field(), [], cities);
    expect(refusal(state, { type: 'build', city: cities[1].id, item: BUILDING('granary') })).toMatch(/cannot build/);
    state.research[0] = knowing('pottery');
    expect(refusal(state, { type: 'build', city: cities[1].id, item: BUILDING('palace') })).toMatch(/Only one/);
    expect(refusal(state, { type: 'build', city: cities[0].id, item: BUILDING('granary') })).toMatch(/cannot build/);
    expect(refusal(state, { type: 'build', city: cities[0].id, item: UNIT('spearmen') })).toMatch(/cannot build/);
    const once = play(state, { type: 'build', city: cities[1].id, item: BUILDING('granary') }).state;
    expect(refusal(once, { type: 'build', city: cities[1].id, item: BUILDING('granary') })).toMatch(/Already/);
  });

  it('gives back what was spent on something cancelled, and can put another first', () => {
    let state = gameOn(field(), [], [home({ wood: 10 })]);
    const id = state.cities[0].id;
    state = play(state, { type: 'build', city: id, item: BUILDING('palisade') }, { type: 'build', city: id, item: UNIT('scout') }).state;
    state = endTurn(state).state;
    const { wood, projects } = state.cities[0];
    expect(projects[0].wood).toBeGreaterThan(0);
    expect(play(state, { type: 'cancel-build', city: id, index: 0 }).state.cities[0].wood).toBe(wood + projects[0].wood);
    expect(play(state, { type: 'build-first', city: id, index: 1 }).state.cities[0].projects.map((p) => p.id)).toEqual(['scout', 'palisade']);
  });

  it('stores no more than it has room for', () => {
    let state = gameOn(field(), [], [home({ size: 8, wood: 69 })]);
    for (let i = 0; i < 4; i++) state = endTurn(state).state;
    expect(state.cities[0].wood).toBe(storeSize(state.cities[0]));
  });

  it('keeps every order for a city to its owner', () => {
    const state = gameOn(field(), [], [home({ civ: 1 })]);
    expect(refusal(state, { type: 'focus', city: state.cities[0].id, focus: 'food' })).toMatch(/not yours/);
    const secret = playerView(gameOn(field(), [unit('scout', HOME + 2)], [home(), { ...city(HOME + 3, 1), wood: 9, buildings: ['granary'] }]), 0);
    expect(secret.cities[1]).toMatchObject({ wood: 0, buildings: [] });
  });
});

describe('workers', () => {
  const crew = (tile: number, experience = 0) => ({ ...unit('workers', tile), experience });
  const improve = (state: GameState, improvement: string, i = 0): Command => ({ type: 'improve', unit: state.units[i].id, improvement });

  it('builds a farm in its time, and the tile gives more', () => {
    let state = gameOn(field(), [crew(HOME + 1)], [home()]);
    state = play(state, improve(state, 'farm')).state;
    for (let i = 0; i < 3; i++) state = endTurn(state).state;
    expect(state.works[HOME + 1].improvement).toBeUndefined();
    const { state: after, events } = endTurn(state);
    expect(after.works[HOME + 1]).toEqual({ improvement: 'farm' });
    expect(events).toContainEqual({ type: 'improved', civ: 0, tile: HOME + 1, improvement: 'farm', levelled: false });
    expect(after.units[0]).toMatchObject({ experience: 1, movesLeft: 1 });
    expect(after.units[0].job).toBeUndefined();
    expect(tileYield(after, HOME + 1).food).toBe(3);
    const staying = play(after, { type: 'stay', unit: after.units[0].id }).state;
    expect(tileYield(staying, HOME + 1).food).toBe(4);
  });

  it('works faster in pairs, and faster with experience', () => {
    let pair = gameOn(field(), [crew(HOME + 1), crew(HOME + 1)], [home()]);
    pair = play(pair, improve(pair, 'farm'), improve(pair, 'farm', 1)).state;
    pair = endTurn(endTurn(pair).state).state;
    expect(pair.works[HOME + 1]).toEqual({ improvement: 'farm' });
    expect(pair.units.map((u) => u.experience)).toEqual([1, 1]);
    let veteran = gameOn(field(), [crew(HOME + 1, 8)], [home()]);
    expect(workerLevel(veteran.units[0])).toBe(3);
    veteran = play(veteran, improve(veteran, 'farm')).state;
    for (let i = 0; i < 3; i++) veteran = endTurn(veteran).state;
    expect(veteran.works[HOME + 1]).toEqual({ improvement: 'farm' });
  });

  it('leaves unfinished work on the tile when called away', () => {
    let state = gameOn(field(), [crew(HOME + 1)], [home()]);
    state = endTurn(play(state, improve(state, 'farm')).state).state;
    state = play(state, { type: 'move', unit: state.units[0].id, to: HOME + 2 }).state;
    expect(state.units[0].job).toBeUndefined();
    expect(endTurn(state).state.works[HOME + 1]).toEqual({ begun: { farm: 1 } });
  });

  it('refuses the wrong land, the wrong unit and foreign ground', () => {
    const map = field();
    map.terrain[at(2, 5)] = 'hills';
    const state = gameOn(map, [crew(at(2, 5)), crew(HOME), unit('scout', at(2, 3)), crew(at(0, 0))], [home(), city(at(0, 1), 1)]);
    expect(refusal(state, improve(state, 'farm'))).toMatch(/cannot go on hills/);
    expect(refusal(state, improve(state, 'mine'))).toBeNull();
    expect(refusal(state, improve(state, 'road', 1))).toMatch(/already fills/);
    expect(refusal(state, improve(state, 'road', 2))).toMatch(/Scout cannot/);
    expect(refusal(state, improve(state, 'road', 3))).toMatch(/another realm/);
  });

  it('makes roads that halve a move over any terrain or river', () => {
    const map = drawn('fffffffff', 'fffffffff', 'fffffffff', 'fffffffff', 'fffffffff');
    map.riverEdges[HOME] = 1;
    map.riverEdges[HOME + 1] = 1 << 3;
    const walker = unit('warriors', HOME);
    const state = gameOn(map, [walker]);
    const steps = (road: number[]) => reachable({ ...state, works: Object.fromEntries(road.map((t) => [t, { road: true }])) }, walker);
    expect(steps([]).has(HOME + 2)).toBe(false);
    const by = steps([HOME, HOME + 1, HOME + 2]);
    expect([by.get(HOME + 1), by.get(HOME + 2)]).toEqual([0.5, 0]);
  });
});

describe('a longer game', () => {
  // Plays a whole game with a crowd of units, so it gets longer than the usual 5 seconds on a busy machine.
  it('runs until somebody wins with every city inside its limits, and rivals that grow', () => {
    let state = newGame(defaultSetup('Punt', 'small'));
    for (let turn = 0; turn < 200 && !state.outcome; turn++) {
      const view = playerView(state, 0);
      for (const mover of view.units.filter((u) => u.civ === 0 && u.movesLeft > 0 && !u.job)) {
        const tries: Command[] = [
          { type: 'found-city', unit: mover.id },
          ...content.improvements.map(({ id }): Command => ({ type: 'improve', unit: mover.id, improvement: id })),
        ];
        const next = tries.map((command) => applyCommand(state, 0, command)).find((r) => r.ok);
        if (next?.ok) state = next.state;
        else {
          const tiles = [...reachable(playerView(state, 0), mover).keys()].sort((a, b) => a - b);
          if (tiles.length) state = play(state, { type: 'move', unit: mover.id, to: tiles[(turn * 7 + mover.id) % tiles.length] }).state;
        }
      }
      for (const own of state.cities.filter((c) => c.civ === 0 && !c.projects.length)) {
        const items = buildable(state, own);
        const result = applyCommand(state, 0, { type: 'build', city: own.id, item: turn % 3 ? items[(turn + own.id) % items.length] : UNIT('settlers') });
        if (result.ok) state = result.state;
      }
      state = endTurn(state).state;
      for (const c of state.cities) {
        expect(c.size).toBeGreaterThanOrEqual(1);
        expect(c.size).toBeLessThanOrEqual(8);
        expect(Math.min(c.food, c.pantry, c.wood, c.ore)).toBeGreaterThanOrEqual(0);
        expect(Math.max(c.wood, c.ore)).toBeLessThanOrEqual(storeSize(c));
      }
    }
    expect(state.outcome?.winner).toBeGreaterThan(0);
    const mine = state.cities.filter((c) => c.civ === 0);
    expect(mine.length).toBeGreaterThan(1);
    expect(Object.keys(state.works).length).toBeGreaterThan(5);
    for (const a of state.cities) for (const b of state.cities) if (a !== b) expect(distance(state.map, a.tile, b.tile)).toBeGreaterThanOrEqual(3);
    for (const { id } of state.civs) expect(Math.max(...state.cities.filter((c) => c.civ === id).map((c) => c.size))).toBeGreaterThan(3);
    let replay = newGame(state.setup);
    for (const { civ, command } of state.history) {
      const result = applyCommand(replay, civ, command);
      if (!result.ok) throw new Error(result.reason);
      replay = result.state;
    }
    expect(replay).toEqual(state);
  }, 20_000);
});
