import { content, improvementType, terrainType, unitType } from '../content/index.ts';
import { tilesWithin } from '../map/hex.ts';
import type { GameMap } from '../map/map.ts';
import { perksOf, total } from '../research/perks.ts';
import type { City, GameState } from '../state.ts';
import { workingBuildings } from './buildings.ts';
import { eats, isFullGrown } from './growth.ts';
import { landOwners } from './land.ts';

export interface Yield {
  food: number;
  wood: number;
  ore: number;
}
const RESOURCES = ['food', 'wood', 'ore'] as const;
/** What food is worth to a city that is short of it: more than any mix of wood and ore. */
const HUNGER = 1000;
const NOTHING: Yield = { food: 0, wood: 0, ore: 0 };

export function sum(...yields: Partial<Yield>[]): Yield {
  const out = { ...NOTHING };
  for (const add of yields) for (const key of RESOURCES) out[key] += add[key] ?? 0;
  return out;
}

type Board = Pick<GameState, 'map' | 'cities' | 'units' | 'works' | 'research'>;

/** What a tile gives whoever works it, with its river, its improvement and a worker staying on it. */
export function tileYield({ map, works, units }: Omit<Board, 'cities' | 'research'>, tile: number): Yield {
  const { food, wood, ore } = terrainType(map.terrain[tile]);
  const parts: Partial<Yield>[] = [{ food, wood, ore }];
  if (map.riverEdges[tile]) parts.push({ food: content.rules.yields.riverFood });
  const built = works[tile]?.improvement;
  if (built) {
    const { adds, workerAdds } = improvementType(built);
    parts.push(adds);
    if (workerAdds && units.some((unit) => unit.tile === tile && isWorkingLand(unit))) parts.push(workerAdds);
  }
  return sum(...parts);
}

/** A worker told to stay adds to what the tile's improvement gives. */
export const isWorkingLand = (unit: GameState['units'][number]) => unit.job === 'stay' && !!unitType(unit.type).improvesLand;

/** What a tile gives one city, counting its buildings, and a decent start on its own tile. */
export function yieldFor(board: Omit<Board, 'cities' | 'research'>, city: City, tile: number): Yield {
  const terrain = board.map.terrain[tile];
  const extras = workingBuildings(city).flatMap(({ tiles }) => (tiles?.on.includes(terrain) ? [tiles.adds] : []));
  const out = sum(tileYield(board, tile), ...extras);
  if (tile !== city.tile) return out;
  const least = content.rules.cities.centreAtLeast;
  return {
    food: Math.max(out.food, least.food),
    wood: Math.max(out.wood, least.wood),
    ore: Math.max(out.ore, least.ore),
  };
}

/** Tiles that a city's citizens could work: its own land in reach, apart from the tiles cities stand on. */
export function workable(board: Pick<GameState, 'map' | 'cities'>, city: City, owners = landOwners(board)): number[] {
  return tilesWithin(board.map, city.tile, content.rules.cities.radius).filter(
    (tile) => owners[tile] === city.civ && !board.cities.some((other) => other.tile === tile),
  );
}

/**
 * Which tiles each of a civ's cities works, one per citizen, by city id. The
 * player's picks come first. The other citizens choose the best that is left,
 * food first until the city has enough.
 */
export function workedTiles(board: Board, civ: number, owners = landOwners(board)): Map<number, number[]> {
  const mine = board.cities.filter((city) => city.civ === civ);
  const taken = new Set<number>();
  const out = new Map<number, number[]>();
  const open = new Map(mine.map((city) => [city.id, workable(board, city, owners)]));
  for (const city of mine) {
    const pinned = city.pins.filter((tile) => open.get(city.id)!.includes(tile) && !taken.has(tile)).slice(0, city.size);
    pinned.forEach((tile) => taken.add(tile));
    out.set(city.id, pinned);
  }
  for (const city of mine) {
    const focus = content.rules.citizens.focus[city.focus];
    const tiles = out.get(city.id)!;
    const choices = open.get(city.id)!.filter((tile) => !taken.has(tile)).map((tile) => ({ tile, gives: yieldFor(board, city, tile) }));
    let total = sum(...[city.tile, ...tiles].map((tile) => yieldFor(board, city, tile)));
    // Spare food is wasted on a city that cannot grow.
    const enough = eats(city) + (isFullGrown(city) ? 0 : focus.spareFood);
    while (tiles.length < city.size && choices.length) {
      const hungry = total.food < enough;
      // Whichever of wood and ore the city makes less of counts for more.
      const lean = (total.ore + 1) / (total.wood + total.ore + 2);
      const worth = ({ gives }: (typeof choices)[number]) =>
        gives.food * (hungry ? HUNGER : focus.food) + gives.wood * focus.wood * lean * 2 + gives.ore * focus.ore * (1 - lean) * 2;
      const best = choices.reduce((a, b) => (worth(b) > worth(a) ? b : a));
      choices.splice(choices.indexOf(best), 1);
      tiles.push(best.tile);
      taken.add(best.tile);
      total = sum(total, best.gives);
    }
  }
  return out;
}

/** What a city makes in a turn from the tiles it works, before its citizens eat. */
export function cityYield(board: Omit<Board, 'cities'>, city: City, worked: number[]): Yield {
  const raw = sum(...[city.tile, ...worked].map((tile) => yieldFor(board, city, tile)));
  const mines = total(perksOf(board, city.civ, 'mines'), ({ share }) => share);
  const mined = total(worked.filter((tile) => board.works[tile]?.improvement === 'mine'), (tile) => yieldFor(board, city, tile).ore);
  // Rounded up, or a city with one mine would gain nothing.
  raw.ore += Math.ceil(mines * mined - 1e-9);
  const more = sum(...workingBuildings(city).map((building) => building.more ?? {}));
  const whole = (key: keyof Yield) => Math.floor(raw[key] * (1 + more[key]) + 1e-9);
  return { food: whole('food'), wood: whole('wood'), ore: whole('ore') };
}

export const touchesWater = (map: GameMap, tile: number) =>
  tilesWithin(map, tile, 1).some((n) => terrainType(map.terrain[n]).kind === 'water');
