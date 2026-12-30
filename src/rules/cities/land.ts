import { content } from '../content/index.ts';
import { distance, tileCount, tilesWithin } from '../map/hex.ts';
import type { City, GameState } from '../state.ts';

export const cityAt = (state: Pick<GameState, 'cities'>, tile: number): City | undefined =>
  state.cities.find((city) => city.tile === tile);

/** The civ that holds each tile, or -1. Contested tiles go to the nearest city, then the older one. */
export function landOwners(state: Pick<GameState, 'map' | 'cities'>): number[] {
  const owner = new Array<number>(tileCount(state.map)).fill(-1);
  const nearest = new Array<number>(owner.length).fill(Infinity);
  for (const city of state.cities)
    for (const tile of tilesWithin(state.map, city.tile, content.rules.cities.radius)) {
      const away = distance(state.map, city.tile, tile);
      if (away < nearest[tile]) {
        nearest[tile] = away;
        owner[tile] = city.civ;
      }
    }
  return owner;
}
