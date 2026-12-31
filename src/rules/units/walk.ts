import type { GameEvent } from '../commands.ts';
import { unitType } from '../content/index.ts';
import { isLand } from '../map/map.ts';
import { lookAround } from '../sight.ts';
import type { GameState, Unit } from '../state.ts';
import { arrive } from './arrive.ts';
import { shipWithRoom, stepRule } from './movement.ts';

/**
 * Takes a unit along a path planned from what its player can see, through what is really there, until
 * something hidden cuts it short. That never leaves it on a full stack, because the units on it would
 * have seen what is beside them. Changes `state`. Returns the tiles walked, from where it stood, and what was found.
 */
export function walk(state: GameState, unit: Unit, plan: number[]): { path: number[]; found: GameEvent[] } {
  const step = stepRule(state, { ...unit });
  const path = [unit.tile];
  const found: GameEvent[] = [];
  for (const to of plan) {
    const left = step(unit.tile, to, unit.movesLeft);
    if (left === null) break;
    const ship = unitType(unit.type).domain === 'land' && !isLand(state.map, to) ? shipWithRoom(state, unit.civ, to) : undefined;
    unit.tile = to;
    unit.movesLeft = left;
    // Whoever is on a ship waits there until told to go ashore.
    if (ship) {
      unit.aboard = ship.id;
      unit.job = 'stay';
    } else delete unit.aboard;
    for (const passenger of state.units) if (passenger.aboard === unit.id) passenger.tile = to;
    found.push(...arrive(state, unit));
    path.push(to);
    lookAround(state, unit.civ);
  }
  return { path, found };
}
