import { workable, workedTiles } from '../rules/cities/yields.ts';
import { content } from '../rules/content/index.ts';
import { isUnlocked } from '../rules/research/tree.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { Unit } from '../rules/state.ts';
import { routeTo } from '../rules/units/journey.ts';
import { hasRoad } from '../rules/units/movement.ts';
import { best, walks } from './orders.ts';
import type { Orders } from './orders.ts';

/** Improved tiles a city wants beyond one for each citizen, so there is something to grow into. */
const AHEAD = 2;
/** Steps a worker will go out of its way for a tile that a citizen already works. */
const WORKED = 4;

interface Job {
  tile: number;
  improvement: string;
  worth: number;
}

/** The farm, mine or better that could go on a tile next, if there is one. */
function improvementFor(view: PlayerView, tile: number): string | undefined {
  const now = view.works[tile]?.improvement;
  const { known } = view.research[view.civ];
  return content.improvements.find(
    (thing) => !thing.road && isUnlocked(known, thing) && (now ? thing.over === now : !thing.over && !!thing.on?.includes(view.map.terrain[tile])),
  )?.id;
}

/** Everything worth doing to the land: tiles that citizens work or soon will, then roads home to the capital. */
function jobs({ view, civ, style, cities }: Orders): Job[] {
  const out: Job[] = [];
  const worked = workedTiles(view, civ, view.owners);
  for (const city of cities) {
    const tiles = workable(view, city, view.owners);
    const busy = worked.get(city.id)!;
    const done = tiles.filter((tile) => view.works[tile]?.improvement).length;
    for (const tile of tiles) {
      const improvement = improvementFor(view, tile);
      // A better one over what is there is always welcome. New ones stop when nobody is left to work them.
      if (improvement && (view.works[tile]?.improvement || done < city.size + AHEAD))
        out.push({ tile, improvement, worth: busy.includes(tile) ? WORKED : 0 });
    }
  }
  if (out.length || !style.roads) return out;
  const [capital, ...rest] = cities;
  for (const { tile } of rest)
    for (const at of routeTo(view, { type: 'workers', tile, civ } as Unit, capital.tile) ?? [])
      if (!hasRoad(view, at) && (view.owners[at] < 0 || view.owners[at] === civ)) out.push({ tile: at, improvement: 'road', worth: 0 });
  return out;
}

/** Sends a worker to the nearest thing worth doing, or puts it to work on a farm or mine when there is nothing. */
export function work(orders: Orders, unit: Unit) {
  const { view, units, cities } = orders;
  const taken = new Set(units.flatMap((other) => (other.id !== unit.id && other.type === unit.type ? [other.goal ?? (other.job === 'stay' ? -1 : other.tile)] : [])));
  const steps = walks(view, unit);
  const job = best(jobs(orders).filter(({ tile }) => steps.has(tile) && !taken.has(tile)), ({ tile, worth }) => worth - steps.get(tile)!);
  if (job) {
    if (job.tile !== unit.tile) orders.give({ type: 'go-to', unit: unit.id, to: job.tile });
    else orders.give({ type: 'improve', unit: unit.id, improvement: job.improvement });
    return;
  }
  if (unit.job === 'stay') return;
  const staffed = new Set(units.flatMap((other) => (other.id !== unit.id && (other.job === 'stay' || other.goal !== undefined) ? [other.goal ?? other.tile] : [])));
  const worked = [...workedTiles(view, orders.civ, view.owners).values()].flat();
  const post = best(worked.filter((tile) => view.works[tile]?.improvement && steps.has(tile) && !staffed.has(tile)), (tile) => -steps.get(tile)!) ?? cities[0]?.tile;
  if (post !== undefined && post !== unit.tile && steps.has(post)) orders.give({ type: 'go-to', unit: unit.id, to: post });
  else orders.give({ type: 'stay', unit: unit.id });
}
