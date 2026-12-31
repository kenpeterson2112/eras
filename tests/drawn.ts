import { unitType } from '../src/rules/content/index.ts';
import type { GameMap } from '../src/rules/map/map.ts';
import { defaultSetup } from '../src/rules/new-game.ts';
import { visibleTiles } from '../src/rules/sight.ts';
import { nothingKnown } from '../src/rules/research/learn.ts';
import type { City, GameState, Unit } from '../src/rules/state.ts';

/** A small map drawn as rows of letters: g grassland, f forest, h hills, m mountains, w shallows, d deep sea. */
const LETTERS: Record<string, string> = { g: 'grassland', f: 'forest', h: 'hills', m: 'mountains', w: 'shallows', d: 'deep-sea' };
export function drawn(...rows: string[]): GameMap {
  const terrain = rows.flatMap((row) => [...row].map((letter) => LETTERS[letter]));
  return { columns: rows[0].length, rows: rows.length, terrain, rivers: [], riverEdges: terrain.map(() => 0) };
}

/** A realm that knows some techs already. */
export const knowing = (...known: string[]) => ({ ...nothingKnown(), known });

/** A game of two civs on a drawn map, the player first. */
export function gameOn(map: GameMap, units: Unit[], cities: City[] = []): GameState {
  const state: GameState = {
    setup: defaultSetup('drawn'), turn: 1, active: 0, nextId: 1000, map, units, cities, works: {}, huts: [], camps: [],
    rolls: 0, history: [], research: [nothingKnown(), nothingKnown()], contested: {},
    civs: ['hatshepsut', 'alexander'].map((leader, id) => ({ id, leader, realm: leader, era: 'ancient', gold: 0, explored: [] })),
  };
  for (const civ of state.civs) civ.explored = visibleTiles(state, civ.id);
  return state;
}

let nextId = 0;
export const unit = (type: string, tile: number, civ = 0): Unit => ({
  id: nextId++, civ, type, tile, movesLeft: unitType(type).moves, hitPoints: 10, experience: 0, veteran: 0,
});
export const city = (tile: number, civ = 0): City => ({ id: nextId++, civ, name: 'Thebes', tile, size: 1,
  food: 0, pantry: 0, wood: 0, ore: 0, focus: 'balanced', pins: [], buildings: [], damaged: [], projects: [],
});
