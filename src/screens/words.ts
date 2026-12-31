import { itemType } from '../rules/cities/build.ts';
import type { Yield } from '../rules/cities/yields.ts';
import type { GameEvent } from '../rules/commands.ts';
import { buildingType, content, improvementType, unitType } from '../rules/content/index.ts';
import type { Tech, TechLink } from '../rules/content/index.ts';
import type { Brought } from '../rules/research/tree.ts';
import type { PlayerView } from '../rules/sight.ts';
import { BARBARIANS } from '../rules/state.ts';
import type { GameState, Item } from '../rules/state.ts';

export const list = (items: (string | false | undefined | null)[]) => items.filter(Boolean).join(', ');
export const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** How many cities a civ holds, in words. */
export function cityCount({ cities }: Pick<GameState, 'cities'>, civ: number): string {
  const held = cities.filter((city) => city.civ === civ).length;
  return held === 1 ? '1 city' : `${held} cities`;
}

/** Food, wood and ore in words, leaving out what there is none of. */
export const amounts = ({ food = 0, wood = 0, ore = 0 }: Partial<Yield>) =>
  list([food > 0 && `${food} food`, wood > 0 && `${wood} wood`, ore > 0 && `${ore} ore`]) || 'Nothing';

export const percent = (share: number) => `${Math.round(share * 100)}%`;

export const itemName = (item: Item) => (item.kind === 'repair' ? `Repair ${itemType(item).name}` : itemType(item).name);

/** Attack and defense, with what veterans add. */
export function strength(type: string, veteran = 0): string {
  const { attack, defense } = unitType(type);
  const { attackPerLevel, defensePerLevel } = content.rules.veterans;
  const more = attack > 0 ? veteran : 0;
  return `Attack ${attack + more * attackPerLevel}, defense ${defense + more * defensePerLevel}`;
}

/** What a tech or a link gives, and whether that still has to wait. */
export const bonus = (from: Tech | TechLink) =>
  `${'techs' in from ? from.bonus : from.buff}${from.waitsFor ? ` (starts when ${from.waitsFor} ${from.waitsFor.endsWith('s') ? 'join' : 'joins'} the game)` : ''}`;

/** What something new is good for. */
export function use({ kind, id }: Brought): string {
  if (kind === 'unit') return strength(id);
  if (kind === 'building') return buildingType(id).effect;
  const { over, adds } = improvementType(id);
  return `Workers build it${over ? ` over a ${improvementType(over).name.toLowerCase()}` : ''}, for ${amounts(adds)} in all`;
}

const ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];
/** Where a realm came in the race to a tech. */
export const placeName = (place: number) => `${ORDINALS[place - 1]} discoverer`;

const MOST_MESSAGES = 4;

/** One of the player's fights, for its card. */
export interface BattleReport {
  title: string;
  /** Whether it went the player's way. */
  good: boolean;
  /** The player's unit first. */
  sides: { name: string; before: number; after: number }[];
  note?: string;
}

/** How each of the player's own fights went, in the order they were fought. */
export function battleReports(events: GameEvent[], civ: number): BattleReport[] {
  return events.flatMap((event): BattleReport[] => {
    if (event.type !== 'battle' && event.type !== 'shot') return [];
    const { attacker, defender, blows, promoted } = event;
    const attacking = attacker.civ === civ;
    if (!attacking && defender.civ !== civ) return [];
    const landed = blows.filter(Boolean).length * content.rules.combat.damagePerRound;
    const missed = blows.length * content.rules.combat.damagePerRound - landed;
    const after = event.type === 'shot' ? [attacker.hitPoints, defender.hitPoints - event.damage] : [attacker.hitPoints - missed, defender.hitPoints - landed];
    const sides = [attacker, defender].map((unit, i) => ({
      name: `${unit.civ === civ ? 'Our' : unit.civ === BARBARIANS ? 'Barbarian' : 'Rival'} ${unitType(unit.type).name}`,
      before: unit.hitPoints,
      after: Math.max(0, after[i]),
    }));
    const good = event.type === 'shot' ? attacking && event.damage > 0 : event.won === attacking;
    const title =
      event.type === 'shot'
        ? attacking ? (event.damage ? 'Our shots hit' : 'Our shots missed') : event.damage ? 'We came under fire' : 'Their shots missed'
        : attacking ? (good ? 'Victory' : 'Our attack failed') : good ? 'We held them off' : 'We lost the fight';
    // The winner of a fight and whoever shoots are the ones who learn from it.
    const learned = promoted && (event.type === 'shot' ? attacking : good);
    return [{ title, good: good || (event.type === 'shot' && !attacking && !event.damage), sides: attacking ? sides : sides.reverse(), note: learned ? 'Our troops are veterans now' : undefined }];
  });
}

function robbed({ lost, building, wood, ore }: Extract<GameEvent, { type: 'robbed' }>, city: string): string {
  const paid = wood + ore > 0 ? `with ${amounts({ wood, ore }).replace(', ', ' and ')}` : 'with what little we had';
  const broken = building && `our ${buildingType(building).name} was badly damaged`;
  const then = lost ? `we suffered casualties${broken ? ` and ${broken}` : ''}` : broken;
  return `Raiders reached ${city}. We managed to pay them to leave ${paid}${then ? `, but during negotiations ${then}` : ''}.`;
}

/** What the player's units found in discovery huts. These get a window of their own. */
export const discoveries = (events: GameEvent[], view: PlayerView) =>
  events.flatMap((event) => {
    if (event.type !== 'hut-opened' || event.civ !== view.civ) return [];
    if (event.unit) return [{ title: unitType(event.unit).name, text: 'The people of the hut want to join us, and are ready for orders.' }];
    if (event.city !== undefined) {
      const name = view.cities.find((city) => city.id === event.city)?.name ?? 'A new city';
      return [{ title: name, text: 'The people of the hut join our realm. Their village is now one of our cities.' }];
    }
    if (event.beakers) return [{ title: `${event.beakers} beakers`, text: 'The people of the hut teach us what they know, and it goes to our research.' }];
    return [{ title: `${event.gold} gold`, text: 'The people of the hut welcome us with a gift.' }];
  });

/** What the player's cities finished as the turn passed, other than units, by city. */
export function finished(events: GameEvent[], view: PlayerView): Map<number, string[]> {
  const out = new Map<number, string[]>();
  for (const event of events)
    if (event.type === 'built' && event.civ === view.civ && event.item.kind !== 'unit')
      out.set(event.city, [...(out.get(event.city) ?? []), event.item.kind === 'repair' ? `${itemType(event.item).name} repaired` : `${itemType(event.item).name} finished`]);
  return out;
}

/**
 * What just happened to the player, most pressing first. Rivals' business stays theirs. Fights are left to
 * `battleReports`, huts to `discoveries`, what we learn to a window of its own, and what cities finish to their own screens.
 */
export function describe(events: GameEvent[], view: PlayerView): string[] {
  const nameOf = (id: number) => view.cities.find((city) => city.id === id)?.name ?? 'A city';
  const unitName = (id: number) => unitType(view.units.find((unit) => unit.id === id)!.type).name;
  const pressing = (event: GameEvent) => (event.type === 'robbed' ? 0 : ['halted', 'woken', 'explored'].includes(event.type) ? 1 : 2);
  const passed = events.some((event) => event.type === 'turn-began');
  const out = events
    // When a turn passes only a raid is told, as the rest can be seen on the map.
    .filter((event) => !passed || event.type === 'robbed')
    .sort((a, b) => pressing(a) - pressing(b))
    .flatMap((event): string[] => {
      if (event.type === 'battle' || event.type === 'shot') return [];
      if (event.type === 'city-founded') return event.city.civ === view.civ ? [`${event.city.name} is founded.`] : [];
      if (event.type === 'moved')
        return event.stopped && view.units.some((unit) => unit.id === event.unit && unit.civ === view.civ)
          ? ['Something was in the way, so the move stopped early.']
          : [];
      if (event.civ !== view.civ) return [];
      if (event.type === 'sent') return [`${unitName(event.unit)} will get there in ${count(event.turns, 'turn')}.`];
      if (event.type === 'woken') return [`${unitName(event.unit)} on sentry can see barbarians.`];
      if (event.type === 'explored') return [`${unitName(event.unit)} has explored everything it can walk to.`];
      if (event.type === 'halted')
        return [`${unitName(event.unit)} stopped on the way: ${event.reason === 'danger' ? 'barbarians are near' : 'there is no way on'}.`];
      if (event.type === 'robbed') return [robbed(event, nameOf(event.city))];
      if (event.type === 'camp-cleared')
        return [`Camp cleared. We found ${event.gold} gold there.${event.promoted ? ' Our troops are veterans now.' : ''}`];
      return [];
    });
  return out.length > MOST_MESSAGES ? [...out.slice(0, MOST_MESSAGES - 1), `And ${out.length - MOST_MESSAGES + 1} more.`] : out;
}
