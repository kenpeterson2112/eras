import { whyNotFound } from '../rules/cities/found.ts';
import { content, terrainType, unitType } from '../rules/content/index.ts';
import { distance, tilesWithin } from '../rules/map/hex.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { Unit } from '../rules/state.ts';
import { best, walks } from './orders.ts';
import type { Orders } from './orders.ts';

/** The furthest from home it settles, in steps. */
const FAR = 12;
/** What one step of the way takes off a site's worth. */
const STEP = 1.5;

/** The food, wood and ore a new city could reach that nobody holds yet. */
function landWorth({ map, fog, owners }: PlayerView, tile: number): number {
  let worth = 0;
  for (const at of tilesWithin(map, tile, content.rules.cities.radius)) {
    if (fog[at] === 'unseen' || owners[at] >= 0) continue;
    const { food, wood, ore } = terrainType(map.terrain[at]);
    worth += food + wood + ore;
  }
  return worth;
}

const found = new WeakMap<PlayerView, number[]>();

/** Places for new cities within a walk of home, best first, each far enough from the ones before it. */
export function sites(orders: Orders): number[] {
  const { view, civ, cities } = orders;
  const kept = found.get(view);
  if (kept) return kept;
  const { closestTogether, cannotFoundOn } = content.rules.cities;
  const settler = view.units.find((unit) => unit.civ === civ && unitType(unit.type).foundsCities);
  const from = cities.length ? cities.map(({ tile }) => tile) : settler ? [settler.tile] : [];
  const near = new Map<number, number>();
  for (const tile of from)
    for (const [to, steps] of walks(view, { type: 'settlers', tile })) if (steps <= FAR && steps < (near.get(to) ?? Infinity)) near.set(to, steps);
  const open = [...near.keys()].filter(
    (tile) =>
      !cannotFoundOn.includes(view.map.terrain[tile]) &&
      (view.owners[tile] < 0 || view.owners[tile] === civ) &&
      view.cities.every((city) => distance(view.map, city.tile, tile) >= closestTogether) &&
      view.camps.every((camp) => distance(view.map, camp.tile, tile) >= closestTogether),
  );
  const ranked = open.map((tile) => ({ tile, worth: landWorth(view, tile) - STEP * near.get(tile)! })).sort((a, b) => b.worth - a.worth || a.tile - b.tile);
  const picked: number[] = [];
  for (const { tile } of ranked) if (picked.every((other) => distance(view.map, other, tile) >= closestTogether)) picked.push(tile);
  found.set(view, picked);
  return picked;
}

/** Founds a city where the settlers stand, if this is the place, or sends them to one. */
export function settle(orders: Orders, unit: Unit) {
  const { view, cities, units } = orders;
  const can = whyNotFound(view, unit) === null;
  const taken = units.flatMap((other) => (other.id !== unit.id && other.goal !== undefined && unitType(other.type).foundsCities ? [other.goal] : []));
  const steps = walks(view, unit);
  const free = sites(orders).filter((tile) => steps.has(tile) && taken.every((goal) => distance(view.map, goal, tile) >= content.rules.cities.closestTogether));
  // The first city goes up at once, as every start spot is a good one.
  const goal = cities.length ? best(free, (tile) => landWorth(view, tile) - STEP * steps.get(tile)!) : unit.tile;
  if (can && (goal === undefined || goal === unit.tile || landWorth(view, unit.tile) >= landWorth(view, goal) - STEP * steps.get(goal)!))
    orders.give({ type: 'found-city', unit: unit.id });
  else if (goal !== undefined && goal !== unit.tile) orders.give({ type: 'go-to', unit: unit.id, to: goal });
}
