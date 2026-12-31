import { storeSize, whyNotBuild } from './cities/build.ts';
import { repairGold } from './cities/buildings.ts';
import { whyNotFound } from './cities/found.ts';
import { workable } from './cities/yields.ts';
import { attack, whyNotAttack } from './combat/battle.ts';
import { content, unitType } from './content/index.ts';
import type { Focus, Gift } from './content/index.ts';
import { addCity } from './create.ts';
import { whyNotQueue } from './research/learn.ts';
import { lookAround, playerView } from './sight.ts';
import type { City, GameState, Item, Unit } from './state.ts';
import { endTurn } from './turn.ts';
import { canExplore, explore, routeTo, travel, turnsAlong } from './units/journey.ts';
import { pathTo } from './units/movement.ts';
import { canFight } from './units/veterans.ts';
import { walk } from './units/walk.ts';
import { whyNotImprove } from './units/workers.ts';

/** Everything a player can do. People, computer rivals and simulations all send these. */
export type Command =
  | { type: 'move'; unit: number; to: number }
  /** Sends a unit somewhere that may take many turns. It goes on by itself as each turn begins. */
  | { type: 'go-to'; unit: number; to: number }
  /** Sends a scout to look for what nobody has seen, turn after turn, until there is nothing left or enemies are near. */
  | { type: 'explore'; unit: number }
  /** Ends a trip, or a scout's exploring, where the unit is now. */
  | { type: 'halt'; unit: number }
  | { type: 'found-city'; unit: number }
  /** Starts a worker on a farm, a mine or a road where it stands. */
  | { type: 'improve'; unit: number; improvement: string }
  /** Leaves a unit where it is until it is moved. A worker on an improvement works it. */
  | { type: 'stay'; unit: number }
  /** Leaves a unit where it is until enemies come near. */
  | { type: 'sentry'; unit: number }
  /** Digs a fighter in for a better defense, until it moves or attacks. */
  | { type: 'fortify'; unit: number }
  /** Attacks whoever defends a tile, or shoots at them. */
  | { type: 'attack'; unit: number; tile: number }
  | { type: 'build'; city: number; item: Item }
  | { type: 'cancel-build'; city: number; index: number }
  | { type: 'build-first'; city: number; index: number }
  /** Mends a damaged building at once, for gold. */
  | { type: 'repair'; city: number; building: string }
  | { type: 'focus'; city: number; focus: Focus }
  /** Tells a citizen to work a tile, or lets them choose again if they were already told. */
  | { type: 'pin'; city: number; tile: number }
  /** Lines up techs to research, the first one now. Beakers already put into any other are kept. */
  | { type: 'research'; queue: string[] }
  | { type: 'end-turn' };

/** One of the two in a fight as it began. It may not have lived through it. */
export type Fighter = Pick<Unit, 'id' | 'civ' | 'type' | 'hitPoints'>;

/** `from` is where the attacker stood, and `blows` says for each round whether the attacker landed it. */
interface Clash {
  attacker: Fighter;
  defender: Fighter;
  from: number;
  tile: number;
  blows: boolean[];
  promoted: boolean;
}

/** What a command did, for screens to show. */
export type GameEvent =
  /** `path` starts where the unit stood. `stopped` means something hidden cut the move short. */
  | { type: 'moved'; unit: number; path: number[]; stopped: boolean }
  /** A unit is on its way, and gets there this many turns from now. */
  | { type: 'sent'; civ: number; unit: number; turns: number }
  /** A trip ended early: enemies are near, or there is no way on. */
  | { type: 'halted'; civ: number; unit: number; reason: 'danger' | 'blocked' }
  /** A sentry has seen enemies near, and asks for orders. */
  | { type: 'woken'; civ: number; unit: number }
  /** A scout has seen everything it knows a way to. */
  | { type: 'explored'; civ: number; unit: number }
  | { type: 'city-founded'; city: City }
  | { type: 'built'; civ: number; city: number; item: Item }
  | { type: 'resized'; civ: number; city: number; size: number; grew: boolean }
  | { type: 'improved'; civ: number; tile: number; improvement: string; levelled: boolean }
  | ({ type: 'battle'; won: boolean } & Clash)
  | ({ type: 'shot'; damage: number } & Clash)
  | { type: 'hut-opened'; civ: number; tile: number; gift: Gift; gold?: number; beakers?: number; unit?: string; city?: number }
  /** A realm learned a tech. `place` is 1 for the first in the world. `next` is what it researches now, `link` the pair this completed, and `prize` what that won. */
  | { type: 'discovered'; civ: number; tech: string; place: number; next?: string; link?: [string, string]; prize?: string }
  | { type: 'era-began'; civ: number; era: string }
  /** This civ has won. */
  | { type: 'game-over'; civ: number }
  | { type: 'camp-cleared'; civ: number; unit: number; tile: number; gold: number; promoted: boolean }
  /** Raiders reached a city with nobody to defend it. */
  | { type: 'robbed'; civ: number; city: number; wood: number; ore: number; lost: number; building?: string }
  | { type: 'turn-began'; civ: number; turn: number };

export type Result = { ok: true; state: GameState; events: GameEvent[] } | { ok: false; reason: string };

/** The referee: checks one command and hands back the next state. The state passed in never changes. */
export function applyCommand(state: GameState, civ: number, command: Command): Result {
  if (state.outcome) return { ok: false, reason: 'The game is over.' };
  if (civ !== state.active) return { ok: false, reason: 'It is not your turn.' };
  const next: GameState = {
    ...state,
    civs: state.civs.map((c) => ({ ...c })),
    research: [...state.research],
    cities: state.cities.map((c) => ({
      ...c, pins: [...c.pins], buildings: [...c.buildings], damaged: [...c.damaged], projects: c.projects.map((p) => ({ ...p })),
    })),
    units: state.units.map((u) => ({ ...u })),
    works: { ...state.works },
    huts: [...state.huts],
    camps: [...state.camps],
    history: [...state.history, { civ, command }],
  };
  const outcome = run(next, civ, command);
  return typeof outcome === 'string' ? { ok: false, reason: outcome } : { ok: true, state: next, events: outcome };
}

/** Changes `state`, which is already a copy. Returns the events, or the reason it is not allowed. */
function run(state: GameState, civ: number, command: Command): GameEvent[] | string {
  if (command.type === 'end-turn') return endTurn(state);
  if (command.type === 'research') {
    const reason = whyNotQueue(state.research[civ], state.civs[civ].era, command.queue);
    if (reason) return reason;
    state.research[civ] = { ...state.research[civ], queue: [...command.queue] };
    return [];
  }
  if ('city' in command) {
    const city = state.cities.find((c) => c.id === command.city && c.civ === civ);
    return city ? (manage(state, city, command) ?? []) : 'That city is not yours to command.';
  }
  const unit = state.units.find((u) => u.id === command.unit && u.civ === civ);
  if (!unit) return 'That unit is not yours to command.';
  // Any new order ends a trip.
  delete unit.goal;
  if (command.type === 'halt') {
    if (unit.job === 'explore') delete unit.job;
    return [];
  }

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
  if (command.type === 'stay' || command.type === 'sentry') {
    unit.job = command.type;
    return [];
  }
  if (command.type === 'fortify') {
    const { name, domain } = unitType(unit.type);
    if (!canFight(unit) || domain !== 'land' || unit.aboard !== undefined) return `${name} cannot fortify here.`;
    if (unit.movesLeft <= 0) return 'No moves left. Fortify next turn.';
    unit.job = 'fortify';
    unit.movesLeft = 0;
    return [];
  }
  if (command.type === 'attack') {
    const reason = whyNotAttack(playerView(state, civ), unit, command.tile);
    if (reason) return reason;
    const events = attack(state, unit, command.tile);
    lookAround(state, civ);
    return events;
  }

  if (command.type === 'explore') {
    if (unitType(unit.type).kind !== 'scout') return 'Only scouts can explore by themselves.';
    if (!canExplore(playerView(state, civ), unit)) return 'There is nothing left to explore that a scout can walk to.';
    unit.job = 'explore';
    return explore(state, unit);
  }

  if (command.type === 'go-to') {
    const view = playerView(state, civ);
    if (!routeTo(view, unit, command.to)) return 'There is no way there that you know of.';
    delete unit.job;
    unit.goal = command.to;
    const events = unit.movesLeft > 0 ? travel(state, unit) : [];
    const now = playerView(state, civ);
    const left = unit.goal !== undefined && routeTo(now, unit, unit.goal);
    return left ? [...events, { type: 'sent', civ, unit: unit.id, turns: Math.max(1, turnsAlong(now, unit, left)) }] : events;
  }

  const plan = pathTo(playerView(state, civ), unit, command.to);
  if (!plan) return 'That unit cannot get there this turn.';
  delete unit.job;
  const { path, found } = walk(state, unit, plan);
  return [{ type: 'moved', unit: unit.id, path, stopped: unit.tile !== command.to }, ...found];
}

/** Orders for a city. Changes it, or returns the reason it is not allowed. */
function manage(state: GameState, city: City, command: Extract<Command, { city: number }>): string | undefined {
  if (command.type === 'build') {
    const { kind, id } = command.item;
    const reason = whyNotBuild(state, city, { kind, id });
    if (reason) return reason;
    city.projects.push({ kind, id, wood: 0, ore: 0 });
  } else if (command.type === 'repair') {
    if (!city.damaged.includes(command.building)) return 'That does not need repairs.';
    const owner = state.civs[city.civ];
    const price = repairGold(command.building);
    if (owner.gold < price) return `That takes ${price} gold, and you have ${owner.gold}.`;
    owner.gold -= price;
    city.damaged = city.damaged.filter((id) => id !== command.building);
    city.projects = city.projects.filter((project) => project.kind !== 'repair' || project.id !== command.building);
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
