import { content, terrainType } from '../content/index.ts';
import type { Dice } from '../random.ts';
import { distance, neighbours, tileCount, tilesWithin } from './hex.ts';
import { isLand } from './map.ts';
import type { GameMap } from './map.ts';
import { patches } from './make-map.ts';

const STARTABLE = new Set(['grassland', 'plains', 'forest', 'hills']);

/** Tiles a city founded on the start spot could work. */
const inReach = (map: GameMap, start: number) => tilesWithin(map, start, content.rules.cities.radius).filter((t) => t !== start);
const countOf = (map: GameMap, tiles: readonly number[], kinds: string[]) => tiles.filter((t) => kinds.includes(map.terrain[t])).length;

/** Good, well spaced start spots, best first. A cramped map may give fewer than asked for. */
export function pickStarts(map: GameMap, count: number): number[] {
  const { coastBonus, smallestLandmass, smallestShareOfLand, tileValue, needs, needBonus } = content.map.starts;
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
    .map((tile) => {
      const tiles = inReach(map, tile);
      const met = needs.reduce((sum, { terrain, atLeast }) => sum + Math.min(atLeast, countOf(map, tiles, terrain)), 0);
      return {
        tile,
        score:
          tiles.reduce((sum, t) => sum + tileValue[map.terrain[t]], 0) +
          met * needBonus +
          (beside[tile].some((n) => !land[n]) ? coastBonus : 0),
      };
    })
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

/**
 * Changes a few tiles around the start spots so that each has the food, forest
 * and hills it needs in reach. Nothing is taken from a start that has none to spare.
 */
export function balanceStarts(map: GameMap, starts: number[], roll: Dice): GameMap {
  const { needs } = content.map.starts;
  const out = { ...map, terrain: [...map.terrain] };
  const reach = starts.map((start) => inReach(out, start));
  const canSpare = (tile: number) =>
    isLand(out, tile) &&
    out.terrain[tile] !== 'mountains' &&
    !starts.includes(tile) &&
    // Rivers rise in the hills, so those stay.
    !(out.terrain[tile] === 'hills' && out.riverEdges[tile]) &&
    reach.every(
      (tiles) =>
        !tiles.includes(tile) ||
        needs.every(({ terrain, atLeast }) => !terrain.includes(out.terrain[tile]) || countOf(out, tiles, terrain) > atLeast),
    );
  for (const tiles of reach)
    for (const { terrain: wanted, atLeast } of needs)
      while (countOf(out, tiles, wanted) < atLeast) {
        // Next to more of the same, so it joins a patch rather than standing alone.
        const spare = tiles
          .filter((tile) => !wanted.includes(out.terrain[tile]) && canSpare(tile))
          .map((tile) => ({ tile, fit: countOf(out, neighbours(out, tile), wanted) + roll() }))
          .sort((a, b) => b.fit - a.fit);
        if (!spare.length) break;
        out.terrain[spare[0].tile] = wanted[0];
      }
  return out;
}
