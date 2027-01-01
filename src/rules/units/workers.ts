import { landOwners } from '../cities/land.ts';
import { content, improvementType, terrainType, unitType } from '../content/index.ts';
import { isLand } from '../map/map.ts';
import type { Learned } from '../research/perks.ts';
import { isUnlocked } from '../research/tree.ts';
import { perksOf, total } from '../research/perks.ts';
import type { GameState, Unit, Works } from '../state.ts';

type Board = Pick<GameState, 'map' | 'cities' | 'works' | 'research'>;

/** A unit's level from its experience, starting at 1. */
export const workerLevel = ({ experience }: Unit) =>
  1 + content.rules.workers.levelsAt.filter((needed) => experience >= needed).length;

/** Turns of work one worker does on something in a turn. */
const workerSpeed = (board: Learned, unit: Unit, id: string) =>
  (1 + content.rules.workers.speedPerLevel * (workerLevel(unit) - 1)) *
  (1 + total(perksOf(board, unit.civ, 'work-speed'), ({ on, share }) => (on.includes(id) ? share : 0)));

/** Whether a tile already has something, or what has since been built over it. */
const isDone = (works: Works | undefined, id: string): boolean => {
  if (improvementType(id).road) return !!works?.road;
  if (!works?.improvement) return false;
  return works.improvement === id || improvementType(works.improvement).over === id;
};

/** Why a worker cannot build something where it stands, or null if it can. */
export function whyNotImprove(board: Board, unit: Unit, id: string): string | null {
  const { on, over, name } = improvementType(id);
  const terrain = board.map.terrain[unit.tile];
  if (!unitType(unit.type).improvesLand) return `${unitType(unit.type).name} cannot improve land.`;
  if (!isUnlocked(board.research[unit.civ].known, improvementType(id))) return `Nobody here knows ${name.toLowerCase()} yet.`;
  if (!isLand(board.map, unit.tile)) return 'There is no land here to work.';
  if (board.cities.some((city) => city.tile === unit.tile)) return 'The city already fills this tile.';
  if (isDone(board.works[unit.tile], id)) return `This land already has that.`;
  if (over && board.works[unit.tile]?.improvement !== over) return `${name} goes over a ${improvementType(over).name.toLowerCase()}.`;
  if (on && !on.includes(terrain)) return `A ${name.toLowerCase()} cannot go on ${terrainType(terrain).name.toLowerCase()}.`;
  const owner = landOwners(board)[unit.tile];
  if (owner >= 0 && owner !== unit.civ) return 'This land belongs to another realm.';
  if (unit.movesLeft <= 0) return 'No moves left. Start next turn.';
  return null;
}

/** Turns of work an improvement takes a realm's workers. */
const workFor = (board: Learned, civ: number, id: string) =>
  Math.max(1, improvementType(id).work - total(perksOf(board, civ, 'work'), ({ on, turns }) => (on.includes(id) ? turns : 0)));

/** Turns this worker needs on its own to finish something here. */
export function turnsToImprove(board: Learned & Pick<GameState, 'works'>, unit: Unit, id: string): number {
  const left = workFor(board, unit.civ, id) - (board.works[unit.tile]?.begun?.[id] ?? 0);
  return Math.max(1, Math.ceil(left / workerSpeed(board, unit, id) - 1e-9));
}

/** One turn of work by all of a civ's workers. Changes `state`. Returns what was finished. */
export function workLand(state: GameState, civ: number): { tile: number; improvement: string; levelled: boolean }[] {
  const finished = [];
  for (const unit of state.units) {
    const id = unit.job;
    if (unit.civ !== civ || !id || !content.improvements.some((improvement) => improvement.id === id)) continue;
    const { begun = {}, ...works } = state.works[unit.tile] ?? {};
    const done = (begun[id] ?? 0) + workerSpeed(state, unit, id);
    if (done < workFor(state, civ, id) - 1e-9) {
      state.works[unit.tile] = { ...works, begun: { ...begun, [id]: done } };
      continue;
    }
    const { [id]: _, ...rest } = begun;
    state.works[unit.tile] = {
      ...works,
      ...(improvementType(id).road ? { road: true } : { improvement: id }),
      ...(Object.keys(rest).length ? { begun: rest } : {}),
    };
    // Everyone who was on the job learns from it.
    let levelled = false;
    for (const crew of state.units) {
      if (crew.tile !== unit.tile || crew.civ !== civ || crew.job !== id) continue;
      const before = workerLevel(crew);
      crew.experience++;
      delete crew.job;
      levelled ||= workerLevel(crew) > before;
    }
    finished.push({ tile: unit.tile, improvement: id, levelled });
  }
  return finished;
}
