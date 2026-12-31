import { landOwners } from '../cities/land.ts';
import type { GameEvent } from '../commands.ts';
import { content, unitType } from '../content/index.ts';
import type { Gift } from '../content/index.ts';
import { addCity, addUnit } from '../create.ts';
import { distance, neighbours } from '../map/hex.ts';
import { rollFor } from '../random.ts';
import { addBeakers } from '../research/learn.ts';
import { lookAround } from '../sight.ts';
import { BARBARIANS } from '../state.ts';
import type { GameState, Unit } from '../state.ts';
import { canStandOn } from './movement.ts';
import { stackLimit } from './stacking.ts';
import { learn } from './veterans.ts';

/** What happens when a civ's unit steps onto a tile: huts open, and empty camps are cleared. Changes `state`. */
export function arrive(state: GameState, unit: Unit): GameEvent[] {
  if (unit.civ === BARBARIANS) return [];
  const events: GameEvent[] = [];
  if (state.huts.includes(unit.tile)) events.push(...openHut(state, unit));
  const camp = state.camps.find(({ tile }) => tile === unit.tile);
  if (camp) {
    const gold = content.rules.barbarians.campGold;
    state.camps = state.camps.filter((other) => other !== camp);
    state.civs[unit.civ].gold += gold;
    const promoted = learn(state, unit, content.rules.veterans.pointsPerCamp);
    events.push({ type: 'camp-cleared', civ: unit.civ, unit: unit.id, tile: unit.tile, gold, promoted });
  }
  return events;
}

/** Picks one key, each as likely as its weight against the others. */
function draw<K extends string>(weights: Record<K, number>, roll: number): K {
  const entries = Object.entries(weights) as [K, number][];
  let left = roll * entries.reduce((sum, [, weight]) => sum + weight, 0);
  return (entries.find(([, weight]) => (left -= weight) < 0) ?? entries[0])[0];
}

function openHut(state: GameState, { civ, tile }: Unit): GameEvent[] {
  const { gifts, gold, beakers, units } = content.rules.huts;
  const roll = rollFor(state, 'hut');
  state.huts = state.huts.filter((hut) => hut !== tile);
  let gift: Gift = draw(gifts, roll());
  if (gift === 'settlement' && !canSettle(state, civ, tile)) gift = 'unit';
  if (gift === 'settlement') {
    const city = addCity(state, civ, tile);
    lookAround(state, civ);
    return [{ type: 'hut-opened', civ, tile, gift, city: city.id }];
  }
  if (gift === 'research') return [{ type: 'hut-opened', civ, tile, gift, beakers }, ...addBeakers(state, civ, beakers)];
  if (gift === 'unit') {
    const type = units[Math.floor(roll() * units.length)];
    const spot = [tile, ...neighbours(state.map, tile)].find((at) => hasSpace(state, civ, type, at));
    if (spot !== undefined) {
      addUnit(state, civ, type, spot);
      lookAround(state, civ);
      return [{ type: 'hut-opened', civ, tile, gift, unit: type }];
    }
  }
  state.civs[civ].gold += gold;
  return [{ type: 'hut-opened', civ, tile, gift: 'gold', gold }];
}

/** Villagers only join a realm that has a capital, on land where it could have founded a city itself. */
function canSettle(state: GameState, civ: number, tile: number): boolean {
  const { closestTogether, cannotFoundOn } = content.rules.cities;
  return (
    state.cities.some((city) => city.civ === civ) &&
    !cannotFoundOn.includes(state.map.terrain[tile]) &&
    [-1, civ].includes(landOwners(state)[tile]) &&
    state.cities.every((city) => distance(state.map, city.tile, tile) >= closestTogether)
  );
}

function hasSpace(state: GameState, civ: number, type: string, tile: number): boolean {
  const there = state.units.filter((unit) => unit.tile === tile);
  return (
    canStandOn(state.map, unitType(type), tile) &&
    state.cities.every((city) => city.tile !== tile || city.civ === civ) &&
    there.every((unit) => unit.civ === civ) &&
    there.length < stackLimit(state, tile, civ)
  );
}
