import { content } from '../content/index.ts';
import type { MapShape, MapSize } from '../content/index.ts';
import type { PLACED_TERRAIN } from '../content/schema.ts';
import { dice, diceFor, seedNumber } from '../random.ts';
import { neighbours, tileCentre, tileCount, SQRT3 } from './hex.ts';
import type { Grid } from './hex.ts';
import type { GameMap } from './map.ts';
import { layered, makeNoise } from './noise.ts';
import { makeRivers } from './rivers.ts';

export interface MapOptions {
  seed: string;
  size: MapSize;
  shape: MapShape;
  /** How much of the map is land, in percent. */
  landPercent: number;
  /** From -50, dry, to 50, wet. */
  moisture: number;
}

type Placed = (typeof PLACED_TERRAIN)[number];
const LOWLAND: Placed[] = ['grassland', 'forest', 'marsh', 'desert'];

/**
 * Map forge's generator. The same seed and settings make the same coasts as they do there. What covers the
 * land is broken into smaller patches: woods, ridges of hills, and more rivers.
 */
export function makeMap(options: MapOptions): GameMap {
  const { columns, rows } = content.map.sizes[options.size];
  const shape = content.map.shapes[options.shape];
  const mix = content.map.terrainMix;
  const patch = content.map.patches;
  const grid: Grid = { columns, rows };
  const count = tileCount(grid);
  const beside = Array.from({ length: count }, (_, i) => neighbours(grid, i));
  const width = columns * SQRT3;
  const depth = rows * 1.5;

  // Height, ridges and moisture from noise, sinking towards the rim.
  const roll = dice(seedNumber(options.seed));
  const heightNoise = makeNoise(roll);
  const warpNoise = makeNoise(roll);
  const moistNoise = makeNoise(roll);
  const ridgeNoise = makeNoise(roll);
  const varyNoise = makeNoise(roll);
  const ox = roll() * 1000;
  const oy = roll() * 1000;
  const woodNoise = makeNoise(roll);
  const chainNoise = makeNoise(roll);
  const f = shape.detail / width;
  const height = new Float32Array(count);
  const ridge = new Float32Array(count);
  const moist = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const { x, z: y } = tileCentre(grid, i);
    const bend = shape.warp * width * 0.08;
    const wx = x + bend * layered(warpNoise, x * f * 0.7 + ox, y * f * 0.7 + oy, 3);
    const wy = y + bend * layered(warpNoise, x * f * 0.7 + oy + 31, y * f * 0.7 + ox + 17, 3);
    const nx = (2 * x) / width - 1;
    const ny = (2 * y) / depth - 1;
    const out = Math.pow(Math.pow(Math.abs(nx), 4) + Math.pow(Math.abs(ny), 4), 0.25);
    const e = Math.min(1, Math.max(0, (out - shape.edgeStart) / (1.02 - shape.edgeStart)));
    height[i] = layered(heightNoise, wx * f + ox, wy * f + oy, 6) - shape.edgeDrop * e * e * (3 - 2 * e);
    ridge[i] = 1 - Math.abs(layered(ridgeNoise, wx * f * 1.6 + 7, wy * f * 1.6 + 3, 4));
    moist[i] = layered(moistNoise, x * f * 1.3 + ox + 50, y * f * 1.3 + oy + 90, 4);
  }

  // Set the sea level to leave the chosen share of land, with open water all round the rim.
  const onRim = (i: number) => beside[i].length < 6;
  const sea = Array.from(height).sort((a, b) => a - b)[Math.floor(count * (1 - options.landPercent / 100))];
  const land = Array.from(height, (h, i) => h > sea && !onRim(i));

  // Drop one-tile specks of land and fill tiny ponds.
  for (const speck of patches(beside, land, true)) if (speck.length < 2) for (const i of speck) land[i] = false;
  for (const pond of patches(beside, land, false))
    if (!pond.some(onRim) && pond.length < 3)
      for (const i of pond) {
        land[i] = true;
        height[i] = sea + 1e-4;
      }

  const toWater = stepsFrom(beside, (i) => !land[i]);
  const toLand = stepsFrom(beside, (i) => land[i]);
  const landTiles = [...land.keys()].filter((i) => land[i]);

  // Rank land by height plus ridges, so mountains form ranges.
  const rise = new Float32Array(count);
  const peak = landTiles.reduce((top, i) => Math.max(top, height[i]), -9);
  for (const i of landTiles) {
    const { x, z: y } = tileCentre(grid, i);
    const whole = ((height[i] - sea) / (peak - sea + 1e-6)) * 0.55 + ridge[i] * 0.45 * Math.min(1, toWater[i] / 2.5);
    // Ridges run where this noise crosses zero, which draws long thin lines.
    const s = 1 / (patch.ridgeTiles * SQRT3);
    const chain = 1 - Math.min(1, 3 * Math.abs(layered(chainNoise, x * s, y * s, 2)));
    rise[i] = whole * (1 - patch.ridgeShare) + chain * patch.ridgeShare;
  }
  const riseRank = ranked(rise, landTiles);
  let terrain: Placed[] = new Array(count).fill('deep-sea');
  const low: number[] = [];
  for (const i of landTiles) {
    if (riseRank[i] > mix.mountainsAbove && toWater[i] > 1) terrain[i] = 'mountains';
    else if (riseRank[i] > mix.hillsAbove) terrain[i] = 'hills';
    else low.push(i);
  }
  // A lone peak becomes hills.
  for (const i of landTiles)
    if (terrain[i] === 'mountains' && !beside[i].some((n) => terrain[n] === 'mountains')) terrain[i] = 'hills';

  // Lowland by moisture.
  for (const i of low) {
    const { x, z: y } = tileCentre(grid, i);
    const whole = moist[i] + 0.35 * Math.exp(-(toWater[i] - 1) / 2.2) + 0.06 * varyNoise(x * f * 6, y * f * 6);
    const s = 1 / (patch.forestTiles * SQRT3);
    moist[i] = whole * (1 - patch.forestShare) + layered(woodNoise, x * s, y * s, 2) * patch.forestShare;
  }
  const moistRank = ranked(moist, low);
  const wet = Math.max(-0.5, Math.min(0.5, options.moisture / 100));
  for (const i of low) {
    if (moistRank[i] > mix.marshAbove - wet * 0.36 && riseRank[i] < mix.marshBelowHeight + wet * 0.3)
      terrain[i] = 'marsh';
    else if (moistRank[i] > mix.forestAbove - wet * 0.5) terrain[i] = 'forest';
    else if (moistRank[i] < Math.max(0, mix.desertBelow - wet * 0.5) && toWater[i] >= (wet < -0.2 ? 1 : 2))
      terrain[i] = 'desert';
    else terrain[i] = 'grassland';
  }
  // Smooth the lowland, so each kind forms patches.
  const next = [...terrain];
  for (const i of low) {
    const near = (kind: Placed) => beside[i].filter((n) => land[n] && terrain[n] === kind).length;
    const own = near(terrain[i]);
    let best = terrain[i];
    let most = own;
    for (const kind of LOWLAND)
      if (near(kind) > most) {
        best = kind;
        most = near(kind);
      }
    if (own === 0 || most >= 4) next[i] = best;
  }
  terrain = next;
  for (const i of low) if (terrain[i] === 'marsh' && toWater[i] > (wet > 0.2 ? 5 : 3)) terrain[i] = 'grassland';

  for (const body of patches(beside, land, false)) {
    const lake = !body.some(onRim) && body.length <= 24;
    for (const i of body) terrain[i] = lake ? 'lake' : toLand[i] <= 1 ? 'shallows' : toLand[i] <= 3 ? 'sea' : 'deep-sea';
  }

  const rivers = makeRivers(
    grid,
    (i) => land[i],
    (i) => terrain[i] === 'hills' || terrain[i] === 'mountains',
    rise,
    diceFor(options.seed, 'rivers'),
  );
  return { ...grid, terrain, ...rivers };
}

/** Groups of touching tiles that are all land, or all water. */
export function patches(beside: (readonly number[])[], land: boolean[], want: boolean): number[][] {
  const seen = new Set<number>();
  const out: number[][] = [];
  for (let i = 0; i < land.length; i++) {
    if (land[i] !== want || seen.has(i)) continue;
    const patch = [i];
    seen.add(i);
    for (const tile of patch)
      for (const n of beside[tile])
        if (land[n] === want && !seen.has(n)) {
          seen.add(n);
          patch.push(n);
        }
    out.push(patch);
  }
  return out;
}

/** Steps from each tile to the nearest one that counts as a source. */
export function stepsFrom(beside: (readonly number[])[], isSource: (tile: number) => boolean): number[] {
  const steps = beside.map((_, i): number => (isSource(i) ? 0 : 999));
  const queue = [...steps.keys()].filter((i) => steps[i] === 0);
  for (const tile of queue)
    for (const n of beside[tile])
      if (steps[n] > steps[tile] + 1) {
        steps[n] = steps[tile] + 1;
        queue.push(n);
      }
  return steps;
}

/** Each listed tile's place in order, from 0 for the lowest to 1 for the highest. */
function ranked(values: Float32Array, tiles: number[]): Float32Array {
  const rank = new Float32Array(values.length);
  [...tiles]
    .sort((a, b) => values[a] - values[b])
    .forEach((tile, place) => (rank[tile] = place / Math.max(1, tiles.length - 1)));
  return rank;
}
