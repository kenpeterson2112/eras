import type { PlayerView } from '../sight.ts';
import type { Unit } from '../state.ts';

type Units = Pick<PlayerView, 'units' | 'civ'>;

/** New units go before the rest, and older ones before younger. */
const turnOrder = (a: Unit, b: Unit) => Number(!!b.fresh) - Number(!!a.fresh) || a.id - b.id;

/** The player's units that can still move and have not been told to stay, work or go somewhere, in the order they take their turns. */
export const waitingUnits = ({ units, civ }: Units): Unit[] =>
  units.filter((unit) => unit.civ === civ && unit.movesLeft > 0 && !unit.job && unit.goal === undefined).sort(turnOrder);

/** Whose go it is after this unit: the next one waiting, then round to the first again. */
export function nextWaiting(view: Units, after?: number): Unit | undefined {
  const others = waitingUnits(view).filter((unit) => unit.id !== after);
  const last = view.units.find((unit) => unit.id === after);
  return (last && others.find((unit) => turnOrder(last, unit) < 0)) ?? others[0];
}
