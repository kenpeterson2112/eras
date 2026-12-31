import { landOwners } from './cities/land.ts';
import { content, unitType } from './content/index.ts';
import { distance, tileCount, tilesWithin } from './map/hex.ts';
import type { GameMap } from './map/map.ts';
import { nothingKnown } from './research/learn.ts';
import { isFor, perksOf, total } from './research/perks.ts';
import type { Learned } from './research/perks.ts';
import type { Camp, City, GameState, Research, Unit } from './state.ts';

const HIGH_GROUND = new Set(['hills', 'mountains']);

/** The tiles around each lookout, kept for as long as their map is, as they are asked for after every step anyone takes. */
const around = new WeakMap<GameMap, Map<number, number[]>>();
export function inSight(map: GameMap, from: number, radius: number): number[] {
  const kept = around.get(map) ?? new Map<number, number[]>();
  around.set(map, kept);
  // One number for the pair, as this runs thousands of times a turn.
  const key = radius * tileCount(map) + from;
  const tiles = kept.get(key) ?? tilesWithin(map, from, radius);
  kept.set(key, tiles);
  return tiles;
}

/** How far a unit would see from a tile. */
export function sightFrom(board: Learned & Pick<GameState, 'map'>, unit: Unit, tile: number, perks = perksOf(board, unit.civ, 'sight')): number {
  const type = unitType(unit.type);
  const high = HIGH_GROUND.has(board.map.terrain[tile]) ? content.rules.sight.highGroundBonus : 0;
  return type.sight + high + total(perks, ({ who, tiles }) => (isFor(who, type) ? tiles : 0));
}

/** What a civ's units and cities can see right now. */
export function visibleTiles(state: Learned & Pick<GameState, 'map' | 'cities' | 'units'>, civ: number): boolean[] {
  const { cities } = content.rules;
  const seen = new Array<boolean>(tileCount(state.map)).fill(false);
  const look = (from: number, radius: number) => {
    for (const tile of inSight(state.map, from, radius)) seen[tile] = true;
  };
  for (const city of state.cities) if (city.civ === civ) look(city.tile, cities.radius);
  const perks = perksOf(state, civ, 'sight');
  for (const unit of state.units)
    if (unit.civ === civ) look(unit.tile, sightFrom(state, unit, unit.tile, perks));
  return seen;
}

export type Fog = 'unseen' | 'explored' | 'visible';

/** The game as one player sees it. Screens draw this, never the full record. */
export interface PlayerView {
  map: GameMap;
  /** The civ looking, or -1 for a map preview. */
  civ: number;
  fog: Fog[];
  owners: number[];
  cities: City[];
  units: Unit[];
  works: GameState['works'];
  huts: number[];
  /** Camps this civ has come across. */
  camps: Camp[];
  gold: number;
  era: string;
  /** What each civ knows, by civ. Only this civ's own is filled in. */
  research: Research[];
  contested: GameState['contested'];
}

/** Another realm's city, without what goes on inside it. */
const fromOutside = (city: City): City => ({
  ...city, food: 0, pantry: 0, wood: 0, ore: 0, focus: 'balanced', pins: [], buildings: [], damaged: [], projects: [],
});

export function playerView(state: GameState, civ: number): PlayerView {
  const visible = visibleTiles(state, civ);
  const { explored } = state.civs[civ];
  const fog = visible.map((now, tile): Fog => (now ? 'visible' : explored[tile] ? 'explored' : 'unseen'));
  return {
    map: state.map,
    civ,
    fog,
    owners: landOwners(state).map((owner, tile) => (fog[tile] === 'unseen' ? -1 : owner)),
    cities: state.cities.filter((city) => fog[city.tile] !== 'unseen').map((city) => (city.civ === civ ? city : fromOutside(city))),
    units: state.units.filter((unit) => visible[unit.tile]),
    works: Object.fromEntries(Object.entries(state.works).filter(([tile]) => fog[Number(tile)] !== 'unseen')),
    huts: state.huts.filter((tile) => fog[tile] !== 'unseen'),
    camps: state.camps.filter((camp) => camp.foundBy.includes(civ)),
    gold: state.civs[civ].gold,
    era: state.civs[civ].era,
    research: state.research.map((research, id) => (id === civ ? research : nothingKnown())),
    contested: state.contested,
  };
}

/** The whole game with nothing hidden, for watching the computer play. */
export const wholeView = (state: GameState): PlayerView => ({
  map: state.map,
  civ: -1,
  fog: new Array<Fog>(tileCount(state.map)).fill('visible'),
  owners: landOwners(state),
  cities: state.cities,
  units: state.units,
  works: state.works,
  huts: state.huts,
  camps: state.camps,
  gold: 0,
  era: content.eras[0].id,
  research: state.research,
  contested: state.contested,
});

/** A whole map with nothing hidden and nobody on it, to look over before a game starts. */
export function mapPreview(map: GameMap): PlayerView {
  const count = tileCount(map);
  return {
    map,
    civ: -1,
    fog: new Array<Fog>(count).fill('visible'),
    owners: new Array<number>(count).fill(-1),
    cities: [],
    units: [],
    works: {},
    huts: [],
    camps: [],
    gold: 0,
    era: content.eras[0].id,
    research: [],
    contested: {},
  };
}

/** Adds everything in sight to what a civ knows. */
export function lookAround(state: GameState, civ: number) {
  const visible = visibleTiles(state, civ);
  for (const { tiles } of perksOf(state, civ, 'huts'))
    for (const hut of state.huts)
      if (state.cities.some((city) => city.civ === civ && distance(state.map, city.tile, hut) <= tiles)) visible[hut] = true;
  state.civs[civ].explored = state.civs[civ].explored.map((known, tile) => known || visible[tile]);
  state.camps = state.camps.map((camp) =>
    visible[camp.tile] && !camp.foundBy.includes(civ) ? { ...camp, foundBy: [...camp.foundBy, civ] } : camp,
  );
}
