import { content, unitType } from '../content/index.ts';
import type { GameState, Unit } from '../state.ts';

/** Whether this kind of unit is there to fight, rather than to settle, build or explore. */
export const canFight = (unit: Pick<Unit, 'type'>) => unitType(unit.type).attack > 0;

/** Gives a fighter points for what it has done. Changes `unit`. Returns whether it rose a level. */
export function learn({ civs }: GameState, unit: Unit, points: number): boolean {
  const civ = civs[unit.civ];
  // Barbarians never get better, and nobody can be ahead of the era their civ is in.
  if (!civ || !canFight(unit)) return false;
  unit.experience += points;
  const highest = content.eras.find((era) => era.id === civ.era)!.veteranLevel;
  const next = content.rules.veterans.levelsAt[unit.veteran];
  if (unit.veteran >= highest || next === undefined || unit.experience < next) return false;
  unit.veteran++;
  return true;
}
