import { addCity, addUnit } from './create.ts';
import { content, leaderOf, terrainType, unitType } from './content/index.ts';
import type { MapSize } from './content/index.ts';
import { distance, tileCount, tilesWithin } from './map/hex.ts';
import { makeMap } from './map/make-map.ts';
import { isLand } from './map/map.ts';
import type { GameMap } from './map/map.ts';
import { balanceStarts, pickStarts } from './map/starts.ts';
import { diceFor, shuffled } from './random.ts';
import { nothingKnown } from './research/learn.ts';
import { visibleTiles } from './sight.ts';
import type { GameState, Setup } from './state.ts';
import { canStandOn, stepsFrom } from './units/movement.ts';
import { stackLimit } from './units/stacking.ts';

/** How many rivals a map of this size has. */
export const rivalsOn = (size: MapSize) => content.map.sizes[size].civs - 1;

export const defaultSetup = (seed: string, size: MapSize = content.setup.defaults.size): Setup => ({
  ...content.setup.defaults, size, rivals: rivalsOn(size), realm: '', seed,
});

/** A map ready to play on, and a start spot for each civ. */
export interface NewWorld {
  map: GameMap;
  starts: number[];
}

/** Makes the map for a game, with a fair start for everyone. */
export function makeWorld(setup: Setup): NewWorld {
  const map = makeMap(setup);
  const starts = pickStarts(map, setup.rivals + 1);
  return { map: balanceStarts(map, starts, diceFor(setup.seed, 'starts')), starts };
}

/** Starts a game. Pass the world if it has already been made for a preview. */
export function newGame(setup: Setup, { map, starts: spots }: NewWorld = makeWorld(setup)): GameState {
  const opening = content.setup.openings.find((o) => o.id === setup.opening);
  if (!opening) throw new Error(`No opening called "${setup.opening}"`);
  const leader = leaderOf(setup.leader);
  const roll = diceFor(setup.seed, 'civs');
  const others = shuffled(content.leaders.filter((l) => l.id !== leader.id), roll);
  const leaders = [leader, ...others.slice(0, setup.rivals)];
  // Shuffled, so the player's spot is not always the best one.
  const starts = shuffled(spots, roll);
  if (!starts.length) throw new Error('This map has no land to start on.');

  const state: GameState = {
    setup, turn: 1, active: 0, nextId: 0, map, civs: [], research: [], contested: {}, cities: [], units: [], works: {}, huts: [], camps: [],
    rolls: 0, history: [],
  };
  starts.forEach((start, civ) => {
    const realm = (civ === 0 && setup.realm.trim()) || leaders[civ].realm;
    state.civs.push({ id: civ, leader: leaders[civ].id, realm, era: content.eras[0].id, gold: 0, explored: [] });
    state.research.push(nothingKnown());
    if (opening.city) addCity(state, civ, start);
  });
  starts.forEach((start, civ) => {
    for (const type of opening.onStart) addUnit(state, civ, type, start);
    // Each group gets a tile of its own, as close to the start as there is room.
    for (const group of opening.nearby) placeGroup(state, civ, group, start);
    for (const ship of opening.ships) placeGroup(state, civ, [ship], start);
  });
  state.huts = placeHuts(state, starts);
  state.civs.forEach((civ, id) => {
    const scouted = new Set(opening.scouted ? tilesWithin(map, starts[id], opening.scouted) : []);
    civ.explored = visibleTiles(state, id).map((seen, tile) => seen || scouted.has(tile));
  });
  return state;
}

/** Discovery huts: a few within a walk of every start, and the rest spread over the land. */
function placeHuts({ setup, map, units }: GameState, starts: number[]): number[] {
  const { landPerHut, fromStarts, apart, nearStarts, walk } = content.rules.huts;
  const each = landPerHut[setup.huts];
  if (!each) return [];
  const land = map.terrain.flatMap((_, tile) => (isLand(map, tile) ? [tile] : []));
  const huts: number[] = [];
  const spots = shuffled(land, diceFor(setup.seed, 'huts')).filter(
    (tile) =>
      !terrainType(map.terrain[tile]).onlyFor &&
      units.every((unit) => unit.tile !== tile) &&
      starts.every((start) => distance(map, start, tile) >= fromStarts),
  );
  const add = (from: number[], most: () => boolean) => {
    for (const tile of from) if (!most() && huts.every((hut) => distance(map, hut, tile) >= apart)) huts.push(tile);
  };
  for (const start of starts) {
    const steps = stepsFrom(map, unitType('settlers'), [start]);
    const near = (tile: number) => steps[tile] <= walk;
    add(spots.filter(near), () => huts.filter(near).length >= nearStarts[setup.huts]);
  }
  add(spots, () => huts.length >= Math.round(land.length / each));
  return huts;
}

function placeGroup(state: GameState, civ: number, group: string[], start: number) {
  const { map } = state;
  let best = -1;
  for (let tile = 0; tile < tileCount(map); tile++) {
    if (best >= 0 && distance(map, start, tile) >= distance(map, start, best)) continue;
    if (state.cities.some((c) => c.tile === tile) || state.units.some((u) => u.tile === tile)) continue;
    if (group.length > stackLimit(state, tile, civ)) continue;
    if (group.every((type) => canStandOn(map, unitType(type), tile))) best = tile;
  }
  if (best >= 0) for (const type of group) addUnit(state, civ, type, best);
}
