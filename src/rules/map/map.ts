import { content, terrainType } from '../content/index.ts';
import { directionTo } from './hex.ts';
import type { Corner, Grid } from './hex.ts';

/** The world of one game. Plain data, so it saves as it is. */
export interface GameMap extends Grid {
  /** The terrain id of each tile. */
  terrain: string[];
  /** Each river as the corners it runs through, from source to mouth. */
  rivers: Corner[][];
  /** Which edges of each tile carry a river: bit d is the edge facing direction d. */
  riverEdges: number[];
}

export const isLand = (map: GameMap, tile: number) => terrainType(map.terrain[tile]).kind === 'land';

export function riverBetween(map: GameMap, a: number, b: number): boolean {
  const d = directionTo(map, a, b);
  return d >= 0 && (map.riverEdges[a] & (1 << d)) !== 0;
}

export interface TileYield {
  food: number;
  wood: number;
  ore: number;
}

/** What a tile gives when worked, before anything is built on it. */
export function tileYield(map: GameMap, tile: number): TileYield {
  const { food, wood, ore } = terrainType(map.terrain[tile]);
  return { food: food + (map.riverEdges[tile] ? content.rules.yields.riverFood : 0), wood, ore };
}
