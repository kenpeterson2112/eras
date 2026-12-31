import type { PlayerView } from '../sight.ts';
import type { Unit } from '../state.ts';

/** The player's units that can still move and have not been told to stay or work, oldest first. */
export const waitingUnits = ({ units, civ }: Pick<PlayerView, 'units' | 'civ'>): Unit[] =>
  units.filter((unit) => unit.civ === civ && unit.movesLeft > 0 && !unit.job).sort((a, b) => a.id - b.id);

/** Whose go it is after this unit: the next oldest that is waiting, then round to the oldest again. */
export function nextWaiting(view: Pick<PlayerView, 'units' | 'civ'>, after = -1): Unit | undefined {
  const others = waitingUnits(view).filter((unit) => unit.id !== after);
  return others.find((unit) => unit.id > after) ?? others[0];
}
