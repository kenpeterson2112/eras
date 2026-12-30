import { cityAt } from '../cities/land.ts';
import { content, terrainType } from '../content/index.ts';
import { distance } from '../map/hex.ts';
import type { GameState } from '../state.ts';

type Board = Pick<GameState, 'map' | 'cities'>;

/** How many of a civ's units can stand on a tile together. */
export function stackLimit(board: Board, tile: number, civ: number): number {
  const { stacking, cities } = content.rules;
  if (cityAt(board, tile)) return stacking.city;
  const terrain = terrainType(board.map.terrain[tile]);
  const atHome =
    terrain.kind === 'water' &&
    board.cities.some((city) => city.civ === civ && distance(board.map, city.tile, tile) <= cities.radius);
  return atHome ? stacking.homeWaters : terrain.stack;
}
