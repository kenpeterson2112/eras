import { buildable, whyNotBuild } from '../rules/cities/build.ts';
import { whyNotFound } from '../rules/cities/found.ts';
import { applyCommand } from '../rules/commands.ts';
import type { Command, GameEvent } from '../rules/commands.ts';
import { FACES, unitType } from '../rules/content/index.ts';
import { distance } from '../rules/map/hex.ts';
import { openTechs } from '../rules/research/tree.ts';
import { playerView } from '../rules/sight.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { City, GameState, Item } from '../rules/state.ts';
import { reachable } from '../rules/units/movement.ts';
import { canFight } from '../rules/units/veterans.ts';

/** What a computer rival does next, from only what it can see. It settles as soon as it can, and keeps a guard in each city. */
export function rivalCommand(view: PlayerView): Command {
  const settlers = view.units.filter((u) => u.civ === view.civ && u.movesLeft > 0 && unitType(u.type).foundsCities);
  for (const settler of settlers) {
    if (whyNotFound(view, settler) === null) return { type: 'found-city', unit: settler.id };
    // Too close to home: head for the open land furthest from the cities it knows of.
    const room = (tile: number) => Math.min(...view.cities.map((city) => distance(view.map, city.tile, tile)));
    let to = settler.tile;
    for (const tile of reachable(view, settler).keys()) if (room(tile) > room(to)) to = tile;
    if (to !== settler.tile) return { type: 'move', unit: settler.id, to };
  }
  const guard = view.units.find(
    (u) => u.civ === view.civ && u.movesLeft > 0 && !u.job && canFight(u) && view.cities.some((city) => city.tile === u.tile),
  );
  if (guard) return { type: 'fortify', unit: guard.id };
  for (const city of view.cities)
    if (city.civ === view.civ && !city.projects.length) {
      const item = rivalBuild(view, city);
      if (item) return { type: 'build', city: city.id, item };
    }
  const research = view.research[view.civ];
  if (!research.queue.length && view.cities.some((city) => city.civ === view.civ)) {
    const tech = rivalTech(view, research.known);
    if (tech) return { type: 'research', queue: [tech] };
  }
  return { type: 'end-turn' };
}

/** The cheapest tech open to it. Each rival starts from a face of its own, so they do not all learn the same things. */
function rivalTech(view: PlayerView, known: string[]): string | undefined {
  const turn = (face: (typeof FACES)[number]) => (FACES.indexOf(face) - view.civ + FACES.length * view.civ) % FACES.length;
  return openTechs(known, view.era).sort((a, b) => a.beakers - b.beakers || turn(a.face) - turn(b.face))[0]?.id;
}

/** Cities a rival is content with for now. */
const ENOUGH_CITIES = 4;

/** A guard first, and repairs, then settlers until the realm is big enough, then one of each building. */
function rivalBuild(view: PlayerView, city: City): Item | undefined {
  const cities = view.cities.filter((other) => other.civ === view.civ);
  const settling =
    view.units.filter((unit) => unit.civ === view.civ && unitType(unit.type).foundsCities).length +
    cities.flatMap((other) => other.projects).filter((p) => p.kind === 'unit' && unitType(p.id).foundsCities).length;
  const items = buildable(view, city).filter((item) => whyNotBuild(view, city, item) === null);
  if (!view.units.some((unit) => unit.tile === city.tile && canFight(unit))) {
    const guard = items.find((item) => item.kind === 'unit' && unitType(item.id).kind === 'melee');
    if (guard) return guard;
  }
  const repair = items.find((item) => item.kind === 'repair');
  if (repair) return repair;
  return (
    (cities.length + settling < ENOUGH_CITIES
      ? items.find((item) => item.kind === 'unit' && unitType(item.id).foundsCities)
      : undefined) ?? items.find((item) => item.kind === 'building')
  );
}

/** Plays every rival in turn until it is this civ's go again. */
export function playRivals(state: GameState, player: number): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = [];
  while (state.active !== player) {
    const civ = state.active;
    const command = rivalCommand(playerView(state, civ));
    const result = applyCommand(state, civ, command);
    // A rival only sees part of the map, so it can be refused. Then it passes, which is always allowed.
    const played = result.ok ? result : applyCommand(state, civ, { type: 'end-turn' });
    if (!played.ok) throw new Error(played.reason);
    state = played.state;
    events.push(...played.events);
  }
  return { state, events };
}
