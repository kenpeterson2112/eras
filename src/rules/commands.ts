import { nextCityName, whyNotFound } from './cities/found.ts';
import { playerView, visibleTiles } from './sight.ts';
import type { City, GameState } from './state.ts';
import { endTurn } from './turn.ts';
import { pathTo, stepRule } from './units/movement.ts';

/** Everything a player can do. People, computer rivals and simulations all send these. */
export type Command =
  | { type: 'move'; unit: number; to: number }
  | { type: 'found-city'; unit: number }
  | { type: 'end-turn' };

/** What a command did, for screens to show. */
export type GameEvent =
  /** `path` starts where the unit stood. `stopped` means something hidden cut the move short. */
  | { type: 'moved'; unit: number; path: number[]; stopped: boolean }
  | { type: 'city-founded'; city: City }
  | { type: 'turn-began'; civ: number; turn: number };

export type Result = { ok: true; state: GameState; events: GameEvent[] } | { ok: false; reason: string };

/** The referee: checks one command and hands back the next state. The state passed in never changes. */
export function applyCommand(state: GameState, civ: number, command: Command): Result {
  if (civ !== state.active) return { ok: false, reason: 'It is not your turn.' };
  const next: GameState = {
    ...state,
    civs: state.civs.map((c) => ({ ...c })),
    cities: state.cities.map((c) => ({ ...c })),
    units: state.units.map((u) => ({ ...u })),
    history: [...state.history, { civ, command }],
  };
  const outcome = run(next, civ, command);
  return typeof outcome === 'string' ? { ok: false, reason: outcome } : { ok: true, state: next, events: outcome };
}

/** Changes `state`, which is already a copy. Returns the events, or the reason it is not allowed. */
function run(state: GameState, civ: number, command: Command): GameEvent[] | string {
  if (command.type === 'end-turn') return endTurn(state);
  const unit = state.units.find((u) => u.id === command.unit && u.civ === civ);
  if (!unit) return 'That unit is not yours to command.';

  if (command.type === 'found-city') {
    const reason = whyNotFound(state, unit);
    if (reason) return reason;
    const city: City = { id: state.nextId++, civ, name: nextCityName(state, civ), tile: unit.tile, size: 1 };
    state.cities.push(city);
    state.units = state.units.filter((u) => u !== unit);
    lookAround(state, civ);
    return [{ type: 'city-founded', city }];
  }

  // Planned from what the player can see, then walked through what is really there. A move cut short
  // never ends on a full stack, because the units on it would have seen what is beside them.
  const plan = pathTo(playerView(state, civ), unit, command.to);
  if (!plan) return 'That unit cannot get there this turn.';
  const step = stepRule(state, { ...unit });
  const walked = [unit.tile];
  for (const to of plan) {
    const left = step(unit.tile, to, unit.movesLeft);
    if (left === null) break;
    unit.tile = to;
    unit.movesLeft = left;
    walked.push(to);
    lookAround(state, civ);
  }
  return [{ type: 'moved', unit: unit.id, path: walked, stopped: unit.tile !== command.to }];
}

/** Adds everything in sight to what a civ knows. */
export function lookAround(state: GameState, civ: number) {
  const visible = visibleTiles(state, civ);
  state.civs[civ].explored = state.civs[civ].explored.map((known, tile) => known || visible[tile]);
}
