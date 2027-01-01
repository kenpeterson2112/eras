import { describe, expect, it } from 'vitest';
import { cityYield } from '../src/rules/cities/yields.ts';
import { foodBox } from '../src/rules/cities/growth.ts';
import { attack, defenseOf, targetsOf, winChance } from '../src/rules/combat/battle.ts';
import { applyCommand } from '../src/rules/commands.ts';
import type { Command, GameEvent } from '../src/rules/commands.ts';
import { content, unitType } from '../src/rules/content/index.ts';
import { distance } from '../src/rules/map/hex.ts';
import { defaultSetup, makeWorld, newGame } from '../src/rules/new-game.ts';
import { playerView } from '../src/rules/sight.ts';
import { BARBARIANS } from '../src/rules/state.ts';
import type { GameState, Unit } from '../src/rules/state.ts';
import { reachable, stepsFrom } from '../src/rules/units/movement.ts';
import { nextWaiting } from '../src/rules/units/waiting.ts';
import { playRivals } from '../src/players/rivals.ts';
import { openRecord } from '../src/saves/format.ts';
import { describe as tell } from '../src/screens/words.ts';
import { city, drawn, gameOn, knowing, unit } from './drawn.ts';

const PLAIN = { contested: {}, research: [knowing(), knowing()] };
const field = () => drawn('ggggggggg', 'ggggggggg', 'ggggggggg', 'ggggggggg', 'ggggggggg');
const at = (row: number, column: number) => row * 9 + column;
const foe = (type: string, tile: number, extra: Partial<Unit> = {}): Unit => ({ ...unit(type, tile, BARBARIANS), ...extra });

function play(state: GameState, command: Command, civ = 0): { state: GameState; events: GameEvent[] } {
  const result = applyCommand(state, civ, command);
  if (!result.ok) throw new Error(result.reason);
  return result;
}
const refusal = (state: GameState, command: Command) => {
  const result = applyCommand(state, 0, command);
  return result.ok ? null : result.reason;
};
/** Ends the turn for both civs, so the barbarians have their go. */
const round = (state: GameState) => {
  const mine = play(state, { type: 'end-turn' });
  const theirs = play(mine.state, { type: 'end-turn' }, 1);
  return { state: theirs.state, events: [...mine.events, ...theirs.events] };
};
/** Seeds until something happens, for things that depend on the dice. */
function until<T>(attempt: (rolls: number) => T | undefined): T {
  for (let rolls = 0; rolls < 200; rolls++) {
    const found = attempt(rolls);
    if (found !== undefined) return found;
  }
  throw new Error('It never happened.');
}

describe('odds', () => {
  const odds = (attacker: Unit, defender: Unit, buildings?: string[]) =>
    winChance(gameOn(field(), [attacker, defender], buildings ? [{ ...city(defender.tile), buildings }] : []), attacker, defender);
  const mine = (type: string, extra: Partial<Unit> = {}) => ({ ...unit(type, at(2, 3)), ...extra });
  const dug = { job: 'fortify' };

  it.each([
    ['warriors against warriors', odds(mine('warriors'), foe('warriors', at(2, 4))), 0.5],
    ['fortified warriors', odds(mine('warriors'), foe('warriors', at(2, 4), dug)), 0.27],
    ['fortified warriors behind a Palisade', odds(mine('warriors'), foe('warriors', at(2, 4), dug), ['palisade']), 0.14],
    ['horsemen against warriors', odds(mine('horsemen'), foe('warriors', at(2, 4))), 0.86],
    ['horsemen against archers fortified in a city', odds(mine('horsemen'), foe('archers', at(2, 4), dug), []), 0.5],
    ['horsemen against archers fortified in the open', odds(mine('horsemen'), foe('archers', at(2, 4), dug)), 0.86],
    ['veterans', odds(mine('warriors', { veteran: 1 }), foe('warriors', at(2, 4))), 0.86],
  ])('gives %s the agreed chance', (_, chance, agreed) => expect(chance).toBeCloseTo(agreed, 2));

  it('comes out that way over many battles', () => {
    let won = 0;
    for (let rolls = 0; rolls < 2000; rolls++) {
      const [a, b] = [mine('warriors'), foe('warriors', at(2, 4), dug)];
      attack({ ...gameOn(field(), [a, b]), rolls }, a, b.tile);
      if (a.hitPoints > 0) won++;
    }
    expect(won / 2000).toBeGreaterThan(0.24);
    expect(won / 2000).toBeLessThan(0.3);
  });

  it('doubles spearmen against mounted units only', () => {
    const spears = foe('spearmen', at(2, 4));
    const board = gameOn(field(), [spears]);
    expect(defenseOf(board, spears, mine('horsemen'))).toBe(6);
    expect(defenseOf(board, spears, mine('warriors'))).toBe(3);
  });

  it('ignores a damaged Palisade', () => {
    const guard = unit('warriors', at(2, 4));
    const walls = { ...city(at(2, 4)), buildings: ['palisade'] };
    expect(defenseOf({ ...PLAIN, cities: [walls] }, guard, foe('warriors', 0))).toBe(1.5);
    expect(defenseOf({ ...PLAIN, cities: [{ ...walls, damaged: ['palisade'] }] }, guard, foe('warriors', 0))).toBe(1);
  });
});

describe('attacking', () => {
  it('leaves one side standing, and only the defender of a stack dies', () => {
    const horse = unit('horsemen', at(2, 3));
    const stack = [foe('warriors', at(2, 4)), foe('warriors', at(2, 4), { job: 'fortify' })];
    const { state, events } = until((rolls) => {
      const done = play({ ...gameOn(field(), [horse, ...stack]), rolls }, { type: 'attack', unit: horse.id, tile: at(2, 4) });
      return done.events.some((e) => e.type === 'battle' && e.won) ? done : undefined;
    });
    expect(events).toMatchObject([{ defender: { id: stack[1].id } }]);
    expect(state.units.map((u) => u.id)).toEqual([horse.id, stack[0].id]);
    expect(state.units[0]).toMatchObject({ tile: at(2, 3), movesLeft: 0, experience: 1 });
  });

  it('moves the winner in when the ground is clear, unless it holds a city', () => {
    const horse = unit('horsemen', at(2, 3));
    const wounded = foe('warriors', at(2, 4), { hitPoints: 1 });
    const win = (cities = [] as ReturnType<typeof city>[]) =>
      until((rolls) => {
        const { state } = play({ ...gameOn(field(), [horse, wounded], cities), rolls }, { type: 'attack', unit: horse.id, tile: at(2, 4) });
        return state.units.length === 1 && state.units[0].id === horse.id ? state.units[0].tile : undefined;
      });
    expect(win()).toBe(at(2, 4));
    expect(win([city(at(2, 3))])).toBe(at(2, 3));
  });

  it('lets archers shoot two tiles, but never kill or take the ground', () => {
    const bows = unit('archers', at(2, 3));
    for (const [hitPoints, most] of [[10, 5], [3, 1], [1, 0]])
      for (let rolls = 0; rolls < 20; rolls++) {
        const target = foe('warriors', at(2, 5), { hitPoints });
        const state = { ...gameOn(field(), [bows, target]), rolls };
        // Archers see one tile, so somebody has to spot for them.
        state.units.push(unit('scout', at(1, 4)));
        const after = play(state, { type: 'attack', unit: bows.id, tile: at(2, 5) }).state.units;
        expect(after[1].hitPoints).toBeGreaterThanOrEqual(hitPoints - most);
        expect(after[1].hitPoints).toBeGreaterThan(0);
        expect(after[0]).toMatchObject({ tile: at(2, 3), hitPoints: 10, movesLeft: 0 });
      }
  });

  it('refuses what is not allowed, and says why', () => {
    const units = [unit('warriors', at(2, 3)), unit('scout', at(2, 3)), { ...unit('trebuchet', at(2, 3)), movesLeft: 0.5 }];
    const rival = unit('warriors', at(1, 3), 1);
    const state = gameOn(field(), [...units, rival, foe('warriors', at(2, 4))]);
    const tried = (by: Unit, tile: number) => refusal(state, { type: 'attack', unit: by.id, tile });
    expect(tried(units[0], at(2, 4))).toBeNull();
    expect(tried(units[0], at(2, 5))).toMatch(/out of range/);
    expect(tried(units[0], rival.tile)).toMatch(/nobody to attack/);
    expect(tried(units[1], at(2, 4))).toMatch(/cannot attack/);
    expect(tried(units[2], at(2, 4))).toMatch(/move and attack/);
    expect(targetsOf(playerView(state, 0), units[0])).toEqual([at(2, 4)]);
  });

  it('makes veterans at three points, and no higher than the era allows', () => {
    const old = { ...unit('warriors', at(2, 3)), experience: 2 };
    const fight = (extra: Partial<Unit>) =>
      until((rolls) => {
        const mine = { ...old, ...extra };
        const state = { ...gameOn(field(), [mine, foe('warriors', at(2, 4), { hitPoints: 1 })]), rolls };
        const [event] = attack(state, mine, at(2, 4));
        return event.type === 'battle' && event.won ? { mine, event } : undefined;
      });
    expect(fight({})).toMatchObject({ mine: { veteran: 1, experience: 3 }, event: { promoted: true } });
    expect(fight({ experience: 90, veteran: 1 })).toMatchObject({ mine: { veteran: 1 }, event: { promoted: false } });
  });
});

describe('fortifying and healing', () => {
  it('takes the rest of the turn, is skipped by the cycle, and ends with a move', () => {
    const guard = unit('warriors', at(2, 3));
    let { state } = play(gameOn(field(), [guard]), { type: 'fortify', unit: guard.id });
    expect(state.units[0]).toMatchObject({ job: 'fortify', movesLeft: 0 });
    state = round(state).state;
    expect(nextWaiting(playerView(state, 0))).toBeUndefined();
    state = play(state, { type: 'move', unit: guard.id, to: at(2, 4) }).state;
    expect(state.units[0].job).toBeUndefined();
    expect(refusal(state, { type: 'fortify', unit: guard.id })).toMatch(/No moves left/);
  });

  it('heals 1 in the open, 2 fortified and 3 in a city, up to full health', () => {
    const hurt = (tile: number, extra: Partial<Unit> = {}) => ({ ...unit('warriors', tile), hitPoints: 4, ...extra });
    const units = [hurt(at(0, 0)), hurt(at(0, 4), { job: 'fortify' }), hurt(at(4, 4)), hurt(at(0, 0), { hitPoints: 10 })];
    expect(play(gameOn(field(), units, [city(at(4, 4))]), { type: 'end-turn' }).state.units.map((u) => u.hitPoints)).toEqual([5, 6, 7, 10]);
  });
});

describe('ships', () => {
  const sea = () => drawn('ggwwwwwgg', 'ggwwwwwgg', 'ggwwwwwgg');
  it('carry two units across the water and land them, which ends their turn', () => {
    const ship = unit('galley', at(1, 2));
    const crew = ['settlers', 'warriors', 'scout'].map((type) => unit(type, at(1, 1)));
    let state = gameOn(sea(), [ship, ...crew]);
    for (const { id } of crew.slice(0, 2)) state = play(state, { type: 'move', unit: id, to: ship.tile }).state;
    expect(state.units[1]).toMatchObject({ tile: ship.tile, aboard: ship.id, movesLeft: 0 });
    expect(refusal(state, { type: 'move', unit: crew[2].id, to: ship.tile })).toMatch(/cannot get there/);
    state = round(state).state;
    expect(refusal(state, { type: 'found-city', unit: crew[0].id })).toMatch(/land under it/);
    const far = [...reachable(playerView(state, 0), state.units[0]).keys()].filter((tile) => tile % 9 > 3);
    expect(far).toEqual([]);
  });

  it('take their passengers along', () => {
    const ship = unit('galley', at(0, 2));
    const settlers = { ...unit('settlers', at(0, 2)), aboard: ship.id, job: 'stay' };
    let state = gameOn(drawn('ggwwwggg', 'ggggwggg', 'gggggggg'), [ship, settlers]);
    state.civs[0].explored.fill(true);
    state = play(state, { type: 'move', unit: ship.id, to: 4 }).state;
    expect(state.units.map((u) => u.tile)).toEqual([4, 4]);
    state = play(state, { type: 'move', unit: settlers.id, to: 5 }).state;
    expect(state.units[1]).toMatchObject({ tile: 5, movesLeft: 0 });
    expect(state.units[1].aboard).toBeUndefined();
    expect(state.units[1].job).toBeUndefined();
  });
});

describe('barbarians', () => {
  it('rob a city with nobody to fight for it, and leave', () => {
    const thebes = { ...city(at(2, 4)), size: 3, wood: 20, ore: 9, buildings: ['granary'], pins: [at(2, 5), at(1, 4), at(1, 3)] };
    const before = gameOn(field(), [unit('workers', at(2, 4)), foe('warriors', at(2, 3))], [thebes]);
    const mended = foodBox({ ...thebes, size: 2 });
    const { state, events } = round(before);
    const robbed = events.find((e) => e.type === 'robbed')!;
    expect(robbed).toMatchObject({ civ: 0, lost: 1, building: 'granary' });
    expect(state.units.map((u) => u.type)).toEqual(['workers']);
    expect(state.cities[0]).toMatchObject({ size: 2, damaged: ['granary'] });
    expect(state.cities[0].pins).toHaveLength(2);
    expect(foodBox(state.cities[0])).toBeGreaterThan(mended);
    expect(tell(events, playerView(state, 0))[0]).toMatch(
      /^Raiders reached Thebes\. We managed to pay them to leave with .+, but during negotiations we suffered casualties and our Granary was badly damaged\.$/,
    );
  });

  it('never take the last citizen, and have to fight past a guard', () => {
    const small = round(gameOn(field(), [foe('warriors', at(2, 3))], [city(at(2, 4))]));
    expect(small.state.cities[0].size).toBe(1);
    const held = round(gameOn(field(), [unit('warriors', at(2, 4)), foe('warriors', at(2, 3))], [city(at(2, 4))]));
    expect(held.events.map((e) => e.type)).toContain('battle');
    expect(held.events.map((e) => e.type)).not.toContain('robbed');
  });

  it('walk towards the nearest city', () => {
    const { state } = round(gameOn(field(), [foe('warriors', at(2, 0))], [city(at(2, 6))]));
    expect(distance(state.map, state.units[0].tile, at(2, 6))).toBe(5);
  });

  it('hold a camp that pays whoever clears it', () => {
    const horse = unit('horsemen', at(2, 3));
    const before = gameOn(field(), [horse, foe('warriors', at(2, 4), { hitPoints: 1, job: 'fortify' })]);
    before.camps = [{ id: 5, tile: at(2, 4), since: 1, foundBy: [0] }];
    const { state, events } = until((rolls) => {
      const done = play({ ...before, rolls }, { type: 'attack', unit: horse.id, tile: at(2, 4) });
      return done.state.camps.length ? undefined : done;
    });
    expect(state.civs[0].gold).toBe(25);
    expect(state.units[0]).toMatchObject({ tile: at(2, 4), experience: 2 });
    expect(events.map((e) => e.type)).toEqual(['battle', 'moved', 'camp-cleared']);
  });

  it.each([['off', 0, 0], ['normal', 10, 8], ['aggressive', 6, 5]] as const)('come on time when set to %s', (level, first, every) => {
    let state = newGame({ ...defaultSetup('284113'), size: 'medium', barbarians: level });
    const camped: number[] = [];
    for (let turn = 1; turn <= 30; turn++) {
      const before = state.camps.length;
      state = playRivals(play(state, { type: 'end-turn' }).state, 0).state;
      if (state.camps.length > before) camped.push(turn);
      for (const camp of state.camps.filter((c) => c.since === turn))
        for (const { tile } of state.cities) expect(distance(state.map, camp.tile, tile)).toBeGreaterThanOrEqual(5);
    }
    if (!first) expect(camped).toEqual([]);
    else {
      expect(camped[0]).toBe(first);
      expect(camped.every((turn) => (turn - first) % every === 0)).toBe(true);
      const land = state.map.terrain.filter((t) => content.terrain.find(({ id }) => id === t)!.kind === 'land').length;
      expect(state.camps.length).toBeLessThanOrEqual(land / content.rules.barbarians.levels[level]!.landPerCamp);
    }
  });
});

it('share camps out, so nobody has two in raiding range before a civ with room has one', () => {
  // Two long islands, with one civ's city on each, and room for two camps in all.
  const [land, sea] = ['g'.repeat(30), 'd'.repeat(30)];
  const map = drawn(land, land, land, land, land, sea, sea, land, land, land, land, land);
  for (let rolls = 0; rolls < 20; rolls++) {
    const start = gameOn(map, [unit('warriors', 65), unit('warriors', 275, 1)], [city(65), city(275, 1)]);
    const first = round({ ...start, rolls, turn: 10 }).state;
    expect(first.camps).toHaveLength(1);
    const both = round({ ...first, turn: 18 }).state;
    expect(both.camps.map(({ tile }) => tile < 150).sort()).toEqual([false, true]);
  }
});

it('tells of every blow in a fight, enough to act it out', () => {
  const { damagePerRound } = content.rules.combat;
  const [mine, foe] = [unit('horsemen', 1), unit('warriors', 2, BARBARIANS)];
  const { state, events } = play(gameOn(field(), [mine, foe]), { type: 'attack', unit: mine.id, tile: 2 });
  const event = events.find((e) => e.type === 'battle')!;
  expect(event.from).toBe(1);
  const landed = event.blows.filter(Boolean).length;
  const left = [mine.hitPoints - (event.blows.length - landed) * damagePerRound, foe.hitPoints - landed * damagePerRound];
  expect(Math.min(...left)).toBeLessThanOrEqual(0);
  expect(state.units[0].hitPoints).toBe(Math.max(...left));
});

describe('repairs', () => {
  const broken = () => ({ ...city(at(2, 4)), buildings: ['workshop'], damaged: ['workshop'], wood: 30, ore: 30 });

  it('can be bought at once, if there is gold enough', () => {
    const state = gameOn(field(), [], [broken()]);
    const order: Command = { type: 'repair', city: state.cities[0].id, building: 'workshop' };
    expect(refusal(state, order)).toMatch(/takes 26 gold, and you have 0/);
    state.civs[0].gold = 30;
    const after = play(state, order).state;
    expect(after.civs[0].gold).toBe(4);
    expect(after.cities[0].damaged).toEqual([]);
  });

  it('can go on the build list, for half the cost', () => {
    let state = gameOn(field(), [], [broken()]);
    const { id } = state.cities[0];
    const made = () => cityYield(state, state.cities[0], [at(1, 4)]).wood;
    state = play(state, { type: 'build', city: id, item: { kind: 'repair', id: 'workshop' } }).state;
    expect(refusal(state, { type: 'build', city: id, item: { kind: 'repair', id: 'workshop' } })).toMatch(/Already/);
    const worse = made();
    state = round(round(state).state).state;
    expect(state.cities[0]).toMatchObject({ damaged: [], buildings: ['workshop'], projects: [] });
    expect(made()).toBeGreaterThanOrEqual(worse);
  });
});

describe('discovery huts', () => {
  it('sit apart from each other and from every start, as many as asked for', () => {
    const setup = defaultSetup('Memphis');
    const counts = (['none', 'few', 'normal', 'many'] as const).map((huts) => newGame({ ...setup, huts }).huts.length);
    expect(counts[0]).toBe(0);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    const { huts, map } = newGame(setup);
    for (const hut of huts) {
      for (const start of makeWorld(setup).starts) expect(distance(map, start, hut)).toBeGreaterThanOrEqual(4);
      for (const other of huts) if (other !== hut) expect(distance(map, other, hut)).toBeGreaterThanOrEqual(3);
    }
  });

  it('are within a walk of every start with room for them', () => {
    const { nearStarts, walk } = content.rules.huts;
    for (const seed of ['s2', 's6', 's10', 's22'])
      for (const huts of ['few', 'normal', 'many'] as const) {
        const setup = { ...defaultSetup(seed), huts };
        const state = newGame(setup);
        for (const start of makeWorld(setup).starts) {
          const steps = stepsFrom(state.map, unitType('settlers'), [start]);
          expect(state.huts.filter((hut) => steps[hut] <= walk).length).toBeGreaterThanOrEqual(nearStarts[huts]);
        }
      }
  });

  it('give gold, research, a unit or a settlement to the first to arrive, and are gone', () => {
    const seen = new Set<string>();
    for (let rolls = 0; rolls < 60; rolls++) {
      const scout = unit('scout', at(2, 6));
      const before = { ...gameOn(field(), [scout], [city(at(2, 1))]), rolls, huts: [at(2, 7)] };
      const { state, events } = play(before, { type: 'move', unit: scout.id, to: at(2, 7) });
      expect(state.huts).toEqual([]);
      const event = events.find((e) => e.type === 'hut-opened')!;
      seen.add(event.gift);
      if (event.gift === 'gold') expect(state.civs[0].gold).toBe(25);
      if (event.gift === 'research') expect(state.research[0].spare).toBe(20);
      if (event.gift === 'unit') expect(state.units).toHaveLength(2);
      if (event.gift === 'settlement') expect(state.cities[1]).toMatchObject({ tile: at(2, 7), civ: 0, size: 1 });
    }
    expect([...seen].sort()).toEqual(['gold', 'research', 'settlement', 'unit']);
  });
});

it('opens a save from stage 3, and digs in the troops that were told to stay', () => {
  const now = newGame({ ...defaultSetup('7'), size: 'small', opening: 'head-start' });
  const old = JSON.parse(JSON.stringify(now));
  delete old.setup.huts;
  delete old.setup.barbarians;
  for (const key of ['huts', 'camps', 'rolls']) delete old[key];
  for (const civ of old.civs) delete civ.gold;
  for (const c of old.cities) delete c.damaged;
  for (const u of old.units) {
    delete u.veteran;
    u.job = 'stay';
  }
  const opened = openRecord(2, old);
  if (!opened.ok) throw new Error(opened.reason);
  for (const u of opened.state.units) expect(u.job).toBe(['warriors', 'archers'].includes(u.type) ? 'fortify' : 'stay');
  expect(playRivals(play(opened.state, { type: 'end-turn' }).state, 0).state.turn).toBe(2);
});
