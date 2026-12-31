import { isCapital, workingBuildings } from '../cities/buildings.ts';
import { content } from '../content/index.ts';
import type { City, GameState } from '../state.ts';
import { total } from './perks.ts';
import { eraOfLink, lockedLinks } from './tree.ts';

/** Share added to a realm's science by completing links: each era's count on its own. */
export function cascade(known: string[]): number {
  const links = lockedLinks(known);
  return total(content.eras, ({ id }) => {
    const count = links.filter((link) => eraOfLink(link) === id).length;
    return Math.max(0, ...Object.entries(content.rules.research.cascade).map(([needed, share]) => (count >= Number(needed) ? share : 0)));
  });
}

/** The beakers all of a civ's cities make in a turn. */
export function scienceOf(board: Pick<GameState, 'cities' | 'research'>, civ: number): number {
  const mine = board.cities.filter((city) => city.civ === civ);
  const { capital, perCity, perCitizen } = content.rules.research.science;
  const from = (city: City) =>
    (perCity + perCitizen * city.size + (isCapital(city) ? capital : 0)) * (1 + total(workingBuildings(city), ({ science = 0 }) => science));
  const made = Math.floor(total(mine, from) + 1e-9);
  // Rounded up, as a few percent of a young realm's science is less than one beaker.
  return made + Math.ceil(made * cascade(board.research[civ]?.known ?? []) - 1e-9);
}
