import { content, terrainType } from '../content/index.ts';
import { distance, neighbours, tileCount, tilesWithin } from './hex.ts';
import { isLand } from './map.ts';
import type { GameMap } from './map.ts';
import { patches } from './make-map.ts';

const STARTABLE = new Set(['grassland', 'plains', 'forest', 'hills']);

/** Good, well spaced start spots, best first. A cramped map may give fewer than asked for. */
export function pickStarts(map: GameMap, count: number): number[] {
  const { coastBonus, smallestLandmass, smallestShareOfLand, tileValue } = content.map.starts;
  const beside = Array.from({ length: tileCount(map) }, (_, i) => neighbours(map, i));
  const land = beside.map((_, i) => isLand(map, i));
  // Mountains wall off land for everyone but scouts, so a start needs enough open ground to settle.
  const open = land.map((dry, i) => dry && !terrainType(map.terrain[i]).onlyFor);
  const total = land.filter(Boolean).length;
  const spots = patches(beside, open, true)
    .filter((patch) => patch.length >= Math.max(smallestLandmass, total * smallestShareOfLand))
    .flat()
    .filter((tile) => STARTABLE.has(map.terrain[tile]))
    .sort((a, b) => a - b)
    .map((tile) => ({
      tile,
      score:
        tilesWithin(map, tile, 2).reduce((sum, t) => sum + tileValue[map.terrain[t]], 0) +
        (beside[tile].some((n) => !land[n]) ? coastBonus : 0),
    }))
    .sort((a, b) => b.score - a.score);

  let best: number[] = [];
  const ideal = Math.max(6, Math.round(Math.sqrt(total / count) * 0.95));
  for (let apart = ideal; apart >= 4; apart--) {
    const picked: number[] = [];
    for (const { tile } of spots) {
      if (picked.every((other) => distance(map, tile, other) >= apart)) picked.push(tile);
      if (picked.length === count) return picked;
    }
    if (picked.length > best.length) best = picked;
  }
  return best;
}
