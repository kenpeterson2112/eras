import { describe, expect, it } from 'vitest';
import { tileCentre } from '../src/rules/map/hex.ts';
import { makeMap } from '../src/rules/map/make-map.ts';
import { isLand } from '../src/rules/map/map.ts';
import { defaultSetup } from '../src/rules/new-game.ts';
import { Landscape } from '../src/world/landscape.ts';

describe.each(['thebes', 'pella', 'qin'])('the landscape for seed %s', (seed) => {
  const map = makeMap({ ...defaultSetup(seed), size: 'small' });
  // The coarser of the two spacings the world uses.
  const land = new Landscape(map, seed, 0.28);

  it('puts the middle of every land tile above the sea and every water tile below it', () => {
    const wrong = map.terrain.flatMap((terrain, tile) => {
      const { x, z } = tileCentre(map, tile);
      return land.heightAt(x, z) > 0 === isLand(map, tile) ? [] : [`${tile} ${terrain}`];
    });
    expect(wrong).toEqual([]);
  });

  it('runs every river downhill, above the sea', () => {
    expect(land.rivers).toHaveLength(map.rivers.length);
    expect(map.rivers.length).toBeGreaterThan(0);
    for (const river of land.rivers)
      river.forEach((point, i) => {
        expect(point.level).toBeGreaterThan(0.03);
        if (i) expect(point.level).toBeLessThanOrEqual(river[i - 1].level);
      });
  });
});
