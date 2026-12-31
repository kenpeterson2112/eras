import { content, leaderOf, terrainType, unitType } from '../content/index.ts';
import { distance } from '../map/hex.ts';
import { isLand } from '../map/map.ts';
import type { GameState, Unit } from '../state.ts';
import { landOwners } from './land.ts';

/** Why a unit cannot found a city where it stands, or null if it can. */
export function whyNotFound(board: Pick<GameState, 'map' | 'cities'>, unit: Unit): string | null {
  const { closestTogether, cannotFoundOn } = content.rules.cities;
  if (!unitType(unit.type).foundsCities) return `${unitType(unit.type).name} cannot found a city.`;
  if (unit.movesLeft <= 0) return 'No moves left. Found the city next turn.';
  const terrain = board.map.terrain[unit.tile];
  if (!isLand(board.map, unit.tile)) return 'A city needs land under it.';
  if (cannotFoundOn.includes(terrain)) return `A city cannot stand on ${terrainType(terrain).name.toLowerCase()}.`;
  if (board.cities.some((city) => distance(board.map, city.tile, unit.tile) < closestTogether))
    return `Too close: cities stand at least ${closestTogether} tiles apart.`;
  const owner = landOwners(board)[unit.tile];
  if (owner >= 0 && owner !== unit.civ) return 'This land belongs to another realm.';
  return null;
}

/** The next unused name on a leader's list: the capital, then the rest, then "New" and so on. */
export function nextCityName(state: Pick<GameState, 'civs' | 'cities'>, civ: number): string {
  const { capital, cities } = leaderOf(state.civs[civ].leader);
  const used = new Set(state.cities.map((city) => city.name));
  for (let prefix = ''; ; prefix += 'New ') {
    const name = [capital, ...cities].find((n) => !used.has(prefix + n));
    if (name) return prefix + name;
  }
}
