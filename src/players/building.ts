import { buildable, buildSlots, whyNotBuild } from '../rules/cities/build.ts';
import { content, unitType } from '../rules/content/index.ts';
import type { Archetype, UnitType } from '../rules/content/index.ts';
import { eraProgress } from '../rules/research/era.ts';
import type { City, Item } from '../rules/state.ts';
import { canFight } from '../rules/units/veterans.ts';
import { best } from './orders.ts';
import type { Orders } from './orders.ts';
import { sites } from './settling.ts';

/** How many times the soldiers it wants a civ goes on to when there is nothing else to make. */
const RESERVE = 1.5;

type Build = Archetype['builds'][number];

const isSoldier = (type: UnitType) => type.attack > 0 && type.domain === 'land';

/** Gives every city with a free slot something to make. */
export function chooseBuilds(orders: Orders) {
  const { focus } = orders.style;
  for (const { id } of orders.cities) {
    const now = () => orders.cities.find((city) => city.id === id)!;
    if (now().focus !== focus) orders.give({ type: 'focus', city: id, focus });
    while (now().projects.length < buildSlots(now())) {
      const item = choose(orders, now());
      if (!item || !orders.give({ type: 'build', city: id, item })) break;
    }
  }
}

function choose(orders: Orders, city: City): Item | undefined {
  const { view, civ, style, cities, units } = orders;
  const items = buildable(view, city).filter((item) => whyNotBuild(view, city, item) === null);
  const types = items.flatMap((item) => (item.kind === 'unit' ? [unitType(item.id)] : []));
  const train = (type?: UnitType): Item | undefined => type && { kind: 'unit', id: type.id };
  const coming = cities.flatMap(({ projects }) => projects).flatMap((project) => (project.kind === 'unit' ? [unitType(project.id)] : []));
  /** Units of a kind that the civ has or is making. */
  const have = (is: (type: UnitType) => boolean) => units.filter((unit) => is(unitType(unit.type))).length + coming.filter(is).length;

  const guarded = units.some((unit) => unit.tile === city.tile && canFight(unit));
  const guardComing = city.projects.some((project) => project.kind === 'unit' && isSoldier(unitType(project.id)));
  // Whoever holds best for what it costs.
  if (!guarded && !guardComing)
    return train(best(types.filter(isSoldier), ({ defense, cost }) => defense / Math.sqrt(cost.wood + cost.ore)));
  const repair = items.find((item) => item.kind === 'repair');
  if (repair) return repair;

  const soldier = () =>
    // A mixed army: each one more of the same is wanted less.
    train(best(types.filter(isSoldier), (type) =>
      (type.attack + type.defense + type.moves / 2 + (type.range ? 1 : 0)) / Math.sqrt(type.cost.wood + type.cost.ore) / (1 + have((other) => other === type))));
  const building = () => {
    const id = style.buildings.find((wanted) => items.some((item) => item.kind === 'building' && item.id === wanted));
    return id === undefined ? undefined : ({ kind: 'building', id } as const);
  };
  const settlers = (most: number) => {
    const settling = have((type) => !!type.foundsCities);
    const room = cities.length + settling < most && settling < 2;
    return room && city.size > 1 && sites(orders).length > settling ? train(types.find((type) => type.foundsCities)) : undefined;
  };
  const makes: Record<Build, () => Item | undefined> = {
    settlers: () => settlers(style.cities),
    workers: () => (have((type) => !!type.improvesLand) < cities.length * style.workersPerCity ? train(types.find((type) => type.improvesLand)) : undefined),
    scouts: () => (have((type) => type.kind === 'scout') < style.scouts ? train(types.find((type) => type.kind === 'scout')) : undefined),
    soldiers: () => (have(isSoldier) < cities.length * style.soldiersPerCity ? soldier() : undefined),
    buildings: building,
  };
  for (const build of style.builds) {
    const item = makes[build]();
    if (item) return item;
  }
  // All it wants is there. Next comes what the new era asks for, then any land that is still free, then a reserve.
  const { units: needed } = eraProgress(view, civ, view.era);
  if (needed.have + coming.length < content.rules.research.eraExitUnits) return soldier();
  return settlers(Infinity) ?? (have(isSoldier) < cities.length * style.soldiersPerCity * RESERVE ? soldier() : undefined);
}
