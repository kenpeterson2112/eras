import { applyCommand } from '../rules/commands.ts';
import type { Command, GameEvent } from '../rules/commands.ts';
import type { Archetype } from '../rules/content/index.ts';
import { neighbours } from '../rules/map/hex.ts';
import { playerView } from '../rules/sight.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { City, GameState, Unit } from '../rules/state.ts';
import { canStandOn } from '../rules/units/movement.ts';
import { unitType } from '../rules/content/index.ts';

/** One computer civ's turn as it is being played. It knows only what `view` shows, and acts only by commands. */
export class Orders {
  readonly civ: number;
  readonly style: Archetype;
  readonly events: GameEvent[] = [];
  private now: GameState;
  private seen?: PlayerView;

  constructor(state: GameState, style: Archetype) {
    this.now = state;
    this.civ = state.active;
    this.style = style;
  }

  get state(): GameState {
    return this.now;
  }

  /** The game as this civ sees it now. */
  get view(): PlayerView {
    return (this.seen ??= playerView(this.now, this.civ));
  }

  get cities(): City[] {
    return this.view.cities.filter((city) => city.civ === this.civ);
  }

  get units(): Unit[] {
    return this.view.units.filter((unit) => unit.civ === this.civ);
  }

  /** Sends a command to the rules. It may be refused, as something hidden can be in the way. */
  give(command: Command): boolean {
    const result = applyCommand(this.now, this.civ, command);
    if (!result.ok) return false;
    this.now = result.state;
    this.seen = undefined;
    this.events.push(...result.events);
    return true;
  }
}

/** How many tiles away everything is that a unit could walk to over land its civ knows. */
export function walks(view: PlayerView, unit: Pick<Unit, 'type' | 'tile'>): Map<number, number> {
  const type = unitType(unit.type);
  const steps = new Map([[unit.tile, 0]]);
  for (const [tile, away] of steps)
    for (const next of neighbours(view.map, tile))
      if (!steps.has(next) && view.fog[next] !== 'unseen' && canStandOn(view.map, type, next)) steps.set(next, away + 1);
  return steps;
}

/** The one that scores highest, or undefined if there are none. The first of equals wins. */
export function best<T>(rows: Iterable<T>, score: (row: T) => number): T | undefined {
  let top: T | undefined;
  let most = -Infinity;
  for (const row of rows) {
    const worth = score(row);
    if (worth > most) [top, most] = [row, worth];
  }
  return top;
}
