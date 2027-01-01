import { content } from '../rules/content/index.ts';
import type { Archetype } from '../rules/content/index.ts';
import { diceFor, shuffled } from '../rules/random.ts';
import type { Setup } from '../rules/state.ts';

/** How a civ plays when the computer runs it. It follows from the seed alone, so a game can be played again just from its setup. */
export function styleOf({ seed }: Pick<Setup, 'seed'>, civ: number): Archetype {
  const styles = shuffled(content.archetypes, diceFor(seed, 'styles'));
  return styles[civ % styles.length];
}
