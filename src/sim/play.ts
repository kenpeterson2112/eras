import { styleOf } from '../players/style.ts';
import { takeTurn } from '../players/rivals.ts';
import { storeSize } from '../rules/cities/build.ts';
import { content } from '../rules/content/index.ts';
import { scoreOf } from '../rules/ending.ts';
import type { GameEvent } from '../rules/commands.ts';
import { newGame } from '../rules/new-game.ts';
import type { GameState, Setup } from '../rules/state.ts';

/** How one civ did in a finished game. */
export interface CivRecord {
  style: string;
  leader: string;
  won: boolean;
  score: number;
  /** The turn it left each era. */
  leftEra: Record<string, number>;
  /** Techs in the order it learned them, with the turn. */
  techs: [tech: string, turn: number][];
  /** Contested prizes it won, with the turn. */
  prizes: [prize: string, turn: number][];
  /** Units and buildings it made, by id. */
  made: Record<string, number>;
  /** The turn it founded or was given each city. */
  cities: number[];
  gold: number;
  /** Times raiders robbed a city, camps it cleared, and battles won and lost. */
  robbed: number;
  cleared: number;
  wins: number;
  losses: number;
  /** Of all its cities' turns, the share that had nothing to build, and the share with a store too full to take more. */
  idle: number;
  full: number;
}

export interface GameRecord {
  setup: Setup;
  turns: number;
  ending: 'finished' | 'stalled' | 'broken';
  /** What went wrong, when something did. */
  error?: string;
  civs: CivRecord[];
}

/** Plays a whole game with the computer in every seat. It follows from the setup alone, so the same setup plays the same game. */
export function playGame(setup: Setup, mostTurns: number): GameRecord {
  let state = newGame(setup);
  const civs = state.civs.map(({ id, leader }): CivRecord => ({
    style: styleOf(setup, id).id, leader, won: false, score: 0, leftEra: {}, techs: [], prizes: [], made: {}, cities: [], gold: 0,
    robbed: 0, cleared: 0, wins: 0, losses: 0, idle: 0, full: 0,
  }));
  const cityTurns = civs.map(() => 0);
  let error: string | undefined;
  try {
    while (!state.outcome && state.turn <= mostTurns) {
      const { turn, active } = state;
      const played = takeTurn(state);
      state = played.state;
      for (const event of played.events) note(civs, event, turn);
      for (const city of state.cities) {
        if (city.civ !== active) continue;
        cityTurns[active]++;
        if (!city.projects.length) civs[active].idle++;
        if (city.wood >= storeSize(city) || city.ore >= storeSize(city)) civs[active].full++;
      }
      const wrong = whatIsBroken(state);
      if (wrong) throw new Error(`turn ${turn}: ${wrong}`);
    }
  } catch (problem) {
    error = problem instanceof Error ? problem.message : String(problem);
  }
  civs.forEach((civ, id) => {
    civ.won = state.outcome?.winner === id;
    civ.score = scoreOf(state, id);
    civ.gold = state.civs[id].gold;
    civ.idle /= Math.max(1, cityTurns[id]);
    civ.full /= Math.max(1, cityTurns[id]);
  });
  return { setup, turns: Math.min(state.turn, mostTurns), ending: error ? 'broken' : state.outcome ? 'finished' : 'stalled', error, civs };
}

function note(civs: CivRecord[], event: GameEvent, turn: number) {
  if (event.type === 'battle') {
    const { attacker, defender, won } = event;
    for (const [side, beat] of [[attacker, won], [defender, !won]] as const) if (civs[side.civ]) civs[side.civ][beat ? 'wins' : 'losses']++;
    return;
  }
  if (event.type === 'city-founded') civs[event.city.civ].cities.push(turn);
  if (!('civ' in event)) return;
  const civ = civs[event.civ];
  if (event.type === 'discovered') {
    civ.techs.push([event.tech, turn]);
    if (event.prize) civ.prizes.push([event.prize, turn]);
  } else if (event.type === 'era-began') civ.leftEra[content.eras[content.eras.findIndex(({ id }) => id === event.era) - 1].id] = turn;
  else if (event.type === 'built' && event.item.kind !== 'repair') civ.made[event.item.id] = (civ.made[event.item.id] ?? 0) + 1;
  else if (event.type === 'robbed') civ.robbed++;
  else if (event.type === 'camp-cleared') civ.cleared++;
  else if (event.type === 'hut-opened' && event.city !== undefined) civ.cities.push(turn);
}

/** Something that must never be true of a game, if it is. */
function whatIsBroken({ cities, units, civs, map }: GameState): string | undefined {
  const { hitPoints } = content.rules.combat;
  for (const { name, size, food, pantry, wood, ore } of cities)
    if (size < 1 || ![food, pantry, wood, ore].every((amount) => amount >= 0)) return `${name} has a size or store below what is possible`;
  for (const unit of units)
    if (!(unit.hitPoints > 0 && unit.hitPoints <= hitPoints) || map.terrain[unit.tile] === undefined) return `unit ${unit.id} has impossible hit points or is off the map`;
  const mixed = new Map<number, number>();
  for (const { tile, civ } of units) if ((mixed.get(tile) ?? civ) !== civ) return `two sides share tile ${tile}`; else mixed.set(tile, civ);
  return civs.some(({ gold }) => !(gold >= 0)) ? 'a civ owes gold' : undefined;
}
