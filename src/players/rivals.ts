import type { GameEvent } from '../rules/commands.ts';
import { unitType } from '../rules/content/index.ts';
import type { GameState, Unit } from '../rules/state.ts';
import { chooseBuilds } from './building.ts';
import { command } from './fighting.ts';
import { Orders } from './orders.ts';
import { chooseResearch } from './research.ts';
import { settle } from './settling.ts';
import { styleOf } from './style.ts';
import { work } from './working.ts';

export interface Played {
  state: GameState;
  events: GameEvent[];
}

/** Plays the whole turn of the civ whose turn it is, by its style. */
export function takeTurn(state: GameState): Played {
  const orders = new Orders(state, styleOf(state.setup, state.active));
  const each = (is: (unit: Unit) => boolean, act: (unit: Unit) => void) => {
    for (const { id } of orders.units.filter(is)) {
      const unit = orders.units.find((other) => other.id === id);
      if (unit && unit.goal === undefined && unit.movesLeft > 0) act(unit);
    }
  };
  each(({ type }) => !!unitType(type).foundsCities, (unit) => settle(orders, unit));
  chooseResearch(orders);
  chooseBuilds(orders);
  each(({ type, job }) => !!unitType(type).improvesLand && (!job || job === 'stay'), (unit) => work(orders, unit));
  each(({ type, job }) => unitType(type).kind === 'scout' && !job, ({ id }) => {
    // With nothing left to find, it sleeps until somebody comes near.
    if (!orders.give({ type: 'explore', unit: id })) orders.give({ type: 'sentry', unit: id });
  });
  command(orders);
  // Ending the turn is always allowed.
  if (!orders.give({ type: 'end-turn' })) throw new Error(`Civ ${orders.civ} could not end its turn.`);
  return { state: orders.state, events: orders.events };
}

/** Plays every rival in turn until it is this civ's go again, or the game is over. */
export function playRivals(state: GameState, player: number): Played {
  const events: GameEvent[] = [];
  while (state.active !== player && !state.outcome) {
    const played = takeTurn(state);
    state = played.state;
    events.push(...played.events);
  }
  return { state, events };
}
