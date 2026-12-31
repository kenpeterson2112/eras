import type { GameEvent } from '../commands.ts';
import { content, techType } from '../content/index.ts';
import type { GameState, Research } from '../state.ts';
import { canLearn, linkOf } from './tree.ts';

export const nothingKnown = (): Research => ({ known: [], queue: [], spent: {}, saved: {}, places: {}, spare: 0 });

/** Beakers a realm still needs for a tech. */
export const beakersLeft = ({ spent, saved }: Research, tech: string) =>
  techType(tech).beakers - (spent[tech] ?? 0) - (saved[tech] ?? 0);

/** Turns until each tech in line is learned at this much science a turn, or null where there is none. */
export function turnsToLearn(research: Research, science: number, queue = research.queue): (number | null)[] {
  let needed = -research.spare;
  return queue.map((tech) => {
    needed += beakersLeft(research, tech);
    return science > 0 ? Math.max(1, Math.ceil(needed / science)) : null;
  });
}

/** Why a realm cannot line these techs up, or null if it can. */
export function whyNotQueue({ known }: Research, era: string, queue: string[]): string | null {
  const most = content.rules.research.queue;
  if (queue.length > most) return `Only ${most} techs can be lined up at once.`;
  const learned = [...known];
  for (const id of queue) {
    const tech = content.techs.find((other) => other.id === id);
    if (!tech) return 'There is no such tech.';
    if (learned.includes(id)) return `${tech.name} is already ${known.includes(id) ? 'known' : 'in line'}.`;
    if (!canLearn(learned, era, tech)) return `${tech.name} needs every tech in the level below it first.`;
    learned.push(id);
  }
  return null;
}

/** The part of a line that can still be researched in order, for when something is taken out of it. */
export function tidyQueue(research: Research, era: string, queue: string[]): string[] {
  const kept: string[] = [];
  for (const tech of queue) if (whyNotQueue(research, era, [...kept, tech]) === null) kept.push(tech);
  return kept;
}

/** A realm learns a tech, and everyone still without it finds it a little easier. Changes `state`. */
function discover(state: GameState, civ: number, tech: string): GameEvent {
  const { catchUpPerDiscovery, catchUpCap } = content.rules.research;
  const { beakers } = techType(tech);
  const place = 1 + state.research.filter(({ known }) => known.includes(tech)).length;
  state.research = state.research.map((research, id) => {
    if (id === civ) {
      const { [tech]: _, ...spent } = research.spent;
      const { [tech]: __, ...saved } = research.saved;
      return {
        ...research, known: [...research.known, tech], queue: research.queue.filter((other) => other !== tech),
        spent, saved, places: { ...research.places, [tech]: place },
      };
    }
    if (research.known.includes(tech)) return research;
    const before = research.saved[tech] ?? 0;
    const cut = Math.round(beakersLeft(research, tech) * catchUpPerDiscovery);
    return { ...research, saved: { ...research.saved, [tech]: Math.min(before + cut, Math.floor(beakers * catchUpCap)) } };
  });
  const { known, queue } = state.research[civ];
  const link = linkOf(tech);
  const complete = !!link?.techs.every((other) => known.includes(other));
  const prize = complete && link!.prize && !(link!.prize.id in state.contested) ? link!.prize.id : undefined;
  if (prize) state.contested = { ...state.contested, [prize]: civ };
  return { type: 'discovered', civ, tech, place, next: queue[0], link: complete ? link!.techs : undefined, prize };
}

/** Puts beakers into what a realm is researching. What is left over goes to the next tech in line, or is kept for it. Changes `state`. */
export function addBeakers(state: GameState, civ: number, beakers: number): GameEvent[] {
  const events: GameEvent[] = [];
  const put = (change: Partial<Research>) => {
    state.research = state.research.map((research, id) => (id === civ ? { ...research, ...change } : research));
  };
  put({ spare: state.research[civ].spare + beakers });
  for (;;) {
    const { queue: [tech], spare, spent } = state.research[civ];
    if (!tech) return events;
    const left = beakersLeft(state.research[civ], tech);
    if (spare < left) {
      put({ spare: 0, spent: { ...spent, [tech]: (spent[tech] ?? 0) + spare } });
      return events;
    }
    put({ spare: spare - left });
    events.push(discover(state, civ, tech));
  }
}
