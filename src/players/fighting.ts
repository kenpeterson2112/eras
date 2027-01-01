import { attackOf, defenderOn, targetsOf, winChance } from '../rules/combat/battle.ts';
import { content, unitType } from '../rules/content/index.ts';
import { neighbours } from '../rules/map/hex.ts';
import type { Unit } from '../rules/state.ts';
import { canFight } from '../rules/units/veterans.ts';
import { best, walks } from './orders.ts';
import type { Orders } from './orders.ts';

/** The least chance of winning that is worth an attack. */
const FAIR = 0.55;
/** The attack that stands a chance against a dug-in camp. */
const STRONG = 2;
/** Below this share of its hit points a unit rests. */
const HURT = 0.6;

const isFree = (unit: Unit) => unit.goal === undefined && unit.movesLeft > 0;

/** Keeps a guard in every city, and lets the others hunt camps or come home. */
export function command(orders: Orders) {
  const soldiers = () => orders.units.filter((unit) => canFight(unit) && unitType(unit.type).domain === 'land');
  for (const { id } of soldiers()) strike(orders, id);

  const guards = new Set<number>();
  for (const { tile } of orders.cities) {
    const here = soldiers().filter((unit) => unit.tile === tile || unit.goal === tile);
    const guard =
      best(here, (unit) => unitType(unit.type).defense + (unit.job === 'fortify' ? 0.5 : 0)) ??
      nearest(orders, soldiers().filter((unit) => isFree(unit) && !guards.has(unit.id) && !orders.cities.some((city) => city.tile === unit.tile)), tile);
    if (!guard) continue;
    guards.add(guard.id);
    if (guard.tile === tile) digIn(orders, guard);
    else if (guard.goal !== tile) orders.give({ type: 'go-to', unit: guard.id, to: tile });
  }
  for (const unit of soldiers()) if (!guards.has(unit.id) && isFree(unit)) roam(orders, unit);
}

const digIn = (orders: Orders, { id, job, movesLeft }: Unit) => {
  if (job !== 'fortify' && movesLeft > 0) orders.give({ type: 'fortify', unit: id });
};

function nearest({ view }: Orders, units: Unit[], tile: number): Unit | undefined {
  const near = units.flatMap((unit) => {
    const steps = walks(view, unit).get(tile);
    return steps === undefined ? [] : [{ unit, steps }];
  });
  return best(near, ({ steps }) => -steps)?.unit;
}

/** Attacks whoever is in reach, if the odds are good. */
function strike(orders: Orders, id: number) {
  const { view } = orders;
  const unit = orders.units.find((other) => other.id === id);
  if (!unit || unit.movesLeft <= 0) return;
  const odds = (tile: number) => winChance(view, unit, defenderOn(view, tile, unit)!);
  const target = best(targetsOf(view, unit), odds);
  // A shot costs nothing, as nobody shoots back.
  if (target !== undefined && (unitType(unit.type).range || odds(target) >= FAIR)) orders.give({ type: 'attack', unit: id, tile: target });
}

/** A unit no city needs goes after a camp if that is its civ's way, and otherwise waits at home. */
function roam(orders: Orders, unit: Unit) {
  const { view, cities, style } = orders;
  if (unit.hitPoints < content.rules.combat.hitPoints * HURT) return digIn(orders, unit);
  const steps = walks(view, unit);
  if (style.hunts && attackOf(unit) >= STRONG) {
    const held = (tile: number) => view.units.some((other) => other.tile === tile && other.civ !== unit.civ);
    const spots = view.camps.flatMap(({ tile }) => (held(tile) ? neighbours(view.map, tile) : [tile])).filter((tile) => steps.has(tile) && !held(tile));
    const goal = best(spots, (tile) => -steps.get(tile)!);
    if (goal === unit.tile) return digIn(orders, unit);
    if (goal !== undefined && orders.give({ type: 'go-to', unit: unit.id, to: goal })) return;
  }
  const home = best(cities.filter(({ tile }) => steps.has(tile)), ({ tile }) => -steps.get(tile)!)?.tile;
  if (unit.job === 'fortify' && cities.some(({ tile }) => tile === unit.tile)) return;
  if (home === undefined || home === unit.tile || !orders.give({ type: 'go-to', unit: unit.id, to: home })) digIn(orders, unit);
}
