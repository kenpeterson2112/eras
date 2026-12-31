import { content } from './content/index.ts';
import type { GameEvent } from './commands.ts';
import type { GameState } from './state.ts';

/** What a realm's play is worth when somebody else wins. `perWonder` joins in once wonders can be built. */
export function scoreOf({ research, cities }: Pick<GameState, 'research' | 'cities'>, civ: number): number {
  const { perTech, perCity } = content.rules.ending.score;
  return research[civ].known.length * perTech + cities.filter((city) => city.civ === civ).length * perCity;
}

/** Every civ from first to last: the winner, then the best scores. */
export const standings = ({ winner, scores }: NonNullable<GameState['outcome']>): number[] =>
  scores.map((_, civ) => civ).sort((a, b) => Number(b === winner) - Number(a === winner) || scores[b] - scores[a] || a - b);

/** Ends the game once a civ has left the final era. Changes `state`. */
export function finishGame(state: GameState, civ: number, left: string): GameEvent[] {
  if (left !== content.rules.ending.finalEra) return [];
  state.outcome = { winner: civ, scores: state.civs.map(({ id }) => scoreOf(state, id)) };
  return [{ type: 'game-over', civ }];
}
