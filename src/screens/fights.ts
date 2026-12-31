import type { GameEvent } from '../rules/commands.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { Fight } from '../world/battles.ts';
import type { Walk } from '../world/World.ts';

/** What to act out on the map after a command: the player's own fights first, then their units on the move. */
export function toPlay(events: GameEvent[], view: PlayerView): { fights: Fight[]; walks: Walk[] } {
  const fights: Fight[] = [];
  const walks: Walk[] = [];
  for (const event of events) {
    if (event.type === 'battle' || event.type === 'shot') {
      const { attacker, defender, from, tile, blows } = event;
      if (attacker.civ === view.civ || defender.civ === view.civ)
        fights.push({ attacker, defender, from, tile, blows, shot: event.type === 'shot', damage: event.type === 'shot' ? event.damage : undefined, advances: false });
    }
    if (event.type !== 'moved') continue;
    // A winner taking the ground is the end of its fight, not a walk of its own.
    const last = fights.at(-1);
    if (last?.attacker.id === event.unit && event.path.length === 2 && event.path[0] === last.from && event.path[1] === last.tile) last.advances = true;
    else if (view.units.some((unit) => unit.id === event.unit && unit.civ === view.civ)) walks.push(event);
  }
  return { fights, walks };
}
