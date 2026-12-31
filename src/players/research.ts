import { content, techType } from '../rules/content/index.ts';
import { beakersLeft } from '../rules/research/learn.ts';
import { openTechs, wayTo } from '../rules/research/tree.ts';
import { best } from './orders.ts';
import type { Orders } from './orders.ts';

/** Lines up the way to the first tech its style wants, or else the cheapest that is open. */
export function chooseResearch(orders: Orders) {
  const { view, civ, style, cities } = orders;
  const research = view.research[civ];
  if (research.queue.length || !cities.length) return;
  const goal = style.techs.find((tech) => !research.known.includes(tech));
  const next = goal
    ? wayTo(research.known, techType(goal))
    : [best(openTechs(research.known, view.era), ({ id }) => -beakersLeft(research, id))?.id].filter((id) => id !== undefined);
  if (next.length) orders.give({ type: 'research', queue: next.slice(0, content.rules.research.queue) });
}
