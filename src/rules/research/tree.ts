import { content, FACES, techType } from '../content/index.ts';
import type { Face, Tech, TechLink, Unlock } from '../content/index.ts';

const eraIndex = new Map(content.eras.map(({ id }, i) => [id, i]));

/** Whether a realm that has got as far as `reached` has reached this era. */
export const hasReached = (era: string, reached: string) => eraIndex.get(era)! <= eraIndex.get(reached)!;

export const techsOf = (era: string): Tech[] => content.techs.filter((tech) => tech.era === era);

/** How many levels a face has in an era. */
export const topLevel = (era: string, face: Face) => Math.max(0, ...techsOf(era).filter((tech) => tech.face === face).map((tech) => tech.level));

/** The highest level of a face that is complete, with every level below it, in one era. */
export function faceLevel(known: string[], era: string, face: Face): number {
  const open = techsOf(era).filter((tech) => tech.face === face && !known.includes(tech.id));
  return Math.min(topLevel(era, face), ...open.map((tech) => tech.level - 1));
}

/** Whether a tech can be researched now: every tech in the levels below it on its face is known. */
export const canLearn = (known: string[], era: string, { id, era: from, face, level }: Tech) =>
  !known.includes(id) && hasReached(from, era) && faceLevel(known, from, face) >= level - 1;

export const openTechs = (known: string[], era: string): Tech[] => content.techs.filter((tech) => canLearn(known, era, tech));

/** The techs still to learn to get to one, in order, with it at the end. */
export function wayTo(known: string[], goal: Tech): string[] {
  if (known.includes(goal.id)) return [];
  const below = techsOf(goal.era).filter((tech) => tech.face === goal.face && tech.level < goal.level && !known.includes(tech.id));
  return [...below.sort((a, b) => a.level - b.level), goal].map((tech) => tech.id);
}

/** Whether a realm has what brings something of this era into the game. */
export function isUnlocked(known: string[], { unlock, era }: { unlock?: Unlock; era: string }): boolean {
  if (!unlock) return true;
  return 'tech' in unlock ? known.includes(unlock.tech) : faceLevel(known, era, unlock.face) >= unlock.level;
}

/** Something a tech can bring. */
export interface Brought {
  kind: 'unit' | 'building' | 'improvement';
  id: string;
  name: string;
  era: string;
  unlock?: Unlock;
  waitsFor?: string;
}
const everything: Brought[] = [
  ...content.units.map((unit) => ({ ...unit, kind: 'unit' as const })),
  ...content.buildings.map((building) => ({ ...building, kind: 'building' as const })),
  ...content.improvements.map((improvement) => ({ ...improvement, kind: 'improvement' as const })),
];

/** What a tech brings to a realm that already knows some others. */
export const unlockedBy = (known: string[], tech: string): Brought[] =>
  everything.filter((thing) => !thing.waitsFor && !isUnlocked(known, thing) && isUnlocked([...known, tech], thing));

/** What a tech has a part in bringing, with what waits for a later part of the game. */
export const bringsWith = ({ id, face, level, era }: Tech): Brought[] =>
  everything.filter(
    ({ unlock, era: from }) => unlock && ('tech' in unlock ? unlock.tech === id : from === era && unlock.face === face && unlock.level === level),
  );

/** The one link a tech has, if it has one. */
export const linkOf = (tech: string): TechLink | undefined => content.techLinks.find((link) => link.techs.includes(tech));

export const eraOfLink = ({ techs: [first] }: TechLink) => techType(first).era;

/** The links whose two techs a realm knows. */
export const lockedLinks = (known: string[]): TechLink[] =>
  content.techLinks.filter((link) => link.techs.every((tech) => known.includes(tech)));

/** How far a realm has got on each face in one era. */
export const faceLevels = (known: string[], era: string) => FACES.map((face) => ({ face, level: faceLevel(known, era, face) }));

