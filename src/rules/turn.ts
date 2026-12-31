import type { GameEvent } from './commands.ts';
import { construct } from './cities/build.ts';
import { barbariansPlay } from './combat/barbarians.ts';
import { heal } from './combat/battle.ts';
import { feed } from './cities/growth.ts';
import { cityYield, workedTiles } from './cities/yields.ts';
import { lookAround } from './sight.ts';
import { eraProgress, nextEra } from './research/era.ts';
import { addBeakers } from './research/learn.ts';
import { perksOf, total } from './research/perks.ts';
import { scienceOf } from './research/science.ts';
import type { GameState } from './state.ts';
import { travelOn, wakeSentries } from './units/journey.ts';
import { movesFor } from './units/movement.ts';
import { workLand } from './units/workers.ts';

/** What happens in a civ's lands as its turn ends: workers work, cities make things, eat and grow, and scholars learn. */
function finishTurn(state: GameState, civ: number): GameEvent[] {
  for (const unit of state.units) if (unit.civ === civ) delete unit.fresh;
  const events: GameEvent[] = workLand(state, civ).map((done) => ({ type: 'improved', civ, ...done }));
  // Counted before the cities change, so it comes to what the player was shown.
  const science = scienceOf(state, civ);
  const worked = workedTiles(state, civ);
  for (const city of state.cities) {
    if (city.civ !== civ) continue;
    const made = cityYield(state, city, worked.get(city.id)!);
    for (const { item } of construct(state, city, made)) events.push({ type: 'built', civ, city: city.id, item });
    const change = feed(state, city, made.food);
    if (change) events.push({ type: 'resized', civ, city: city.id, size: city.size, grew: change > 0 });
  }
  const cities = state.cities.filter((city) => city.civ === civ).length;
  state.civs[civ].gold += cities * total(perksOf(state, civ, 'gold'), ({ perCity }) => perCity);
  heal(state, civ);
  events.push(...addBeakers(state, civ, science), ...leaveEra(state, civ));
  lookAround(state, civ);
  return events;
}

/** Takes a civ into the next era once it has done all that this one asks. Changes `state`. */
function leaveEra(state: GameState, civ: number): GameEvent[] {
  const { era } = state.civs[civ];
  const next = nextEra(era);
  if (!next || !eraProgress(state, civ, era).ready) return [];
  state.civs[civ].era = next.id;
  return [{ type: 'era-began', civ, era: next.id }];
}

/** Passes play to the next civ, and starts a new turn once every civ, and then the barbarians, have played. Changes `state`. */
export function endTurn(state: GameState): GameEvent[] {
  const events = finishTurn(state, state.active);
  state.active = (state.active + 1) % state.civs.length;
  if (state.active === 0) {
    events.push(...barbariansPlay(state));
    state.turn++;
  }
  for (const unit of state.units) if (unit.civ === state.active) unit.movesLeft = movesFor(state, unit);
  events.push(...wakeSentries(state, state.active), ...travelOn(state, state.active));
  return [...events, { type: 'turn-began', civ: state.active, turn: state.turn }];
}
