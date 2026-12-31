import { atWar } from '../combat/battle.ts';
import type { GameEvent } from '../commands.ts';
import { content, unitType } from '../content/index.ts';
import { distance, neighbours } from '../map/hex.ts';
import { isLand } from '../map/map.ts';
import { playerView } from '../sight.ts';
import type { PlayerView } from '../sight.ts';
import type { GameState, Unit } from '../state.ts';
import { canStandOn, pathTo, reachable, shipWithRoom, stepCost } from './movement.ts';
import { walk } from './walk.ts';

/** What a trip is planned from: only what its player knows. */
type Known = Pick<PlayerView, 'map' | 'cities' | 'units' | 'works' | 'fog'>;

/** What one step of a trip takes. Land nobody has seen is taken for open ground until the unit gets there. */
function costOf(board: Known, unit: Unit, from: number, to: number): number {
  const type = unitType(unit.type);
  if (board.fog[from] === 'unseen' || board.fog[to] === 'unseen') return 1;
  // Getting on or off a ship takes a whole turn, and so does the hardest step a rested unit can take.
  if (type.domain === 'land' && !(isLand(board.map, from) && isLand(board.map, to))) return type.moves;
  return Math.min(type.moves, stepCost(board, type, from, to));
}

/** The moves it takes to get to a goal, from every tile that has a way there. */
function movesToGo(board: Known, unit: Unit, goal: number): Map<number, number> {
  const { map, fog } = board;
  const type = unitType(unit.type);
  const blocked = new Set([...board.units, ...board.cities].filter(({ civ }) => civ !== unit.civ).map(({ tile }) => tile));
  const known = (tile: number) => fog[tile] !== 'unseen';
  const open = (tile: number) =>
    !blocked.has(tile) &&
    (!known(tile) ||
      canStandOn(map, type, tile) ||
      (tile === goal && type.domain === 'land' && !isLand(map, tile) && !!shipWithRoom(board, unit.civ, tile)));
  const best = new Map<number, number>();
  if (fog[goal] === undefined || !open(goal)) return best;
  best.set(goal, 0);
  // Tiles wait in rows by whole moves, so the nearest are always looked at first.
  const rows: number[][] = [[goal]];
  for (let row = 0; row < rows.length; row++)
    for (const to of rows[row] ?? []) {
      const gone = best.get(to)!;
      if (Math.floor(gone) < row) continue;
      for (const from of neighbours(map, to)) {
        if (from !== unit.tile && !open(from)) continue;
        const moves = gone + costOf(board, unit, from, to);
        if (moves >= (best.get(from) ?? Infinity)) continue;
        best.set(from, moves);
        (rows[Math.floor(moves)] ??= []).push(from);
      }
    }
  return best;
}

/** The tiles between a unit and a goal any number of turns away, ending there, or null if no way is known. */
export function routeTo(board: Known, unit: Unit, goal: number): number[] | null {
  const toGo = movesToGo(board, unit, goal);
  if (goal === unit.tile || !toGo.has(unit.tile)) return null;
  const route: number[] = [];
  for (let at = unit.tile; at !== goal; route.push(at)) {
    const through = (tile: number) => (toGo.get(tile) ?? Infinity) + costOf(board, unit, at, tile);
    at = neighbours(board.map, at).reduce((a, b) => (through(b) < through(a) ? b : a));
  }
  return route;
}

/** How many turns from now a unit gets to the end of a route, if nothing stops it. 0 means this turn. */
export function turnsAlong(board: Known, unit: Unit, route: number[]): number {
  const { moves } = unitType(unit.type);
  let [turns, left, from] = [0, unit.movesLeft, unit.tile];
  for (const to of route) {
    const cost = costOf(board, unit, from, to);
    if (cost > left) {
      turns++;
      left = moves;
    }
    left -= cost;
    from = to;
  }
  return turns;
}

/** Takes a unit as far towards its goal as it can get this turn. Changes `state`. */
export function travel(state: GameState, unit: Unit): GameEvent[] {
  const { civ } = unit;
  const goal = unit.goal!;
  const rested = unit.movesLeft === unitType(unit.type).moves;
  const path = [unit.tile];
  const found: GameEvent[] = [];
  while (unit.tile !== goal) {
    // What the last stretch brought into sight may change the way.
    const view = playerView(state, civ);
    const toGo = movesToGo(view, unit, goal);
    const far = (tile: number) => toGo.get(tile) ?? Infinity;
    let [to, most] = [unit.tile, 0];
    for (const [tile, left] of reachable(view, unit))
      if (far(tile) < far(to) || (to !== unit.tile && far(tile) === far(to) && left > most)) [to, most] = [tile, left];
    if (to === unit.tile) break;
    const stretch = walk(state, unit, pathTo(view, unit, to)!);
    found.push(...stretch.found);
    if (stretch.path.length < 2) break;
    path.push(...stretch.path.slice(1));
  }
  const events: GameEvent[] = path.length > 1 ? [{ type: 'moved', unit: unit.id, path, stopped: false }, ...found] : [];
  if (unit.tile === goal) delete unit.goal;
  else if (rested && path.length < 2) {
    delete unit.goal;
    events.push({ type: 'halted', civ, unit: unit.id, reason: 'blocked' });
  }
  return events;
}

/** Whether a unit has enemies on the prowl near it. Dug in, they are no threat to anyone passing by. */
const enemiesNear = ({ map, units }: Known, unit: Unit): boolean =>
  units.some(
    (other) =>
      atWar(other.civ, unit.civ) && other.job !== 'fortify' &&
      distance(map, other.tile, unit.tile) <= content.rules.movement.enemiesNear,
  );

/** Wakes a civ's sentries that have enemies near, as its turn begins. Changes `state`. */
export function wakeSentries(state: GameState, civ: number): GameEvent[] {
  const sentries = state.units.filter((unit) => unit.civ === civ && unit.job === 'sentry');
  if (!sentries.length) return [];
  const view = playerView(state, civ);
  return sentries
    .filter((unit) => enemiesNear(view, unit))
    .map((unit) => {
      delete unit.job;
      return { type: 'woken', civ, unit: unit.id };
    });
}

/** Moves every unit of a civ that is on its way somewhere, as its turn begins. Changes `state`. */
export function travelOn(state: GameState, civ: number): GameEvent[] {
  return state.units
    .filter((unit) => unit.civ === civ && unit.goal !== undefined)
    .flatMap((unit): GameEvent[] => {
      // Nothing can attack a ship yet.
      const wary = unitType(unit.type).domain === 'land' && enemiesNear(playerView(state, civ), unit);
      if (!wary) return travel(state, unit);
      delete unit.goal;
      return [{ type: 'halted', civ, unit: unit.id, reason: 'danger' }];
    });
}
