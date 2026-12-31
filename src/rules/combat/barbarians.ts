import { cityAt, landOwners } from '../cities/land.ts';
import type { GameEvent } from '../commands.ts';
import { content, unitType } from '../content/index.ts';
import type { UnitType } from '../content/index.ts';
import { addUnit } from '../create.ts';
import { distance, neighbours } from '../map/hex.ts';
import { isLand } from '../map/map.ts';
import { rollFor, shuffled } from '../random.ts';
import { lookAround, visibleTiles } from '../sight.ts';
import { BARBARIANS } from '../state.ts';
import type { Camp, City, GameState, Unit } from '../state.ts';
import { canStandOn, reachable, stepsFrom } from '../units/movement.ts';
import { stackLimit } from '../units/stacking.ts';
import { canFight } from '../units/veterans.ts';
import { attack, defenderOn, heal, targetsOf, winChance } from './battle.ts';

/** Odds below which raiders leave a unit in the open alone. */
const FAIR_FIGHT = 0.4;

/** One turn for every barbarian, once all the civs have played. Changes `state`. */
export function barbariansPlay(state: GameState): GameEvent[] {
  const level = content.rules.barbarians.levels[state.setup.barbarians];
  if (!level) return [];
  heal(state, BARBARIANS);
  for (const unit of state.units) if (unit.civ === BARBARIANS) unit.movesLeft = unitType(unit.type).moves;
  const events: GameEvent[] = [];
  const toCity = stepsFrom(state.map, raiderType(state), state.cities.map((city) => city.tile));
  for (const raider of state.units.filter((unit) => unit.civ === BARBARIANS && unit.job !== 'fortify'))
    events.push(...raid(state, raider, toCity));
  for (const camp of state.camps) {
    const age = state.turn - camp.since;
    const out = state.units.filter((unit) => unit.camp === camp.id && unit.job !== 'fortify').length;
    const near = toCity[camp.tile] <= content.rules.barbarians.raidRange;
    if (age > 0 && age % level.raidEvery === 0 && out < level.raidersPerCamp && near) muster(state, camp);
  }
  const since = state.turn - level.firstCamps;
  if (since >= 0 && since % level.campEvery === 0) {
    const most = Math.floor(landCount(state) / level.landPerCamp);
    const wanted = since === 0 ? Math.ceil(most * content.rules.barbarians.firstShare) : 1;
    pitchCamps(state, Math.min(wanted, most - state.camps.length));
  }
  for (const { id } of state.civs) lookAround(state, id);
  return events;
}

const landCount = ({ map }: GameState) => map.terrain.filter((_, tile) => isLand(map, tile)).length;

/** The weakest foot soldier of the latest era any civ has reached, out of the eras that have one. */
function raiderType(state: GameState): UnitType {
  const eras = content.eras.map((era) => era.id);
  const latest = Math.max(...state.civs.map((civ) => eras.indexOf(civ.era)));
  const plain = content.units.filter((unit) => eras.indexOf(unit.era) <= latest && unit.kind === 'melee' && !unit.unlock);
  const newest = Math.max(...plain.map((unit) => eras.indexOf(unit.era)));
  const foot = plain.filter((unit) => eras.indexOf(unit.era) === newest);
  return foot.reduce((weakest, unit) => (unit.attack < weakest.attack ? unit : weakest));
}

/** Sets up camps on open land that nobody holds or can see, near whichever civs have the fewest in raiding range. */
function pitchCamps(state: GameState, wanted: number) {
  const { fromCities, apart, stopWhenClaimed, raidRange } = content.rules.barbarians;
  const owners = landOwners(state);
  if (owners.filter((owner, tile) => owner >= 0 && isLand(state.map, tile)).length >= landCount(state) * stopWhenClaimed) return;
  const guard = raiderType(state);
  const watched = state.civs.map((civ) => visibleTiles(state, civ.id));
  const open = owners.flatMap((owner, tile) =>
    owner < 0 &&
    canStandOn(state.map, guard, tile) &&
    !state.huts.includes(tile) &&
    watched.every((seen) => !seen[tile]) &&
    state.units.every((unit) => unit.tile !== tile) &&
    state.cities.every((city) => distance(state.map, city.tile, tile) >= fromCities)
      ? [tile]
      : [],
  );
  const spots = shuffled(open, rollFor(state, 'camp'));
  const reach = state.civs.map((civ) =>
    stepsFrom(state.map, guard, state.cities.flatMap((city) => (city.civ === civ.id ? [city.tile] : []))),
  );
  const inRange = (steps: number[]) => state.camps.filter((camp) => steps[camp.tile] <= raidRange).length;
  for (; wanted > 0; wanted--) {
    const free = spots.filter((tile) => state.camps.every((camp) => distance(state.map, camp.tile, tile) >= apart));
    const shares = shuffled(reach, rollFor(state, 'camp')).sort((a, b) => inRange(a) - inRange(b));
    const tile = shares.flatMap((steps) => free.find((spot) => steps[spot] <= raidRange) ?? [])[0] ?? free[0];
    if (tile === undefined) return;
    const camp: Camp = { id: state.nextId++, tile, since: state.turn, foundBy: [] };
    state.camps.push(camp);
    const unit = addUnit(state, BARBARIANS, guard.id, tile);
    unit.camp = camp.id;
    unit.job = 'fortify';
  }
}

/** Sends out one more raider, from the camp or the tile beside it. */
function muster(state: GameState, camp: Camp) {
  const type = raiderType(state);
  const spot = [camp.tile, ...neighbours(state.map, camp.tile)].find((tile) => {
    const there = state.units.filter((unit) => unit.tile === tile);
    const free = there.every((unit) => unit.civ === BARBARIANS) && there.length < stackLimit(state, tile, BARBARIANS);
    return free && !cityAt(state, tile) && canStandOn(state.map, type, tile);
  });
  if (spot !== undefined) addUnit(state, BARBARIANS, type.id, spot).camp = camp.id;
}

const isGuarded = (state: GameState, city: City) => state.units.some((unit) => unit.tile === city.tile && canFight(unit));

/** One raider's turn: rob a city, else attack, else walk on towards the nearest city. */
function raid(state: GameState, raider: Unit, toCity: number[]): GameEvent[] {
  const events: GameEvent[] = [];
  const strike = (): boolean => {
    const open = neighbours(state.map, raider.tile)
      .map((tile) => cityAt(state, tile))
      .find((city) => city && !isGuarded(state, city));
    if (open) {
      events.push(robCity(state, open, raider));
      return true;
    }
    const best = targetsOf(state, raider)
      .map((tile) => ({ tile, odds: winChance(state, raider, defenderOn(state, tile, raider)!) }))
      .filter(({ tile, odds }) => odds >= FAIR_FIGHT || cityAt(state, tile))
      .sort((a, b) => b.odds - a.odds)[0];
    if (best) events.push(...attack(state, raider, best.tile));
    return !!best;
  };
  if (strike()) return events;
  let to = raider.tile;
  for (const tile of reachable(state, raider).keys()) if (toCity[tile] < toCity[to]) to = tile;
  if (to === raider.tile) return events;
  events.push({ type: 'moved', unit: raider.id, path: [raider.tile, to], stopped: false });
  raider.tile = to;
  return events;
}

/** An unguarded city pays raiders to go away. Changes `state`. */
function robCity(state: GameState, city: City, raider: Unit): GameEvent {
  const { stolenShare, citizensLost } = content.rules.barbarians;
  const roll = rollFor(state, 'raid');
  const wood = Math.floor(city.wood * stolenShare);
  const ore = Math.floor(city.ore * stolenShare);
  const lost = Math.min(city.size - 1, citizensLost);
  city.wood -= wood;
  city.ore -= ore;
  city.size -= lost;
  city.pins = city.pins.slice(-city.size);
  const whole = city.buildings.filter((id) => !city.damaged.includes(id));
  const building = whole.length ? whole[Math.floor(roll() * whole.length)] : undefined;
  if (building) city.damaged.push(building);
  state.units = state.units.filter((unit) => unit !== raider);
  return { type: 'robbed', civ: city.civ, city: city.id, wood, ore, lost, building };
}
