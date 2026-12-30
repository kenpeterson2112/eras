import { cornerPoint, cornerTiles, tileCentre, SQRT3 } from '../rules/map/hex.ts';
import { isLand } from '../rules/map/map.ts';
import type { GameMap } from '../rules/map/map.ts';
import { layered, makeNoise } from '../rules/map/noise.ts';
import { diceFor } from '../rules/random.ts';
import { clamp, mix, smooth } from './maths.ts';

/** How each terrain shapes the smooth landscape. Warmth and wetness pick the ground colours. */
interface Lie {
  height: number;
  warmth: number;
  wetness: number;
  /** Height of rolling bumps. */
  bumps?: number;
  /** Height of sharp ridges. */
  ridges?: number;
}
const LIE: Record<string, Lie> = {
  grassland: { height: 0.24, warmth: 0.56, wetness: 0.53, bumps: 0.07 },
  plains: { height: 0.22, warmth: 0.47, wetness: 0.38, bumps: 0.05 },
  forest: { height: 0.28, warmth: 0.5, wetness: 0.82, bumps: 0.12 },
  hills: { height: 0.62, warmth: 0.47, wetness: 0.46, bumps: 0.62 },
  mountains: { height: 1.15, warmth: 0.4, wetness: 0.5, bumps: 0.3, ridges: 2.1 },
  desert: { height: 0.2, warmth: 0.85, wetness: 0.2, bumps: 0.1 },
  marsh: { height: 0.09, warmth: 0.55, wetness: 1, bumps: 0.03 },
  tundra: { height: 0.24, warmth: 0.27, wetness: 0.5, bumps: 0.08 },
  shallows: { height: -0.42, warmth: 0.6, wetness: 0.55 },
  lake: { height: -0.5, warmth: 0.55, wetness: 0.55 },
  sea: { height: -1.1, warmth: 0.6, wetness: 0.55 },
  'deep-sea': { height: -2, warmth: 0.6, wetness: 0.55 },
};
const MARGIN = 2.5;
/** Rivers stay this far above the sea, or it would cut them off with a hard edge at the mouth. */
const SEA_CLEARANCE = 0.045;

export interface RiverPoint {
  x: number;
  z: number;
  /** Height of the water. */
  level: number;
  width: number;
}

/** The game's tiles turned into one smooth height field, with its rivers cut into it. */
export class Landscape {
  readonly map: GameMap;
  readonly minX = -SQRT3 / 2 - MARGIN;
  readonly minZ = -1 - MARGIN;
  readonly width: number;
  readonly depth: number;
  /** Points across and down. */
  readonly nx: number;
  readonly nz: number;
  readonly height: Float32Array;
  readonly warmth: Float32Array;
  readonly wetness: Float32Array;
  readonly rivers: RiverPoint[][] = [];

  /** `spacing` is the distance between points: smaller is finer and slower. */
  constructor(map: GameMap, seed: string, spacing: number) {
    this.map = map;
    this.width = SQRT3 * (map.columns + 0.5) + MARGIN * 2;
    this.depth = 1.5 * map.rows + 0.5 + MARGIN * 2;
    this.nx = Math.ceil(this.width / spacing) + 1;
    this.nz = Math.ceil(this.depth / spacing) + 1;
    this.height = new Float32Array(this.nx * this.nz);
    this.warmth = new Float32Array(this.height.length);
    this.wetness = new Float32Array(this.height.length);
    this.raise(seed);
    for (const course of map.rivers) this.carve(course);
  }

  xAt = (i: number) => this.minX + (i / (this.nx - 1)) * this.width;
  zAt = (j: number) => this.minZ + (j / (this.nz - 1)) * this.depth;

  heightAt(x: number, z: number): number {
    const u = clamp(((x - this.minX) / this.width) * (this.nx - 1), 0, this.nx - 1.001);
    const v = clamp(((z - this.minZ) / this.depth) * (this.nz - 1), 0, this.nz - 1.001);
    const i = Math.floor(u);
    const j = Math.floor(v);
    const k = j * this.nx + i;
    const h = this.height;
    return mix(mix(h[k], h[k + 1], u - i), mix(h[k + this.nx], h[k + this.nx + 1], u - i), v - j);
  }

  slopeAt(x: number, z: number): number {
    const e = 0.2;
    return (
      Math.hypot(
        this.heightAt(x + e, z) - this.heightAt(x - e, z),
        this.heightAt(x, z + e) - this.heightAt(x, z - e),
      ) /
      (2 * e)
    );
  }

  /** Distance to the nearest river bank, up to 1. */
  riverAt(x: number, z: number): number {
    let near = 1;
    for (const river of this.rivers)
      for (const p of river) near = Math.min(near, Math.hypot(p.x - x, p.z - z) - p.width);
    return near;
  }

  /** Blends each tile into its neighbours, keeping the shoreline close to the true hex edges. */
  private raise(seed: string) {
    const { map } = this;
    const noise = makeNoise(diceFor(seed, 'landscape'));
    const lies = map.terrain.map((id) => LIE[id]);
    const land = map.terrain.map((_, tile) => isLand(map, tile));
    const ridge = (x: number, z: number) => {
      let sum = 0;
      let strength = 0.55;
      let weight = 1;
      for (let i = 0; i < 5; i++) {
        const n = clamp(1 - Math.abs(noise(x, z)) * 1.3) ** 2 * weight;
        weight = clamp(n * 1.6);
        sum += strength * n;
        strength *= 0.5;
        x = x * 2.07 + 5;
        z = z * 2.07 + 3;
      }
      return sum;
    };

    for (let j = 0, k = 0; j < this.nz; j++)
      for (let i = 0; i < this.nx; i++, k++) {
        const x0 = this.xAt(i);
        const z0 = this.zAt(j);
        // A small bend in the ground, so edges wander like a real coast.
        const x = x0 + layered(noise, x0 * 0.9 + 40, z0 * 0.9, 2) * 0.24;
        const z = z0 + layered(noise, x0 * 0.9, z0 * 0.9 + 80, 2) * 0.24;
        let total = 0;
        let ground = 0;
        let groundHeight = 0;
        let waterHeight = 0;
        let bumps = 0;
        let ridges = 0;
        let warmth = 0;
        let wetness = 0;
        const row0 = Math.round(z / 1.5);
        for (let row = row0 - 1; row <= row0 + 1; row++) {
          const column0 = Math.round(x / SQRT3 - (row & 1) / 2);
          for (let column = column0 - 1; column <= column0 + 1; column++) {
            const dx = SQRT3 * (column + (row & 1) / 2) - x;
            const dz = 1.5 * row - z;
            const w = Math.exp(-1.7 * (dx * dx + dz * dz));
            const on = row >= 0 && column >= 0 && row < map.rows && column < map.columns;
            const tile = row * map.columns + column;
            const lie = on ? lies[tile] : LIE['deep-sea'];
            total += w;
            warmth += w * lie.warmth;
            wetness += w * lie.wetness;
            if (on && land[tile]) {
              ground += w;
              groundHeight += w * lie.height;
              bumps += w * (lie.bumps ?? 0);
              ridges += w * (lie.ridges ?? 0);
            } else waterHeight += w * lie.height;
          }
        }
        // From -1 in open water to 1 inland. The shore is where it crosses 0.
        const shore = (2 * ground) / total - 1;
        if (shore > 0) {
          const inland = smooth(0, 0.75, shore);
          const seat = this.seat(x0, z0);
          this.height[k] =
            0.015 +
            (groundHeight / ground) * inland +
            (bumps / total) * inland * seat * (layered(noise, x0 * 0.62 + 90, z0 * 0.62, 3) + 0.25) +
            (ridges / total) * inland * ridge(x0 * 0.2 + 30, z0 * 0.2 + 60) * 1.5;
        } else this.height[k] = -0.015 + (waterHeight / (total - ground)) * smooth(0, 0.8, -shore);
        this.warmth[k] = warmth / total + layered(noise, x0 * 0.14 + 500, z0 * 0.14, 3) * 0.05;
        this.wetness[k] = wetness / total + layered(noise, x0 * 0.2 + 700, z0 * 0.2 + 20, 3) * 0.06;
      }
  }

  /** Bumps flatten towards the middle of a tile, so units and cities have somewhere to stand. */
  private seat(x: number, z: number): number {
    const row = Math.round(z / 1.5);
    const shift = (row & 1) / 2;
    const column = Math.round(x / SQRT3 - shift);
    return mix(0.35, 1, smooth(0.25, 0.8, Math.hypot(x - SQRT3 * (column + shift), z - 1.5 * row)));
  }

  private carve(course: number[]) {
    const { map } = this;
    let line = course.map((corner) => cornerPoint(map, corner));
    const mouth = cornerTiles(map, course[course.length - 1]).find((tile) => !isLand(map, tile));
    if (mouth !== undefined) {
      const out = tileCentre(map, mouth);
      const last = line[line.length - 1];
      line.push({ x: mix(last.x, out.x, 0.7), z: mix(last.z, out.z, 0.7) });
    }
    for (let pass = 0; pass < 3; pass++) {
      const next = [line[0]];
      for (let i = 0; i < line.length - 1; i++) {
        const [a, b] = [line[i], line[i + 1]];
        next.push({ x: mix(a.x, b.x, 0.25), z: mix(a.z, b.z, 0.25) }, { x: mix(a.x, b.x, 0.75), z: mix(a.z, b.z, 0.75) });
      }
      next.push(line[line.length - 1]);
      line = next;
    }
    // Water only ever runs down.
    let lowest = Infinity;
    const river = line.map(({ x, z }, i): RiverPoint => {
      lowest = Math.min(lowest, this.heightAt(x, z) - 0.03);
      return { x, z, level: Math.max(lowest, SEA_CLEARANCE), width: mix(0.05, 0.13, Math.sqrt(i / line.length)) };
    });
    this.rivers.push(river);

    for (const { x, z, level, width } of river) {
      const reach = width * 3 + 0.22;
      const i1 = Math.min(this.nx - 1, Math.floor(((x + reach - this.minX) / this.width) * (this.nx - 1)));
      const j1 = Math.min(this.nz - 1, Math.floor(((z + reach - this.minZ) / this.depth) * (this.nz - 1)));
      for (let j = Math.max(0, Math.ceil(((z - reach - this.minZ) / this.depth) * (this.nz - 1))); j <= j1; j++)
        for (let i = Math.max(0, Math.ceil(((x - reach - this.minX) / this.width) * (this.nx - 1))); i <= i1; i++) {
          const away = Math.hypot(this.xAt(i) - x, this.zAt(j) - z);
          if (away > reach) continue;
          const k = j * this.nx + i;
          const bank = mix(level - 0.13, Math.max(level + 0.02, this.height[k]), smooth(width * 0.8, reach, away));
          this.height[k] = Math.min(this.height[k], bank);
        }
    }
  }
}
