import type { BufferGeometry, Group, MeshStandardMaterial } from 'three';
import { neighbour, tileCentre } from '../rules/map/hex.ts';
import { riverBetween } from '../rules/map/map.ts';
import type { PlayerView } from '../rules/sight.ts';
import { hasRoad } from '../rules/units/movement.ts';
import { Copies } from './instances.ts';
import type { Landscape } from './landscape.ts';
import { place } from './models/kit.ts';
import { barbarianCamp, bridge, discoveryHut, farmhouse, mineHead } from './models/works.ts';

const MODELS: Record<string, BufferGeometry> = { farm: farmhouse, mine: mineHead };

/** Farmhouses, mines, bridges, huts and barbarian camps. The fields and roads themselves are painted on the ground. */
export function buildWorks(view: PlayerView, land: Landscape, material: MeshStandardMaterial): Group {
  const { map, works } = view;
  const copies = new Copies();
  for (const [key, { improvement, road }] of Object.entries(works)) {
    const tile = Number(key);
    const { x: cx, z: cz } = tileCentre(map, tile);
    if (improvement && MODELS[improvement]) {
      // At the back of the tile, out of the way of whoever stands there, or as near as the river allows.
      for (const angle of [-1.9, -1.2, -2.6, 2.4, 0.7]) {
        const x = cx + Math.cos(angle) * 0.6;
        const z = cz + Math.sin(angle) * 0.6;
        if (land.heightAt(x, z) < 0.05 || (map.riverEdges[tile] && land.riverAt(x, z) < 0.16)) continue;
        copies.add(MODELS[improvement], place(x, land.heightAt(x, z) - 0.02, z, 0.35, 1.25));
        break;
      }
    }
    if (!road || !map.riverEdges[tile]) continue;
    for (let direction = 0; direction < 6; direction++) {
      const next = neighbour(map, tile, direction);
      if (next < 0 || !riverBetween(map, tile, next) || !hasRoad(view, next)) continue;
      // Both sides see the same bridge, so only the lower tile builds it, unless the other side is a city.
      if (next < tile && works[next]?.road) continue;
      const to = tileCentre(map, next);
      const [dx, dz] = [to.x - cx, to.z - cz];
      const bank = Math.max(...[0.42, 0.58].map((along) => land.heightAt(cx + dx * along, cz + dz * along)));
      copies.add(bridge, place(cx + dx / 2, Math.max(0.02, bank) - 0.02, cz + dz / 2, Math.atan2(dx, dz)));
    }
  }
  const stand = (model: BufferGeometry, tile: number) => {
    const { x, z } = tileCentre(map, tile);
    // Behind whoever stands on the tile.
    copies.add(model, place(x, land.heightAt(x, z - 0.35) - 0.02, z - 0.35, 0.3, 1.3));
  };
  for (const tile of view.huts) stand(discoveryHut, tile);
  for (const { tile } of view.camps) stand(barbarianCamp, tile);
  return copies.group(material);
}
