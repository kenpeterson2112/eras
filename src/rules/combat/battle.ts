import { workingBuildings } from '../cities/buildings.ts';
import { cityAt } from '../cities/land.ts';
import { content, unitType } from '../content/index.ts';
import type { GameEvent } from '../commands.ts';
import { distance, tilesWithin } from '../map/hex.ts';
import { rollFor } from '../random.ts';
import { isFor, perksOf, total } from '../research/perks.ts';
import type { Learned } from '../research/perks.ts';
import type { Fog } from '../sight.ts';
import { BARBARIANS } from '../state.ts';
import type { GameState, Unit } from '../state.ts';
import { arrive } from '../units/arrive.ts';
import { canStandOn } from '../units/movement.ts';
import { stackLimit } from '../units/stacking.ts';
import { canFight, learn } from '../units/veterans.ts';

/** What a fight is worked out from. With fog, only what the civ can see right now can be attacked. */
type Board = Pick<GameState, 'map' | 'cities' | 'units'> & Learned & { fog?: Fog[] };

/** Whether two sides fight each other. Realms are at peace until they can declare war. */
export const atWar = (a: number, b: number) => a !== b && (a === BARBARIANS || b === BARBARIANS);

export const attackOf = (unit: Unit) =>
  canFight(unit) ? unitType(unit.type).attack + unit.veteran * content.rules.veterans.attackPerLevel : 0;

/** A unit's defense where it stands, against one kind of attacker. */
export function defenseOf(board: Pick<Board, 'cities' | 'research' | 'contested'>, unit: Unit, attacker: Unit): number {
  const { combat, veterans } = content.rules;
  const type = unitType(unit.type);
  const city = cityAt(board, unit.tile);
  const fortified = unit.job === 'fortify';
  let base = type.defense;
  let bonus = 0;
  if (fortified && type.kind === 'ranged') {
    // Archers only gain from walls and rooftops.
    if (city) base = Math.max(base, combat.archerDefenseFortifiedInCity);
  } else if (fortified) bonus += combat.fortifyBonus;
  if (city) {
    const walls = perksOf(board, unit.civ, 'walls');
    const better = (id: string) => total(walls, ({ ids, share }) => (ids.includes(id) ? share : 0));
    bonus += Math.max(0, ...workingBuildings(city).map(({ id, defense = 0 }) => (defense ? defense + better(id) : 0)));
  }
  if (type.doubleDefenseAgainst === unitType(attacker.type).kind) base *= 2;
  return (base + unit.veteran * veterans.defensePerLevel) * (1 + bonus);
}

/** Who stands up for a tile: the best defender, then the healthiest, then the oldest. */
export function defenderOn(board: Board, tile: number, attacker: Unit): Unit | undefined {
  return board.units
    .filter((unit) => unit.tile === tile && atWar(unit.civ, attacker.civ) && !unitType(unit.type).cannotBeAttacked)
    .sort(
      (a, b) =>
        defenseOf(board, b, attacker) - defenseOf(board, a, attacker) || b.hitPoints - a.hitPoints || a.id - b.id,
    )[0];
}

const reachOf = (unit: Unit) => unitType(unit.type).range ?? 1;

/** Why a unit cannot attack a tile, or null if it can. */
export function whyNotAttack(board: Board, unit: Unit, tile: number): string | null {
  const type = unitType(unit.type);
  if (!canFight(unit)) return `${type.name} cannot attack.`;
  if (unit.movesLeft <= 0) return 'No moves left. Attack next turn.';
  if ((type.moveOrAttack || type.range) && unit.movesLeft < type.moves) return `${type.name} cannot move and attack in the same turn.`;
  if (unit.aboard !== undefined) return 'Land first. Units cannot attack from a ship.';
  if (distance(board.map, unit.tile, tile) > reachOf(unit)) return 'That is out of range.';
  if (!type.range && !canStandOn(board.map, type, tile)) return `${type.name} cannot get there.`;
  if (board.fog && board.fog[tile] !== 'visible') return 'You cannot see that tile.';
  return defenderOn(board, tile, unit) ? null : 'There is nobody to attack there.';
}

/** Every tile a unit could attack now. */
export const targetsOf = (board: Board, unit: Unit): number[] =>
  canFight(unit) ? tilesWithin(board.map, unit.tile, reachOf(unit)).filter((tile) => whyNotAttack(board, unit, tile) === null) : [];

/** The chance that an attacker wins one round. */
const roundChance = (attack: number, defense: number) => attack / (attack + defense);

/** The chance that an attacker wins a whole battle. */
export function winChance(board: Board, attacker: Unit, defender: Unit): number {
  const p = roundChance(attackOf(attacker), defenseOf(board, defender, attacker));
  const { damagePerRound } = content.rules.combat;
  const rounds = (unit: Unit) => Math.ceil(unit.hitPoints / damagePerRound);
  // chance[d] is the chance with `a` rounds of life left against a defender with `d`.
  let chance: number[] = Array.from({ length: rounds(defender) + 1 }, (_, d) => (d ? 0 : 1));
  for (let a = 1; a <= rounds(attacker); a++) {
    const next = [1];
    for (let d = 1; d < chance.length; d++) next.push(p * next[d - 1] + (1 - p) * chance[d]);
    chance = next;
  }
  return chance[chance.length - 1];
}

/** The most one shot can take off a target. */
export function shotLimit({ hitPoints }: Unit): number {
  const { archerShotMaxShare, roundsPerShot, damagePerRound } = content.rules.combat;
  return Math.min(roundsPerShot * damagePerRound, Math.floor(hitPoints * archerShotMaxShare));
}

const side = ({ id, civ, type, hitPoints }: Unit) => ({ id, civ, type, hitPoints });

/** Fights it out on a tile that may be attacked. Changes `state`. */
export function attack(state: GameState, unit: Unit, tile: number): GameEvent[] {
  const { combat, veterans } = content.rules;
  const type = unitType(unit.type);
  const target = defenderOn(state, tile, unit)!;
  const p = roundChance(attackOf(unit), defenseOf(state, target, unit));
  const roll = rollFor(state, 'battle');
  const between = { attacker: side(unit), defender: side(target), from: unit.tile, tile };
  const blows: boolean[] = [];
  const strike = () => {
    const landed = roll() < p;
    blows.push(landed);
    return landed;
  };
  unit.movesLeft = 0;
  delete unit.job;

  if (type.range) {
    let damage = 0;
    for (let round = 0; round < combat.roundsPerShot; round++) if (strike()) damage += combat.damagePerRound;
    damage = Math.min(damage, shotLimit(target));
    target.hitPoints -= damage;
    const promoted = damage > 0 && learn(state, unit, veterans.pointsPerShot);
    return [{ type: 'shot', ...between, blows, damage, promoted }];
  }

  while (unit.hitPoints > 0 && target.hitPoints > 0) (strike() ? target : unit).hitPoints -= combat.damagePerRound;
  const won = unit.hitPoints > 0;
  const [winner, loser] = won ? [unit, target] : [target, unit];
  state.units = state.units.filter((other) => other !== loser);
  const held = won ? 0 : total(perksOf(state, winner.civ, 'hold-off'), ({ points }) => points);
  const events: GameEvent[] = [{ type: 'battle', ...between, blows, won, promoted: learn(state, winner, veterans.pointsPerWin + held) }];
  // The winner takes the ground, unless that would leave a city open or the ground is a city.
  const empty = !state.units.some((other) => other.tile === tile && other.civ !== unit.civ);
  const holds = !!cityAt(state, unit.tile) || !!cityAt(state, tile);
  const room = state.units.filter((other) => other.tile === tile).length < stackLimit(state, tile, unit.civ);
  if (won && type.kind !== 'siege' && type.domain === 'land' && empty && !holds && room) {
    events.push({ type: 'moved', unit: unit.id, path: [unit.tile, tile], stopped: false });
    unit.tile = tile;
    events.push(...arrive(state, unit));
  }
  return events;
}

/** One turn of rest for a side's units. Changes `state`. */
export function heal(state: GameState, civ: number) {
  const { hitPoints, healInOpen, healFortified, healInCity } = content.rules.combat;
  const perks = perksOf(state, civ, 'heal');
  for (const unit of state.units) {
    if (unit.civ !== civ) continue;
    const city = cityAt(state, unit.tile);
    const rest = city ? healInCity : unit.job === 'fortify' ? healFortified : healInOpen;
    const buildings = city ? workingBuildings(city).map(({ id }) => id) : [];
    const more = perks.filter(
      ({ where, who, building }) =>
        (where === 'city') === !!city && isFor(who, unitType(unit.type)) && (!building || buildings.includes(building)),
    );
    unit.hitPoints = Math.min(hitPoints, unit.hitPoints + rest + total(more, ({ amount }) => amount));
  }
}
