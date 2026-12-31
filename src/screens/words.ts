import { itemType } from '../rules/cities/build.ts';
import type { Yield } from '../rules/cities/yields.ts';
import type { GameEvent } from '../rules/commands.ts';
import { improvementType, unitType } from '../rules/content/index.ts';
import type { PlayerView } from '../rules/sight.ts';

export const list = (items: (string | false | undefined | null)[]) => items.filter(Boolean).join(', ');
export const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Food, wood and ore in words, leaving out what there is none of. */
export const amounts = ({ food = 0, wood = 0, ore = 0 }: Partial<Yield>) =>
  list([food > 0 && `${food} food`, wood > 0 && `${wood} wood`, ore > 0 && `${ore} ore`]) || 'Nothing';

/** Attack and defense, for units whose numbers are settled. */
export function strength(type: string): string {
  const { attack, defense } = unitType(type);
  return attack === null || defense === null ? '' : `Attack ${attack}, defense ${defense}`;
}

const MOST_MESSAGES = 4;

/** What just happened to the player, most useful first. Rivals' business stays theirs. */
export function describe(events: GameEvent[], view: PlayerView): string[] {
  const nameOf = (id: number) => view.cities.find((city) => city.id === id)?.name ?? 'A city';
  const out = events.flatMap((event): string[] => {
    if (event.type === 'city-founded') return event.city.civ === view.civ ? [`${event.city.name} is founded.`] : [];
    if (event.type === 'moved')
      return event.stopped && view.units.some((unit) => unit.id === event.unit && unit.civ === view.civ)
        ? ['Something was in the way, so the move stopped early.']
        : [];
    if (event.civ !== view.civ) return [];
    if (event.type === 'built') return [`${nameOf(event.city)} finished ${itemType(event.item).name}.`];
    if (event.type === 'resized')
      return [event.grew ? `${nameOf(event.city)} grew to size ${event.size}.` : `${nameOf(event.city)} is starving, and shrank to size ${event.size}.`];
    if (event.type === 'improved')
      return [`${improvementType(event.improvement).name} finished.${event.levelled ? ' The workers got better at their job.' : ''}`];
    return [];
  });
  return out.length > MOST_MESSAGES ? [...out.slice(0, MOST_MESSAGES - 1), `And ${out.length - MOST_MESSAGES + 1} more.`] : out;
}
