import { describe, expect, it } from 'vitest';
import { landOwners } from '../src/rules/cities/land.ts';
import { content, unitType } from '../src/rules/content/index.ts';
import { distance, neighbours, tilesWithin } from '../src/rules/map/hex.ts';
import type { GameMap } from '../src/rules/map/map.ts';
import { balanceStarts } from '../src/rules/map/starts.ts';
import { defaultSetup, makeWorld, newGame } from '../src/rules/new-game.ts';
import { dice } from '../src/rules/random.ts';
import { playerView, visibleTiles } from '../src/rules/sight.ts';
import type { Fog } from '../src/rules/sight.ts';
import type { City, Unit } from '../src/rules/state.ts';
import { canStandOn, reachable } from '../src/rules/units/movement.ts';
import { stackLimit } from '../src/rules/units/stacking.ts';
import { nextWaiting, waitingUnits } from '../src/rules/units/waiting.ts';
import { city, drawn, unit } from './drawn.ts';

const open = () => drawn('ggggggg', 'ggggggg', 'ggggggg', 'ggggggg', 'ggggggg');
const CENTRE = 2 * 7 + 3;

describe('a new game', () => {
  const setup = defaultSetup('284113');

  it('is the same game from the same seed, and survives being saved', () => {
    const game = newGame(setup);
    expect(newGame(setup)).toEqual(game);
    expect(JSON.parse(JSON.stringify(game))).toEqual(game);
  });

  it('gives each civ its own leader, the player first', () => {
    const { civs } = newGame(setup);
    expect(civs).toHaveLength(5);
    expect(civs[0].leader).toBe('hatshepsut');
    expect(new Set(civs.map((c) => c.leader)).size).toBe(5);
  });

  it('opens with a settler and a scout on the start spot', () => {
    const game = newGame(setup);
    expect(game.cities).toEqual([]);
    for (const { id } of game.civs) {
      const own = game.units.filter((u) => u.civ === id);
      expect(own.map((u) => u.type)).toEqual(['settlers', 'scout']);
      expect(own[0].tile).toBe(own[1].tile);
    }
  });

  it.each(['284113', '5', 'Punt'])('sets a head start out legally, seed %s', (seed) => {
    const game = newGame({ ...setup, seed, opening: 'head-start' });
    expect(game.cities).toHaveLength(game.civs.length);
    for (const u of game.units) {
      expect(canStandOn(game.map, unitType(u.type), u.tile)).toBe(true);
      const stack = game.units.filter((o) => o.tile === u.tile);
      expect(stack.every((o) => o.civ === u.civ)).toBe(true);
      expect(stack.length).toBeLessThanOrEqual(stackLimit(game, u.tile, u.civ));
    }
  });
});

describe('map sizes', () => {
  it('seat 3, 4 and 5 realms in all', () => {
    expect((['small', 'medium', 'large'] as const).map((size) => newGame(defaultSetup('284113', size)).civs.length)).toEqual([3, 4, 5]);
  });
});

describe('start spots', () => {
  it('leave every civ room to settle without crossing mountains', () => {
    const settlers = unitType('settlers');
    for (let seed = 1; seed <= 12; seed++) {
      const { map, units, civs } = newGame(defaultSetup(String(seed), 'small'));
      expect(civs).toHaveLength(3);
      for (const { tile } of units.filter((u) => u.type === 'settlers')) {
        const ground = new Set([tile]);
        for (const at of ground) for (const n of neighbours(map, at)) if (canStandOn(map, settlers, n)) ground.add(n);
        expect(ground.size).toBeGreaterThanOrEqual(content.map.starts.smallestLandmass);
      }
    }
  });
});

describe('fair starts', () => {
  const options = content.map.starts.needs;
  const around = (map: GameMap, start: number) =>
    tilesWithin(map, start, content.rules.cities.radius).filter((t) => t !== start).map((t) => map.terrain[t]);

  it('put food, forest and hills in reach of every first city, on every kind of map', () => {
    for (const size of ['small', 'large'] as const)
      for (const shape of ['continents', 'islands', 'archipelago'] as const)
        for (let seed = 1; seed <= 5; seed++) {
          const { map, starts } = makeWorld({ ...defaultSetup(String(seed), size), shape });
          expect(starts).toHaveLength(content.map.sizes[size].civs);
          for (const start of starts)
            for (const { terrain, atLeast } of options)
              expect(around(map, start).filter((t) => terrain.includes(t)).length).toBeGreaterThanOrEqual(atLeast);
        }
  });

  it('change only the land in reach, and leave the map they were given alone', () => {
    const map = drawn(...Array.from({ length: 9 }, () => 'ggggggggg'));
    const start = 4 * 9 + 4;
    const fair = balanceStarts(map, [start], dice(1));
    expect(new Set(map.terrain)).toEqual(new Set(['grassland']));
    const changed = fair.terrain.flatMap((t, i) => (t === map.terrain[i] ? [] : [i]));
    expect(changed).toHaveLength(6);
    for (const tile of changed) expect([1, 2]).toContain(distance(map, tile, start));
  });
});

describe('sight and fog', () => {
  const seen = (map: GameMap, type: string) => visibleTiles({ map, research: [], contested: {}, cities: [], units: [unit(type, CENTRE)] }, 0).filter(Boolean).length;

  it('sees 1 tile, 2 for scouts and mounted units, and 1 more from high ground', () => {
    expect(seen(open(), 'warriors')).toBe(7);
    expect(seen(open(), 'scout')).toBe(19);
    expect(seen(open(), 'horsemen')).toBe(19);
    expect(seen(drawn('ggggggg', 'ggggggg', 'ggghggg', 'ggggggg', 'ggggggg'), 'warriors')).toBe(19);
  });

  it('sees the whole radius of a city', () => {
    expect(visibleTiles({ map: open(), research: [], contested: {}, cities: [city(CENTRE)], units: [] }, 0).filter(Boolean)).toHaveLength(19);
  });

  it('hides unseen land, and units that are out of sight', () => {
    const game = newGame({ ...defaultSetup('284113'), opening: 'head-start' });
    const view = playerView(game, 0);
    expect(new Set(view.fog)).toEqual(new Set(['unseen', 'explored', 'visible']));
    view.units.forEach((u) => expect(view.fog[u.tile]).toBe('visible'));
    view.owners.forEach((owner, tile) => owner >= 0 && expect(view.fog[tile]).not.toBe('unseen'));
    expect(view.units.length).toBeLessThan(game.units.length);
  });
});

describe('borders and stacks', () => {
  it('splits land between two cities by distance', () => {
    const cities = [city(2 * 7 + 1, 0), city(2 * 7 + 4, 1)];
    const map = open();
    landOwners({ map, cities }).forEach((owner, tile) => {
      const [a, b] = cities.map((c) => distance(map, c.tile, tile));
      expect(owner).toBe(Math.min(a, b) > 2 ? -1 : a <= b ? 0 : 1);
    });
  });

  it('limits a stack by its tile', () => {
    const board = { map: drawn('gfhmwww', 'ggggggg'), cities: [city(7)] };
    expect([0, 1, 2, 3, 6].map((t) => stackLimit(board, t, 0))).toEqual([3, 2, 2, 1, 3]);
    expect(stackLimit(board, 7, 0)).toBe(5);
    const shore = { map: drawn('gwwwwww', 'ggggggg'), cities: [city(0)] };
    expect([stackLimit(shore, 1, 0), stackLimit(shore, 1, 1), stackLimit(shore, 5, 0)]).toEqual([4, 3, 3]);
  });
});

describe('whose go it is', () => {
  it('goes round the units that can move, oldest first', () => {
    const [a, b, c, d, e] = [0, 1, 2, 3, 4].map((i) => ({ ...unit('scout', i), id: i + 10 }));
    const view = { civ: 0, units: [e, { ...c, job: 'stay' }, { ...b, movesLeft: 0 }, a, { ...d, civ: 1 }] };
    expect(waitingUnits(view).map((u) => u.id)).toEqual([10, 14]);
    expect(nextWaiting(view)?.id).toBe(10);
    // From a unit that is itself done, on to the next oldest, then round again.
    expect(nextWaiting(view, 11)?.id).toBe(14);
    expect(nextWaiting(view, 14)?.id).toBe(10);
    expect(nextWaiting({ civ: 0, units: [a] }, 10)).toBeUndefined();
  });

  it('puts units made this turn at the top', () => {
    const [a, b, c, d] = [0, 1, 2, 3].map((i) => ({ ...unit('scout', i), id: i + 10, ...(i > 1 && { fresh: true }) }));
    const view = { civ: 0, units: [a, b, c, d] };
    expect(waitingUnits(view).map((u) => u.id)).toEqual([12, 13, 10, 11]);
    expect(nextWaiting(view, 13)?.id).toBe(10);
    expect(nextWaiting(view, 11)?.id).toBe(12);
  });
});

describe('movement range', () => {
  const range = (map: GameMap, mover: Unit, others: Unit[] = [], cities: City[] = []) =>
    reachable({ map, cities, units: [mover, ...others], works: {} }, mover);

  it('covers as many open tiles as a unit has moves', () => {
    expect(range(open(), unit('warriors', CENTRE)).size).toBe(6);
    expect(range(open(), unit('scout', CENTRE)).size).toBe(18);
  });

  it('charges 2 for forest, but always allows a rested unit one step', () => {
    const map = drawn('fffffff', 'fffffff', 'fffgfff', 'fffffff', 'fffffff');
    expect(range(map, unit('warriors', CENTRE)).size).toBe(6);
    const scout = range(map, unit('scout', CENTRE));
    expect(scout.size).toBe(6);
    expect([...scout.values()].every((left) => left === 0)).toBe(true);
    expect(range(map, { ...unit('scout', CENTRE), movesLeft: 1 }).size).toBe(0);
  });

  it('charges 1 more to cross a river, except for units that ignore it', () => {
    const map = open();
    map.riverEdges[CENTRE] = 1; // the east edge
    map.riverEdges[CENTRE + 1] = 1 << 3;
    expect(range(map, unit('scout', CENTRE)).get(CENTRE + 1)).toBe(0);
    expect(range(map, unit('chariot', CENTRE)).get(CENTRE + 1)).toBe(1);
  });

  it('stops beside an enemy, and never enters its tile', () => {
    const scout = range(open(), unit('scout', CENTRE), [unit('warriors', CENTRE + 2, 1)]);
    expect(scout.get(CENTRE + 1)).toBe(0);
    expect(scout.has(CENTRE + 2)).toBe(false);
    expect(scout.get(CENTRE - 1)).toBe(1);
  });

  it('can pass a full stack but not stop on it', () => {
    const full = [1, 2, 3].map(() => unit('warriors', CENTRE + 1));
    const scout = range(open(), unit('scout', CENTRE), full);
    expect(scout.has(CENTRE + 1)).toBe(false);
    expect(scout.has(CENTRE + 2)).toBe(true);
  });

  it('keeps land units ashore and a galley beside the coast', () => {
    const map = drawn('ggggggg', 'wwwwwww', 'wwwwwww', 'ddddddd', 'ddddddd');
    expect([...range(map, unit('warriors', 3)).keys()].every((t) => t < 7)).toBe(true);
    const galley = [...range(map, unit('galley', 10)).keys()];
    expect(galley.length).toBeGreaterThan(0);
    expect(galley.every((t) => t >= 7 && t < 14)).toBe(true);
  });

  it('says nothing about tiles the player has not seen', () => {
    const scout = unit('scout', CENTRE);
    const fog = open().terrain.map((_, tile) => (tile === CENTRE + 1 ? 'unseen' : 'explored') as Fog);
    const tiles = reachable({ map: open(), cities: [], units: [scout], works: {}, fog }, scout);
    expect(tiles.has(CENTRE + 1)).toBe(false);
    expect(tiles.has(CENTRE - 1)).toBe(true);
  });

  it('lets only scouts into mountains', () => {
    const map = drawn('ggggggg', 'ggggggg', 'gggmggg', 'ggggggg', 'ggggggg');
    const types = content.units.filter((u) => u.domain === 'land');
    const allowed = types.filter((u) => range(map, unit(u.id, CENTRE - 1)).has(CENTRE)).map((u) => u.id);
    expect(allowed).toEqual(['scout']);
  });

  it('keeps out of foreign cities', () => {
    expect(range(open(), unit('scout', CENTRE), [], [city(CENTRE + 1, 1)]).has(CENTRE + 1)).toBe(false);
    expect(tilesWithin(open(), CENTRE, 1)).toContain(CENTRE + 1);
  });
});
