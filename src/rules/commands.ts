import { storeSize, whyNotBuild } from './cities/build.ts';
import { whyNotFound } from './cities/found.ts';
import { workable } from './cities/yields.ts';
import { content } from './content/index.ts';
import type { Focus } from './content/index.ts';
import { addCity } from './create.ts';
import { lookAround, playerView } from './sight.ts';
import type { City, GameState, Item } from './state.ts';
import { endTurn } from './turn.ts';
import { pathTo, stepRule } from './units/movement.ts';
import { whyNotImprove } from './units/workers.ts';

/** Everything a player can do. People, computer rivals and simulations all send these. */
export type Command =
  | { type: 'move'; unit: number; to: number }
  | { type: 'found-city'; unit: number }
  /** Starts a worker on a farm, a mine or a road where it stands. */
  | { type: 'improve'; unit: number; improvement: string }
  /** Leaves a unit where it is until it is moved. A worker on an improvement works it. */
  | { type: 'stay'; unit: number }
  | { type: 'build'; city: number; item: Item }
  | { type: 'cancel-build'; city: number; index: number }
  | { type: 'build-first'; city: number; index: number }
  | { type: 'focus'; city: number; focus: Focus }
  /** Tells a citizen to work a tile, or lets them choose again if they were already told. */
  | { type: 'pin'; city: number; tile: number }
  | { type: 'end-turn' };

/** What a command did, for screens to show. */
export type GameEvent =
  /** `path` starts where the unit stood. `stopped` means something hidden cut the move short. */
  | { type: 'moved'; unit: number; path: number[]; stopped: boolean }
  | { type: 'city-founded'; city: City }
  | { type: 'built'; civ: number; city: number; item: Item }
  | { type: 'resized'; civ: number; city: number; size: number; grew: boolean }
  | { type: 'improved'; civ: number; tile: number; improvement: string; levelled: boolean }
  | { type: 'turn-began'; civ: number; turn: number };

export type Result = { ok: true; state: GameState; events: GameEvent[] } | { ok: false; reason: string };

/** The referee: checks one command and hands back the next state. The state passed in never changes. */
export function applyCommand(state: GameState, civ: number, command: Command): Result {
  if (civ !== state.active) return { ok: false, reason: 'It is not your turn.' };
  const next: GameState = {
    ...state,
    civs: state.civs.map((c) => ({ ...c })),
    cities: state.cities.map((c) => ({
      ...c, pins: [...c.pins], buildings: [...c.buildings], projects: c.projects.map((p) => ({ ...p })),
    })),
    units: state.units.map((u) => ({ ...u })),
    works: { ...state.works },
    history: [...state.history, { civ, command }],
  };
  const outcome = run(next, civ, command);
  return typeof outcome === 'string' ? { ok: false, reason: outcome } : { ok: true, state: next, events: outcome };
}

/** Changes `state`, which is already a copy. Returns the events, or the reason it is not allowed. */
function run(state: GameState, civ: number, command: Command): GameEvent[] | string {
  if (command.type === 'end-turn') return endTurn(state);
  if ('city' in command) {
    const city = state.cities.find((c) => c.id === command.city && c.civ === civ);
    return city ? (manage(state, city, command) ?? []) : 'That city is not yours to command.';
  }
  const unit = state.units.find((u) => u.id === command.unit && u.civ === civ);
  if (!unit) return 'That unit is not yours to command.';

  if (command.type === 'found-city') {
    const reason = whyNotFound(state, unit);
    if (reason) return reason;
    const city = addCity(state, civ, unit.tile);
    state.units = state.units.filter((u) => u !== unit);
    lookAround(state, civ);
    return [{ type: 'city-founded', city }];
  }

  if (command.type === 'improve') {
    if (!content.improvements.some(({ id }) => id === command.improvement)) return 'There is no such improvement.';
    const reason = whyNotImprove(state, unit, command.improvement);
    if (reason) return reason;
    unit.job = command.improvement;
    unit.movesLeft = 0;
    return [];
  }
  if (command.type === 'stay') {
    unit.job = 'stay';
    return [];
  }

  // Planned from what the player can see, then walked through what is really there. A move cut short
  // never ends on a full stack, because the units on it would have seen what is beside them.
  const plan = pathTo(playerView(state, civ), unit, command.to);
  if (!plan) return 'That unit cannot get there this turn.';
  const step = stepRule(state, { ...unit });
  const walked = [unit.tile];
  delete unit.job;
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

/** Orders for a city. Changes it, or returns the reason it is not allowed. */
function manage(state: GameState, city: City, command: Extract<Command, { city: number }>): string | undefined {
  if (command.type === 'build') {
    const { kind, id } = command.item;
    const reason = whyNotBuild(state, city, { kind, id });
    if (reason) return reason;
    city.projects.push({ kind, id, wood: 0, ore: 0 });
  } else if (command.type === 'focus') {
    if (!(command.focus in content.rules.citizens.focus)) return 'Citizens cannot favour that.';
    city.focus = command.focus;
  } else if (command.type === 'pin') {
    if (city.pins.includes(command.tile)) city.pins = city.pins.filter((tile) => tile !== command.tile);
    else {
      if (!workable(state, city).includes(command.tile)) return `${city.name} cannot work that tile.`;
      // The newest wish wins: drop the oldest when there are more tiles than citizens.
      city.pins = [...city.pins, command.tile].slice(-city.size);
      // A tile feeds one city only.
      for (const other of state.cities)
        if (other !== city && other.civ === city.civ) other.pins = other.pins.filter((tile) => tile !== command.tile);
    }
  } else {
    const project = city.projects[command.index];
    if (!project) return 'That is no longer on the build list.';
    city.projects.splice(command.index, 1);
    if (command.type === 'build-first') city.projects.unshift(project);
    else {
      // What was spent goes back into the store, as far as there is room.
      city.wood = Math.max(city.wood, Math.min(storeSize(city), city.wood + project.wood));
      city.ore = Math.max(city.ore, Math.min(storeSize(city), city.ore + project.ore));
    }
  }
}
