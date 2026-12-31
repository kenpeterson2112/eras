import {
  Color, ConeGeometry, DodecahedronGeometry, Group, IcosahedronGeometry, InstancedMesh, MeshDepthMaterial,
  MeshStandardMaterial, RGBADepthPacking,
} from 'three';
import type { Matrix4 } from 'three';
import { tileCentre } from '../rules/map/hex.ts';
import { diceFor } from '../rules/random.ts';
import type { Landscape } from './landscape.ts';
import { mix } from './maths.ts';
import { cone, cylinder, model, place } from './models/kit.ts';
import type { Part } from './models/kit.ts';
import { extend, FOG, TILES } from './shared.ts';
import type { Uniforms } from './shared.ts';

const PLANTS = {
  pine: model([
    [cylinder(0.06, 0.08, 0.3, 5), '#5a4029'],
    [cone(0.36, 0.6, 7), '#2c5a3a', place(0, 0.22, 0)],
    [cone(0.28, 0.52, 7), '#35683f', place(0, 0.55, 0)],
    [cone(0.18, 0.42, 7), '#427a48', place(0, 0.86, 0)],
  ]),
  oak: model([
    [cylinder(0.05, 0.08, 0.4, 5), '#6a4a2f'],
    [new IcosahedronGeometry(0.36, 1), '#4c7d2f', place(0, 0.62, 0)],
    [new IcosahedronGeometry(0.27, 0), '#5d9038', place(0.2, 0.78, 0.1)],
    [new IcosahedronGeometry(0.24, 0), '#43702b', place(-0.2, 0.6, -0.14)],
  ]),
  palm: model([
    [cylinder(0.035, 0.06, 0.85, 5), '#8d6d45'],
    ...[0, 1, 2, 3, 4, 5].map((i): Part => [
      new ConeGeometry(0.09, 0.55, 3).scale(1, 1, 0.35).rotateX(Math.PI / 2 + 0.45).translate(0, -0.06, 0.25),
      i % 2 ? '#4f8a3a' : '#61a045',
      place(0, 0.88, 0, (i * Math.PI) / 3),
    ]),
  ]),
  reeds: model(
    [[0, 0], [0.16, 0.1], [-0.14, 0.12], [0.05, -0.17], [-0.12, -0.1]].map(([x, z], i): Part => [
      cone(0.035, 0.55 + (i % 3) * 0.13, 3), i % 2 ? '#8c9a4e' : '#6f8544', place(x, 0, z, i),
    ]),
  ),
  rock: model([[new DodecahedronGeometry(0.3, 0).scale(1, 0.7, 1), '#8a8178', place(0, 0.08, 0)]]),
};
type Plant = keyof typeof PLANTS;

/** How many of each plant a tile tries to hold. */
const COVER: Record<string, Partial<Record<Plant, number>>> = {
  forest: { oak: 11, pine: 6 },
  grassland: { oak: 0.9 },
  plains: { oak: 0.4 },
  hills: { pine: 1.6, oak: 0.8, rock: 0.5 },
  mountains: { pine: 2.5, rock: 1.2 },
  marsh: { reeds: 9, oak: 0.6 },
  desert: { palm: 0.35, rock: 0.5 },
  tundra: { pine: 1.2, rock: 0.4 },
};

/** Room left in the middle of a tile for whoever stands there. */
const CLEARING = 0.42;
const REGION = 22;

/** Trees stay hidden in unseen land, and make way for cities, farms and mines. */
const SWAY = `vec4 spot=tileAt(hexOf(instanceMatrix[3].xz));transformed*=step(.5,risen(instanceMatrix[3].xz))*step(spot.b+mod(spot.a,4.),.5);transformed.x+=sin(uTime*1.3+instanceMatrix[3].x*2.+instanceMatrix[3].z)*.05*position.y*position.y;`;

export function plantMaterials(uniforms: Uniforms) {
  return {
    material: extend(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), uniforms, {
      vertexTop: `${FOG}${TILES}\nuniform float uTime;varying vec2 vFog;`,
      vertex: `vFog=fogAt(instanceMatrix[3].xz);${SWAY}`,
      fragmentTop: `${FOG}\nvarying vec2 vFog;`,
      fragment: 'diffuseColor.rgb=fogged(diffuseColor.rgb,vFog);',
    }),
    shadow: extend(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), uniforms, {
      vertexTop: `${FOG}${TILES}\nuniform float uTime;`,
      vertex: SWAY,
    }),
  };
}

/** Trees, reeds and rocks for each tile's terrain, grouped by region so only those on screen are drawn. */
export class Trees {
  readonly group = new Group();
  private meshes: { mesh: InstancedMesh; count: number }[] = [];

  constructor(land: Landscape, seed: string, { material, shadow }: ReturnType<typeof plantMaterials>) {
    const { map } = land;
    const roll = diceFor(seed, 'trees');
    const regions = new Map<string, { plant: Plant; at: Matrix4; shade: Color }[]>();
    map.terrain.forEach((terrain, tile) => {
      const centre = tileCentre(map, tile);
      for (const [plant, amount] of Object.entries(COVER[terrain] ?? {}) as [Plant, number][])
        for (let n = Math.floor(amount + roll()); n > 0; n--) {
          const away = mix(CLEARING, 0.95, Math.sqrt(roll()));
          const angle = roll() * Math.PI * 2;
          const x = centre.x + away * Math.cos(angle);
          const z = centre.z + away * Math.sin(angle);
          const size = mix(0.26, 0.42, roll()) * (plant === 'rock' ? 0.7 : 1);
          const at = place(x, land.heightAt(x, z) - 0.03, z, roll() * 7, size, size * mix(0.85, 1.25, roll()), size);
          const shade = new Color().setHSL(0.25 + roll() * 0.06, 0.12, mix(0.72, 1, roll()));
          const y = land.heightAt(x, z);
          if (y < 0.05 || y > 1.7 || (plant !== 'rock' && land.slopeAt(x, z) > 1.3)) continue;
          if (map.riverEdges[tile] && land.riverAt(x, z) < 0.1) continue;
          const key = `${Math.floor(x / REGION)},${Math.floor(z / REGION)},${plant}`;
          if (!regions.has(key)) regions.set(key, []);
          regions.get(key)!.push({ plant, at, shade });
        }
    });
    for (const plants of regions.values()) {
      const mesh = new InstancedMesh(PLANTS[plants[0].plant], material, plants.length);
      plants.forEach(({ at, shade }, i) => {
        mesh.setMatrixAt(i, at);
        mesh.setColorAt(i, shade);
      });
      mesh.customDepthMaterial = shadow;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      this.meshes.push({ mesh, count: plants.length });
      this.group.add(mesh);
    }
  }

  /** Draws only a share of the trees, for slower phones. */
  thin(share: number) {
    for (const { mesh, count } of this.meshes) mesh.count = Math.ceil(count * share);
  }

  dispose() {
    for (const { mesh } of this.meshes) mesh.dispose();
  }
}
