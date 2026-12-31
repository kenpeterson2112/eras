import { content } from '../content/index.ts';
import { perksOf, total } from '../research/perks.ts';
import type { Learned } from '../research/perks.ts';
import type { City } from '../state.ts';
import { workingBuildings } from './buildings.ts';

/** Food for the next citizen, before any discount. */
function fullBox(size: number): number {
  const { firstBox, perSize, steepAboveSize, steepStep } = content.rules.growth;
  const beyond = Math.max(0, size - steepAboveSize);
  return firstBox + perSize * (size - 1) + (steepStep * beyond * (beyond + 1)) / 2;
}

const most = (city: City, perk: 'growthDiscount' | 'pantryShare') =>
  Math.max(0, ...workingBuildings(city).map((building) => building[perk] ?? 0));

/** Food this city has to save for its next citizen. */
export const foodBox = (city: City) => Math.ceil(fullBox(city.size) * (1 - most(city, 'growthDiscount')));

/** Food its Granary can keep for hard times. */
export function pantrySize(board: Learned, city: City): number {
  const more = total(perksOf(board, city.civ, 'pantry'), ({ share }) => share);
  const plain = Math.floor(fullBox(city.size) * most(city, 'pantryShare'));
  return plain + Math.ceil(plain * more - 1e-9);
}

export const isFullGrown = (city: City) => city.size >= content.rules.cities.sizeCapWithoutAqueduct;

/** What a city eats in a turn. */
export const eats = (city: City) => city.size * content.rules.growth.eatsPerCitizen;

/** Turns until the city grows, or null if it will not. */
export function turnsToGrow(city: City, spare: number): number | null {
  return spare <= 0 || isFullGrown(city) ? null : Math.max(1, Math.ceil((foodBox(city) - city.food) / spare));
}

/** Feeds a city for one turn, and grows or shrinks it. Changes `city`. Returns the change in size. */
export function feed(board: Learned, city: City, made: number): number {
  let spare = made - eats(city);
  if (spare < 0) {
    for (const store of ['pantry', 'food'] as const) {
      const used = Math.min(city[store], -spare);
      city[store] -= used;
      spare += used;
    }
    if (spare === 0 || city.size === 1) return 0;
    city.size--;
    return -1;
  }
  city.food += spare;
  const box = foodBox(city);
  if (city.food < box) return 0;
  const grows = !isFullGrown(city);
  // What the box has no room for goes to the pantry first, then to the next box.
  let extra = city.food - box;
  const kept = Math.min(extra, pantrySize(board, city) - city.pantry);
  if (kept > 0) {
    city.pantry += kept;
    extra -= kept;
  }
  city.food = grows ? extra : box;
  if (!grows) return 0;
  city.size++;
  return 1;
}
