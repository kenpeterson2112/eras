import { content } from '../rules/content/index.ts';
import type { MapShape, MapSize } from '../rules/content/index.ts';
import { defaultSetup } from '../rules/new-game.ts';
import type { Setup } from '../rules/state.ts';

const GAME = 'https://kenpeterson2112.github.io/eras/';

/** An address that plays a simulated game again on the map. */
export const watchLink = ({ seed, size, shape, leader }: Setup) => `${GAME}?${new URLSearchParams({ watch: seed, size, shape, leader })}`;

/** The game that such an address asks for, or undefined if it asks for none that could be played. */
export function watchedSetup(query: string): Setup | undefined {
  const asked = new URLSearchParams(query);
  const seed = asked.get('watch');
  const [size, shape, leader] = ['size', 'shape', 'leader'].map((key) => asked.get(key) ?? '');
  const known = size in content.map.sizes && shape in content.map.shapes && content.leaders.some(({ id }) => id === leader);
  return seed && known ? { ...defaultSetup(seed, size as MapSize), shape: shape as MapShape, leader } : undefined;
}
