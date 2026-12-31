import { cityAt } from '../cities/land.ts';
import { content, terrainType, unitType } from '../content/index.ts';
import type { UnitType } from '../content/index.ts';
import { neighbours } from '../map/hex.ts';
import { isLand, riverBetween } from '../map/map.ts';
import type { GameMap } from '../map/map.ts';
import type { Fog } from '../sight.ts';
import { isFor, perksOf, total } from '../research/perks.ts';
import type { GameState, Unit } from '../state.ts';
import { stackLimit } from './stacking.ts';

/** What a move is worked out from. With fog, only tiles the civ has seen count as known. */
type Board = Pick<GameState, 'map' | 'cities' | 'units' | 'works'> & { fog?: Fog[] };

/** Whether this kind of unit can be on a tile at all. A seen tile tells whether it is by the coast, even if the land beside it is still unseen. */
export function canStandOn(map: GameMap, type: UnitType, tile: number): boolean {
  const { onlyFor } = terrainType(map.terrain[tile]);
  if (onlyFor && !onlyFor.includes(type.kind)) return false;
  if (type.domain === 'land') return isLand(map, tile);
  return !isLand(map, tile) && (!type.coastOnly || neighbours(map, tile).some((n) => isLand(map, n)));
}

/** How many tiles each tile is from the nearest of some others, going only where this kind of unit can. */
export function stepsFrom(map: GameMap, type: UnitType, tiles: number[]): number[] {
  const steps = new Array<number>(map.terrain.length).fill(Infinity);
  const open = [...tiles];
  for (const tile of open) steps[tile] = 0;
  for (const tile of open)
    for (const next of neighbours(map, tile))
      if (steps[next] === Infinity && canStandOn(map, type, next)) {
        steps[next] = steps[tile] + 1;
        open.push(next);
      }
  return steps;
}

/** Whether a road runs through a tile. Every city has roads to its gates. */
export const hasRoad = (board: Pick<Board, 'cities' | 'works'>, tile: number) => !!board.works[tile]?.road || !!cityAt(board, tile);

/** A ship of this civ on a tile with room for one more, if there is one. */
export const shipWithRoom = ({ units }: Pick<Board, 'units'>, civ: number, tile: number): Unit | undefined =>
  units.find(
    (ship) =>
      ship.tile === tile && ship.civ === civ && units.filter((u) => u.aboard === ship.id).length < (unitType(ship.type).carries ?? 0),
  );

/** The moves a unit begins a turn with where it stands. */
export function movesFor(board: Pick<GameState, 'cities' | 'works' | 'research'>, unit: Unit): number {
  const type = unitType(unit.type);
  if (type.domain !== 'land' || !hasRoad(board, unit.tile)) return type.moves;
  return type.moves + total(perksOf(board, unit.civ, 'road-start'), ({ who, moves }) => (isFor(who, type) ? moves : 0));
}

/** Moves needed to step from one tile to the next. A road carries over any terrain or river. */
export function stepCost(board: Board, type: UnitType, from: number, to: number): number {
  const { map } = board;
  if (type.domain === 'land' && hasRoad(board, from) && hasRoad(board, to)) return content.rules.movement.road;
  const river = !type.ignoresRivers && riverBetween(map, from, to) ? content.rules.movement.riverCrossing : 0;
  return terrainType(map.terrain[to]).moves + river;
}

/** The rule for one step: the moves left after it, or null if it is not allowed. */
export function stepRule(board: Board, unit: Unit): (from: number, to: number, left: number) => number | null {
  const { firstStepAlwaysAllowed, enemyNeighbourEndsMove } = content.rules.movement;
  const { map, fog } = board;
  const type = unitType(unit.type);
  const start = unit.tile;
  const rested = unit.movesLeft >= type.moves;
  const known = (tile: number) => !fog || fog[tile] !== 'unseen';
  const enemies = new Set(board.units.filter((other) => other.civ !== unit.civ).map((other) => other.tile));
  return (from, to, left) => {
    const city = cityAt(board, to);
    if (left <= 0 || !known(to)) return null;
    if (enemies.has(to) || (city && city.civ !== unit.civ)) return null;
    const boards = type.domain === 'land' && !isLand(map, to);
    if (boards ? !shipWithRoom(board, unit.civ, to) : !canStandOn(map, type, to)) return null;
    // Getting on or off a ship takes the rest of the turn.
    if (boards || (type.domain === 'land' && !isLand(map, from))) return 0;
    const cost = stepCost(board, type, from, to);
    if (cost > left && !(from === start && rested && firstStepAlwaysAllowed)) return null;
    const stopped = enemyNeighbourEndsMove && neighbours(map, to).some((n) => enemies.has(n));
    return stopped ? 0 : Math.max(0, left - cost);
  };
}

interface Leg {
  /** The tile before this one. */
  from: number;
  /** Moves left on arrival. */
  left: number;
}

/** The best way to every tile a unit can get to this turn, whether or not it could stop there. */
function explore(board: Board, unit: Unit): Map<number, Leg> {
  const step = stepRule(board, unit);
  const best = new Map<number, Leg>([[unit.tile, { from: unit.tile, left: unit.movesLeft }]]);
  const open = [unit.tile];
  while (open.length) {
    open.sort((a, b) => best.get(a)!.left - best.get(b)!.left);
    const from = open.pop()!;
    for (const to of neighbours(board.map, from)) {
      const left = step(from, to, best.get(from)!.left);
      if (left === null || left <= (best.get(to)?.left ?? -1)) continue;
      best.set(to, { from, left });
      if (!open.includes(to)) open.push(to);
    }
  }
  return best;
}

/** Passing through a full stack is fine; stopping there is not. */
export function hasRoom(board: Board, unit: Unit, tile: number): boolean {
  // Whoever is aboard a ship takes no room on the water, and the step onto it has already found them a place.
  if (unitType(unit.type).domain === 'land' && !isLand(board.map, tile)) return true;
  const friends = board.units.filter((u) => u.tile === tile && u.civ === unit.civ && u.id !== unit.id && u.aboard === undefined);
  return friends.length < stackLimit(board, tile, unit.civ);
}

/**
 * Every tile a unit can end on with the moves it has left, and the moves it
 * would have after. Pass the board as the player sees it, so the answer gives
 * nothing away about what is hidden.
 */
export function reachable(board: Board, unit: Unit): Map<number, number> {
  const out = new Map<number, number>();
  for (const [tile, { left }] of explore(board, unit))
    if (tile !== unit.tile && hasRoom(board, unit, tile)) out.set(tile, left);
  return out;
}

/** The tiles a unit walks through to get somewhere, ending there, or null if it cannot this turn. */
export function pathTo(board: Board, unit: Unit, tile: number): number[] | null {
  const legs = explore(board, unit);
  if (tile === unit.tile || !legs.has(tile) || !hasRoom(board, unit, tile)) return null;
  const path: number[] = [];
  for (let at = tile; at !== unit.tile; at = legs.get(at)!.from) path.unshift(at);
  return path;
}
