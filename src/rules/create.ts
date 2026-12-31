import { nextCityName } from './cities/found.ts';
import { content, unitType } from './content/index.ts';
import type { City, GameState, Unit } from './state.ts';

/** Puts a new unit on a tile. Changes `state`. */
export function addUnit(state: GameState, civ: number, type: string, tile: number): Unit {
  const unit: Unit = {
    id: state.nextId++,
    civ,
    type,
    tile,
    movesLeft: unitType(type).moves,
    hitPoints: content.rules.combat.hitPoints,
    experience: 0,
    veteran: 0,
  };
  state.units.push(unit);
  return unit;
}

/** Starts a city of one citizen. A civ's first city is its capital, and has the Palace. Changes `state`. */
export function addCity(state: GameState, civ: number, tile: number): City {
  const first = !state.cities.some((city) => city.civ === civ);
  const city: City = {
    id: state.nextId++,
    civ,
    name: nextCityName(state, civ),
    tile,
    size: 1,
    food: 0,
    pantry: 0,
    wood: 0,
    ore: 0,
    focus: 'balanced',
    pins: [],
    buildings: first ? ['palace'] : [],
    damaged: [],
    projects: [],
  };
  state.cities.push(city);
  return city;
}
