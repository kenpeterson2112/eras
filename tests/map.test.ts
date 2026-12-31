import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  cornerOf, cornerPoint, cornerTiles, directionTo, distance, neighbour, neighbours, nextCorners, tileCentre, tileCount,
  tilesWithin, tileUnder,
} from '../src/rules/map/hex.ts';
import { makeMap } from '../src/rules/map/make-map.ts';
import type { MapOptions } from '../src/rules/map/make-map.ts';
import { tileYield } from '../src/rules/cities/yields.ts';
import { isLand, riverBetween } from '../src/rules/map/map.ts';

const grid = { columns: 9, rows: 8 };
const middle = 4 * 9 + 4;
const large: MapOptions = { seed: '284113', size: 'large', shape: 'islands', landPercent: 33, moisture: 0 };

describe('hexes', () => {
  it('has six neighbours, each one step away and pointing back', () => {
    for (const tile of [middle, middle + 9]) {
      expect(neighbours(grid, tile)).toHaveLength(6);
      for (let d = 0; d < 6; d++) {
        const next = neighbour(grid, tile, d);
        expect(distance(grid, tile, next)).toBe(1);
        expect(directionTo(grid, next, tile)).toBe((d + 3) % 6);
        const a = tileCentre(grid, tile);
        const b = tileCentre(grid, next);
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(Math.sqrt(3));
        expect(Math.atan2(b.z - a.z, b.x - a.x)).toBeCloseTo(d <= 3 ? (d * Math.PI) / 3 : ((d - 6) * Math.PI) / 3);
      }
    }
  });

  it('counts the tiles in a radius', () => {
    expect([0, 1, 2, 3].map((r) => tilesWithin(grid, middle, r).length)).toEqual([1, 7, 19, 37]);
  });

  it('finds the tile under any point inside it', () => {
    for (let tile = 0; tile < tileCount(grid); tile++) {
      const { x, z } = tileCentre(grid, tile);
      for (let a = 0; a < 12; a++) {
        const [px, pz] = [x + 0.85 * Math.cos((a * Math.PI) / 6), z + 0.85 * Math.sin((a * Math.PI) / 6)];
        expect(tileUnder(grid, px, pz)).toBe(tile);
      }
    }
    expect(tileUnder(grid, -5, 0)).toBe(-1);
  });

  it('shares each corner between three tiles', () => {
    for (let k = 0; k < 6; k++) {
      const corner = cornerOf(grid, middle, k);
      expect(cornerTiles(grid, corner)).toHaveLength(3);
      expect(cornerTiles(grid, corner)).toContain(middle);
      const at = cornerPoint(grid, corner);
      const { x, z } = tileCentre(grid, middle);
      expect(at.x - x).toBeCloseTo(Math.cos((k * Math.PI) / 3 - Math.PI / 6));
      expect(at.z - z).toBeCloseTo(Math.sin((k * Math.PI) / 3 - Math.PI / 6));
      const next = nextCorners(grid, corner);
      expect(next).toHaveLength(3);
      for (const n of next) {
        const p = cornerPoint(grid, n);
        expect(Math.hypot(p.x - at.x, p.z - at.z)).toBeCloseTo(1);
      }
    }
  });
});

describe('the map maker', () => {
  // Fingerprints of the coasts that the original Map forge page makes.
  it.each<[MapOptions, string]>([
    [large, '1b57eec5b89d5d93'],
    [{ seed: '7', size: 'small', shape: 'continents', landPercent: 45, moisture: 30 }, '840c4c480420d0d2'],
    [{ seed: 'Thebes', size: 'medium', shape: 'archipelago', landPercent: 30, moisture: -40 }, 'e6f1d7629dc82224'],
  ])('makes the same coasts as Map forge: %o', (options, fingerprint) => {
    const map = makeMap(options);
    const text = map.terrain.map((t, i) => (isLand(map, i) ? 'l' : t)).join();
    expect(createHash('sha256').update(text).digest('hex').slice(0, 16)).toBe(fingerprint);
  });

  it('breaks the land up, so few places have only one kind of terrain around them', () => {
    let places = 0;
    let dull = 0;
    for (const size of ['small', 'medium', 'large'] as const) {
      const map = makeMap({ ...large, size });
      map.terrain.forEach((_, tile) => {
        if (!isLand(map, tile)) return;
        const around = tilesWithin(map, tile, 2).map((t) => map.terrain[t]);
        places++;
        if (around.some((kind) => around.filter((t) => t === kind).length >= 13)) dull++;
      });
    }
    expect(dull / places).toBeLessThan(0.06);
  });

  it('makes the same map twice from one seed, and another from another', () => {
    expect(makeMap(large)).toEqual(makeMap(large));
    expect(makeMap({ ...large, seed: '284114' }).terrain).not.toEqual(makeMap(large).terrain);
  });

  it.each(['1', '2', '3', 'Memphis'])('runs every river from high ground to water, seed %s', (seed) => {
    const map = makeMap({ ...large, seed });
    expect(map.rivers.length).toBeGreaterThan(5);
    const passed = new Set<number>();
    for (const course of map.rivers) {
      const terrain = cornerTiles(map, course[0]).map((t) => map.terrain[t]);
      expect(terrain.some((t) => t === 'hills' || t === 'mountains')).toBe(true);
      const mouth = course[course.length - 1];
      expect(passed.has(mouth) || cornerTiles(map, mouth).some((t) => !isLand(map, t))).toBe(true);
      expect(new Set(course).size).toBe(course.length);
      course.slice(1).forEach((c, i) => expect(nextCorners(map, course[i])).toContain(c));
      course.forEach((c) => passed.add(c));
    }
  });

  it('marks a river on both sides of its edge, with land on both', () => {
    const map = makeMap(large);
    let edges = 0;
    for (let tile = 0; tile < tileCount(map); tile++)
      for (const next of neighbours(map, tile))
        if (riverBetween(map, tile, next)) {
          edges++;
          expect(riverBetween(map, next, tile)).toBe(true);
          expect(isLand(map, tile) && isLand(map, next)).toBe(true);
        }
    expect(edges / 2).toBe(map.rivers.reduce((sum, course) => sum + course.length - 1, 0));
  });

  it('adds 1 food beside a river', () => {
    const map = makeMap(large);
    const wet = map.terrain.findIndex((t, i) => t === 'grassland' && map.riverEdges[i]);
    const dry = map.terrain.findIndex((t, i) => t === 'grassland' && !map.riverEdges[i]);
    expect(tileYield({ map, works: {}, units: [] }, wet)).toEqual({ food: 3, wood: 0, ore: 0 });
    expect(tileYield({ map, works: {}, units: [] }, dry)).toEqual({ food: 2, wood: 0, ore: 0 });
  });
});
