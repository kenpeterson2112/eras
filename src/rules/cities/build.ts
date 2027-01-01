import { buildingType, content, unitType } from '../content/index.ts';
import type { Cost } from '../content/index.ts';
import { addUnit } from '../create.ts';
import { neighbours } from '../map/hex.ts';
import { perksOf, total } from '../research/perks.ts';
import type { Learned } from '../research/perks.ts';
import { isUnlocked } from '../research/tree.ts';
import type { City, GameState, Item, Project, Unit } from '../state.ts';
import { canStandOn } from '../units/movement.ts';
import { stackLimit } from '../units/stacking.ts';
import { repairCost } from './buildings.ts';
import { touchesWater } from './yields.ts';
import type { Yield } from './yields.ts';

export const itemType = ({ kind, id }: Item) => (kind === 'unit' ? unitType(id) : buildingType(id));

/** What an item costs a realm, with what its techs take off. */
export function costOf(board: Learned, civ: number, { kind, id }: Item): Cost {
  if (kind === 'repair') return repairCost(id);
  const cuts = perksOf(board, civ, 'cost').filter((perk) => perk.of === kind && (perk.ids?.includes(id) ?? true));
  const { cost } = itemType({ kind, id });
  const after = (key: 'wood' | 'ore') =>
    // Rounded in the player's favour, so a small saving still counts on a cheap unit.
    Math.floor(cost[key] * (1 - total(cuts, ({ share, only }) => (only && only !== key ? 0 : share))) + 1e-9);
  return { wood: after('wood'), ore: after('ore') };
}

const sameItem = (a: Item, b: Item) => a.kind === b.kind && a.id === b.id;

/** How many projects a city works on at once. */
export const buildSlots = ({ size }: City) => content.rules.cities.buildSlotSizes.filter((needed) => size >= needed).length;

/** The size that brings the next build slot, or null if there are no more. */
export const nextSlotAt = ({ size }: City) => content.rules.cities.buildSlotSizes.find((needed) => size < needed) ?? null;

/** How much wood, and how much ore, a city can keep. */
export const storeSize = ({ size }: City) => content.rules.building.store + content.rules.building.storePerSize * size;

/** Everything a city could ever start here, in the order of the data files. */
export function buildable(board: Learned & Pick<GameState, 'map'>, city: City): Item[] {
  const coastal = touchesWater(board.map, city.tile);
  const { known } = board.research[city.civ];
  const won = perksOf(board, city.civ, 'trains').map((perk) => perk.unit);
  const units = content.units.filter((unit) => !unit.waitsFor && isUnlocked(known, unit) && (!unit.prize || won.includes(unit.id)) && (unit.domain === 'land' || coastal));
  const buildings = content.buildings.filter(
    (building) => !city.buildings.includes(building.id) && isUnlocked(known, building) && (building.needs !== 'coast' || coastal),
  );
  return [
    ...city.damaged.map((id): Item => ({ kind: 'repair', id })),
    ...units.map(({ id }): Item => ({ kind: 'unit', id })),
    ...buildings.map(({ id }): Item => ({ kind: 'building', id })),
  ];
}

/** Why a city cannot start something, or null if it can. */
export function whyNotBuild(board: Learned & Pick<GameState, 'map' | 'cities'>, city: City, item: Item): string | null {
  if (!buildable(board, city).some((other) => sameItem(other, item))) return 'This city cannot build that.';
  if (city.projects.length >= content.rules.building.longestQueue) return 'The build list is full.';
  if (item.kind === 'unit') return null;
  if (city.projects.some((project) => sameItem(project, item))) return 'Already on the build list.';
  if (item.kind === 'repair') return null;
  const elsewhere = (other: City) => other.buildings.includes(item.id) || other.projects.some((p) => sameItem(p, item));
  const holder = board.cities.find((other) => other.civ === city.civ && elsewhere(other));
  return buildingType(item.id).limit === 'one-per-civ' && holder ? `Only one for each realm, and ${holder.name} has it.` : null;
}

const RESOURCES = ['wood', 'ore'] as const;
type Work = Pick<City, 'civ' | 'wood' | 'ore' | 'size' | 'projects'>;

function isPaid(board: Learned, civ: number, project: Project): boolean {
  const cost = costOf(board, civ, project);
  return RESOURCES.every((key) => project[key] >= cost[key]);
}

/** Moves wood and ore from the store into the projects being built, up to each one's limit for a turn. */
function spend(board: Learned, city: Work) {
  const { mostPerTurn, mostPerTurnPerSize } = content.rules.building;
  const most = mostPerTurn + mostPerTurnPerSize * city.size;
  for (const project of city.projects.slice(0, buildSlots(city as City)))
    for (const key of RESOURCES) {
      // A tech can make something cheaper than what has gone into it already.
      const owed = Math.max(0, costOf(board, city.civ, project)[key] - project[key]);
      const paid = Math.min(owed, most, city[key]);
      project[key] += paid;
      city[key] -= paid;
    }
}

const needsCitizens = (project: Project, { size }: Pick<City, 'size'>) =>
  project.kind === 'unit' && size <= (unitType(project.id).citizens ?? 0);

/** One turn of building. Changes `state`. Returns what was finished. */
export function construct(state: GameState, city: City, made: Yield): { item: Item; unit?: Unit }[] {
  for (const key of RESOURCES) city[key] += made[key];
  const active = city.projects.slice(0, buildSlots(city));
  spend(state, city);
  const finished: { item: Item; unit?: Unit }[] = [];
  for (const project of active) {
    if (!isPaid(state, city.civ, project) || needsCitizens(project, city)) continue;
    const item: Item = { kind: project.kind, id: project.id };
    if (item.kind !== 'unit') {
      if (item.kind === 'building') city.buildings.push(item.id);
      else city.damaged = city.damaged.filter((id) => id !== item.id);
      finished.push({ item });
    } else {
      const tile = roomFor(state, city, item.id);
      if (tile === null) continue;
      city.size -= unitType(item.id).citizens ?? 0;
      const unit = addUnit(state, city.civ, item.id, tile);
      unit.fresh = true;
      finished.push({ item, unit });
    }
    city.projects.splice(city.projects.indexOf(project), 1);
  }
  for (const key of RESOURCES) city[key] = Math.min(city[key], storeSize(city));
  return finished;
}

/** Where a new unit goes: into the city, or for a ship onto the water beside it. */
function roomFor(state: GameState, city: City, id: string): number | null {
  const type = unitType(id);
  const spots = type.domain === 'land' ? [city.tile] : neighbours(state.map, city.tile).filter((t) => canStandOn(state.map, type, t));
  const free = spots.find((tile) => {
    const there = state.units.filter((unit) => unit.tile === tile && unit.aboard === undefined);
    return there.every((unit) => unit.civ === city.civ) && there.length < stackLimit(state, tile, city.civ);
  });
  return free ?? null;
}

const TOO_LONG = 99;

/** Turns until each project is paid for, if nothing changes, or null if that is too far off to say. */
export function turnsLeft(board: Learned, city: City, made: Yield): (number | null)[] {
  const work: Work = { civ: city.civ, wood: city.wood, ore: city.ore, size: city.size, projects: city.projects.map((p) => ({ ...p })) };
  const done = new Map<Project, number>();
  const all = [...work.projects];
  for (let turn = 1; turn <= TOO_LONG && work.projects.length; turn++) {
    for (const key of RESOURCES) work[key] += made[key];
    spend(board, work);
    for (const project of work.projects.slice(0, buildSlots(city))) if (isPaid(board, city.civ, project)) done.set(project, turn);
    work.projects = work.projects.filter((project) => !done.has(project));
    for (const key of RESOURCES) work[key] = Math.min(work[key], storeSize(city));
  }
  return all.map((project) => done.get(project) ?? null);
}
