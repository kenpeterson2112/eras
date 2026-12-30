import { whyNotFound } from '../rules/cities/found.ts';
import { applyCommand } from '../rules/commands.ts';
import type { Command, GameEvent } from '../rules/commands.ts';
import { unitType } from '../rules/content/index.ts';
import { distance } from '../rules/map/hex.ts';
import { playerView } from '../rules/sight.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { GameState } from '../rules/state.ts';
import { reachable } from '../rules/units/movement.ts';

/** What a computer rival does next, from only what it can see. It settles as soon as it can, then waits. */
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
  return { type: 'end-turn' };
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
