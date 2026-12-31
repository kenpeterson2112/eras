import { isCapital, workingBuildings } from '../cities/buildings.ts';
import { content } from '../content/index.ts';
import { neighbours } from '../map/hex.ts';
import type { City, GameState } from '../state.ts';
import { hasRoad } from '../units/movement.ts';
import { perksOf, total } from './perks.ts';
import { eraOfLink, lockedLinks } from './tree.ts';

type Board = Pick<GameState, 'map' | 'cities' | 'works' | 'research'>;

/** The tiles that roads join to a civ's capital. */
function roadsFromCapital(board: Board, civ: number): Set<number> {
  const capital = board.cities.find((city) => city.civ === civ && isCapital(city));
  const reached = new Set(capital ? [capital.tile] : []);
  for (const tile of reached) for (const next of neighbours(board.map, tile)) if (hasRoad(board, next)) reached.add(next);
  return reached;
}

/** Share added to a realm's science by completing links: each era's count on its own. */
export function cascade(known: string[]): number {
  const links = lockedLinks(known);
  return total(content.eras, ({ id }) => {
    const count = links.filter((link) => eraOfLink(link) === id).length;
    return Math.max(0, ...Object.entries(content.rules.research.cascade).map(([needed, share]) => (count >= Number(needed) ? share : 0)));
  });
}

/** The beakers all of a civ's cities make in a turn. */
export function scienceOf(board: Board, civ: number): number {
  const mine = board.cities.filter((city) => city.civ === civ);
  const { capital, perCity, perCitizen } = content.rules.research.science;
  const perks = perksOf(board, civ, 'science');
  const linked = perks.some((perk) => perk.in === 'linked') ? roadsFromCapital(board, civ) : new Set<number>();
  const from = (city: City) => {
    const buildings = workingBuildings(city);
    const has = (place: string) =>
      place === 'capital'
        ? isCapital(city)
        : place === 'linked'
          ? !isCapital(city) && linked.has(city.tile)
          : buildings.some(({ id }) => id === place);
    const made = perCity + perCitizen * city.size + (isCapital(city) ? capital : 0) + total(perks, (perk) => (has(perk.in) ? perk.amount : 0));
    return made * (1 + total(buildings, ({ science = 0 }) => science));
  };
  const more = total(perksOf(board, civ, 'science-share'), ({ share }) => share) + cascade(board.research[civ]?.known ?? []);
  const made = Math.floor(total(mine, from) + 1e-9);
  // Rounded up, as a few percent of a young realm's science is less than one beaker.
  return made + Math.ceil(made * more - 1e-9);
}
