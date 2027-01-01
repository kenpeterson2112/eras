import { content } from '../rules/content/index.ts';
import type { MapShape, MapSize } from '../rules/content/index.ts';
import { defaultSetup } from '../rules/new-game.ts';
import type { Setup } from '../rules/state.ts';

export interface Batch {
  games: number;
  /** One size or shape for every game, or all of them in turn. */
  size?: MapSize;
  shape?: MapShape;
  /** Starts every seed, so another word gives other games. */
  seed: string;
}

/** The games of a batch, spread evenly over map sizes, shapes and leaders. */
export function planGames({ games, size, shape, seed }: Batch): Setup[] {
  const sizes = size ? [size] : (Object.keys(content.map.sizes) as MapSize[]);
  const shapes = shape ? [shape] : (Object.keys(content.map.shapes) as MapShape[]);
  return Array.from({ length: games }, (_, i) => ({
    ...defaultSetup(`${seed}-${i + 1}`, sizes[i % sizes.length]),
    shape: shapes[Math.floor(i / sizes.length) % shapes.length],
    leader: content.leaders[i % content.leaders.length].id,
  }));
}
