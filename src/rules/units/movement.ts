import { cityAt } from '../cities/land.ts';
import { content, terrainType, unitType } from '../content/index.ts';
import type { UnitType } from '../content/index.ts';
import { neighbours } from '../map/hex.ts';
import { isLand, riverBetween } from '../map/map.ts';
import type { GameMap } from '../map/map.ts';
import type { GameState, Unit } from '../state.ts';
import { stackLimit } from './stacking.ts';

type Board = Pick<GameState, 'map' | 'cities' | 'units'>;

/** Whether this kind of unit can be on a tile at all. */
export function canStandOn(map: GameMap, type: UnitType, tile: number): boolean {
  if (type.domain === 'land') return isLand(map, tile);
  return !isLand(map, tile) && (!type.coastOnly || neighbours(map, tile).some((n) => isLand(map, n)));
}

/** Moves needed to step from one tile to the next. */
export function stepCost(map: GameMap, type: UnitType, from: number, to: number): number {
  const river = !type.ignoresRivers && riverBetween(map, from, to) ? content.rules.movement.riverCrossing : 0;
  return terrainType(map.terrain[to]).moves + river;
}

/**
 * Every tile a unit can end on with the moves it has left, and the moves it
 * would have after. Pass the board as the player sees it, so the answer gives
 * nothing away about what is hidden.
 */
export function reachable(board: Board, unit: Unit): Map<number, number> {
  const { firstStepAlwaysAllowed, enemyNeighbourEndsMove } = content.rules.movement;
  const { map } = board;
  const type = unitType(unit.type);
  const friends = new Map<number, number>();
  const enemies = new Set<number>();
  for (const other of board.units)
    if (other.civ !== unit.civ) enemies.add(other.tile);
    else if (other.id !== unit.id) friends.set(other.tile, (friends.get(other.tile) ?? 0) + 1);

  const best = new Map([[unit.tile, unit.movesLeft]]);
  const open = [unit.tile];
  while (open.length) {
    open.sort((a, b) => best.get(a)! - best.get(b)!);
    const from = open.pop()!;
    const left = best.get(from)!;
    if (left <= 0) continue;
    const rested = from === unit.tile && unit.movesLeft === type.moves;
    for (const to of neighbours(map, from)) {
      const city = cityAt(board, to);
      if (!canStandOn(map, type, to) || enemies.has(to) || (city && city.civ !== unit.civ)) continue;
      const cost = stepCost(map, type, from, to);
      if (cost > left && !(rested && firstStepAlwaysAllowed)) continue;
      const stopped = enemyNeighbourEndsMove && neighbours(map, to).some((n) => enemies.has(n));
      const after = stopped ? 0 : Math.max(0, left - cost);
      if (after <= (best.get(to) ?? -1)) continue;
      best.set(to, after);
      if (!open.includes(to)) open.push(to);
    }
  }
  best.delete(unit.tile);
  // Passing through a full stack is fine; stopping there is not.
  for (const [tile, count] of friends) if (count >= stackLimit(board, tile, unit.civ)) best.delete(tile);
  return best;
}
