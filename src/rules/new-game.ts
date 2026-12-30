import { content, leaderOf, unitType } from './content/index.ts';
import { distance, tileCount, tilesWithin } from './map/hex.ts';
import { makeMap } from './map/make-map.ts';
import type { GameMap } from './map/map.ts';
import { pickStarts } from './map/starts.ts';
import { diceFor, shuffled } from './random.ts';
import { visibleTiles } from './sight.ts';
import type { GameState, Setup } from './state.ts';
import { canStandOn } from './units/movement.ts';
import { stackLimit } from './units/stacking.ts';

export const defaultSetup = (seed: string): Setup => ({ ...content.setup.defaults, realm: '', seed });

/** Starts a game. Pass the map if it has already been made for a preview. */
export function newGame(setup: Setup, map: GameMap = makeMap(setup)): GameState {
  const opening = content.setup.openings.find((o) => o.id === setup.opening);
  if (!opening) throw new Error(`No opening called "${setup.opening}"`);
  const leader = leaderOf(setup.leader);
  const roll = diceFor(setup.seed, 'civs');
  const others = shuffled(content.leaders.filter((l) => l.id !== leader.id), roll);
  const leaders = [leader, ...others.slice(0, setup.rivals)];
  // Shuffled, so the player's spot is not always the best one.
  const starts = shuffled(pickStarts(map, leaders.length), roll);
  if (!starts.length) throw new Error('This map has no land to start on.');

  const state: GameState = {
    setup, turn: 1, active: 0, nextId: 0, map, civs: [], cities: [], units: [], history: [],
  };
  starts.forEach((start, civ) => {
    const realm = (civ === 0 && setup.realm.trim()) || leaders[civ].realm;
    state.civs.push({ id: civ, leader: leaders[civ].id, realm, era: content.eras[0].id, explored: [] });
    if (opening.city)
      state.cities.push({ id: state.nextId++, civ, name: leaders[civ].capital, tile: start, size: 1 });
  });
  starts.forEach((start, civ) => {
    for (const type of opening.onStart) addUnit(state, civ, type, start);
    // Each group gets a tile of its own, as close to the start as there is room.
    for (const group of opening.nearby) placeGroup(state, civ, group, start);
    for (const ship of opening.ships) placeGroup(state, civ, [ship], start);
  });
  state.civs.forEach((civ, id) => {
    const scouted = new Set(opening.scouted ? tilesWithin(map, starts[id], opening.scouted) : []);
    civ.explored = visibleTiles(state, id).map((seen, tile) => seen || scouted.has(tile));
  });
  return state;
}

function addUnit(state: GameState, civ: number, type: string, tile: number) {
  const { moves } = unitType(type);
  state.units.push({
    id: state.nextId++,
    civ,
    type,
    tile,
    movesLeft: moves,
    hitPoints: content.rules.combat.hitPoints,
  });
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
