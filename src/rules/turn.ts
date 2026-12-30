import { unitType } from './content/index.ts';
import type { GameEvent } from './commands.ts';
import type { GameState } from './state.ts';

/** Passes play to the next civ, and starts a new turn once every civ has played. Changes `state`. */
export function endTurn(state: GameState): GameEvent[] {
  state.active = (state.active + 1) % state.civs.length;
  if (state.active === 0) state.turn++;
  for (const unit of state.units) if (unit.civ === state.active) unit.movesLeft = unitType(unit.type).moves;
  return [{ type: 'turn-began', civ: state.active, turn: state.turn }];
}
