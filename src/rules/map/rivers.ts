import type { Dice } from '../random.ts';
import { shuffled } from '../random.ts';
import { content } from '../content/index.ts';
import { cornerOf, cornerPoint, cornerTiles, nextCorners, tileCount } from './hex.ts';
import type { Corner, Grid } from './hex.ts';
import type { GameMap } from './map.ts';

/**
 * Runs rivers along the edges between tiles, from high ground to the water.
 * Works inland from the coast, always growing from the lowest corner so far,
 * so every corner knows its way down before any river starts.
 */
export function makeRivers(
  grid: Grid,
  land: (tile: number) => boolean,
  high: (tile: number) => boolean,
  height: ArrayLike<number>,
  roll: Dice,
): Pick<GameMap, 'rivers' | 'riverEdges'> {
  const { landTilesPerRiver, sourceSpacing, shortest } = content.map.rivers;
  const level = new Map<Corner, number>();
  const down = new Map<Corner, Corner>();
  const open: { corner: Corner; level: number }[] = [];
  const inland: Corner[] = [];
  let landTiles = 0;

  const seen = new Set<Corner>();
  for (let tile = 0; tile < tileCount(grid); tile++) {
    if (!land(tile)) continue;
    landTiles++;
    for (let k = 0; k < 6; k++) {
      const corner = cornerOf(grid, tile, k);
      if (seen.has(corner)) continue;
      seen.add(corner);
      const around = cornerTiles(grid, corner);
      if (around.length === 3 && around.every(land)) {
        inland.push(corner);
        level.set(corner, around.reduce((sum, t) => sum + height[t], 0) / 3 + roll() * 0.05);
      } else open.push({ corner, level: -Infinity });
    }
  }

  while (open.length) {
    let lowest = 0;
    for (let i = 1; i < open.length; i++) if (open[i].level < open[lowest].level) lowest = i;
    const [here] = open.splice(lowest, 1);
    for (const next of nextCorners(grid, here.corner)) {
      if (!level.has(next) || down.has(next)) continue;
      down.set(next, here.corner);
      open.push({ corner: next, level: Math.max(here.level, level.get(next)!) });
    }
  }

  const rivers: Corner[][] = [];
  const riverEdges = new Array<number>(tileCount(grid)).fill(0);
  const wet = new Set<Corner>();
  const sources: { x: number; z: number }[] = [];
  const wanted = Math.round(landTiles / landTilesPerRiver);
  for (const source of shuffled(inland.filter((c) => cornerTiles(grid, c).some(high)), roll)) {
    if (rivers.length >= wanted) break;
    const at = cornerPoint(grid, source);
    if (wet.has(source) || sources.some((s) => Math.hypot(s.x - at.x, s.z - at.z) < sourceSpacing)) continue;
    const course = [source];
    while (down.has(course[course.length - 1])) {
      course.push(down.get(course[course.length - 1])!);
      if (wet.has(course[course.length - 1])) break;
    }
    if (course.length <= shortest) continue;
    sources.push(at);
    rivers.push(course);
    course.forEach((corner, i) => {
      wet.add(corner);
      if (i) markEdge(grid, riverEdges, course[i - 1], corner);
    });
  }
  return { rivers, riverEdges };
}

function markEdge(grid: Grid, edges: number[], a: Corner, b: Corner) {
  for (const tile of cornerTiles(grid, a))
    for (let d = 0; d < 6; d++) {
      const from = cornerOf(grid, tile, d);
      const to = cornerOf(grid, tile, (d + 1) % 6);
      if ((from === a && to === b) || (from === b && to === a)) edges[tile] |= 1 << d;
    }
}
