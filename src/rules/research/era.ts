import { workingBuildings } from '../cities/buildings.ts';
import { landOwners } from '../cities/land.ts';
import { content, unitType } from '../content/index.ts';
import type { GameState } from '../state.ts';
import { total } from './perks.ts';
import { faceLevels, techsOf } from './tree.ts';

type Board = Pick<GameState, 'map' | 'cities' | 'units' | 'works' | 'research'>;

/** One thing a realm needs to leave an era. */
interface Goal {
  have: number;
  need: number;
}

export interface EraProgress {
  faces: ({ face: ReturnType<typeof faceLevels>[number]['face'] } & Goal)[];
  /** Shares of the era's beakers. */
  beakers: Goal;
  units: Goal;
  buildings: Goal;
  /** Farms and mines. */
  improvements: Goal;
  ready: boolean;
}

/** How far a realm has got with leaving an era. An era whose techs are still to come cannot be left. */
export function eraProgress(board: Board, civ: number, era: string): EraProgress {
  const { eraExitLevelOnEveryFace, eraExitBeakerShare, eraExitUnits, eraExitBuildings, eraExitImprovements } = content.rules.research;
  const { known, spent } = board.research[civ];
  const techs = techsOf(era);
  const learned = total(techs, ({ id, beakers }) => (known.includes(id) ? beakers : (spent[id] ?? 0)));
  const owners = landOwners(board);
  const goals = {
    faces: faceLevels(known, era).map(({ face, level }) => ({ face, have: level, need: eraExitLevelOnEveryFace })),
    beakers: { have: techs.length ? learned / total(techs, ({ beakers }) => beakers) : 0, need: eraExitBeakerShare },
    units: { have: board.units.filter((unit) => unit.civ === civ && unitType(unit.type).era === era).length, need: eraExitUnits },
    buildings: {
      have: board.cities.filter((city) => city.civ === civ).flatMap(workingBuildings).filter((building) => building.era === era).length,
      need: eraExitBuildings,
    },
    improvements: {
      have: Object.entries(board.works).filter(([tile, { improvement }]) => improvement && owners[Number(tile)] === civ).length,
      need: eraExitImprovements,
    },
  };
  const all: Goal[] = [...goals.faces, goals.beakers, goals.units, goals.buildings, goals.improvements];
  return { ...goals, ready: techs.length > 0 && all.every(({ have, need }) => have >= need) };
}

/** The era after this one, or undefined for the last. */
export const nextEra = (era: string) => content.eras[content.eras.findIndex(({ id }) => id === era) + 1];
