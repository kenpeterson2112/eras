import { Color, DoubleSide, Group, InstancedMesh, MeshStandardMaterial } from 'three';
import type { BufferGeometry, Matrix4 } from 'three';
import { tileCentre } from '../rules/map/hex.ts';
import { diceFor } from '../rules/random.ts';
import type { PlayerView } from '../rules/sight.ts';
import type { Landscape } from './landscape.ts';
import { clamp, mix } from './maths.ts';
import { cityStyle } from './models/buildings.ts';
import { place } from './models/kit.ts';
import { extend, FOG, NOISE } from './shared.ts';
import type { Uniforms } from './shared.ts';

/** Walls with doors and windows that light up after dark. */
export function buildingMaterial(uniforms: Uniforms): MeshStandardMaterial {
  return extend(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: DoubleSide }), uniforms, {
    vertexTop: `${FOG}\nattribute float surface;varying float vSurface;varying vec3 vWall,vFacing,vCity;varying vec2 vFog;`,
    vertex: `vSurface=surface;vFacing=normal;vWall=position;vCity=instanceMatrix[3].xyz;vFog=fogAt(vCity.xz);`,
    fragmentTop: `${NOISE}${FOG}\nvarying float vSurface;varying vec3 vWall,vFacing,vCity;varying vec2 vFog;uniform float uNight;vec3 gGlow;`,
    fragment: `gGlow=vec3(0.);diffuseColor.rgb*=.9+.2*hash21(floor(vCity.xz*40.));diffuseColor.rgb*=mix(.62,1.,smoothstep(0.,.3,vWall.y));
if(vSurface>.5&&abs(vFacing.y)<.4){float a=abs(vFacing.x)>.5?vWall.z:vWall.x;vec2 c=vec2(a*4.,vWall.y*3.6+.1),i=floor(c),f=fract(c);
float w=step(.3,f.x)*step(f.x,.7)*step(.28,f.y)*step(f.y,.78),r=hash21(i+vCity.xz*13.+vFacing.xz*5.);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.09,.11),w*.85);
gGlow=w*step(.55,r)*(.45+.55*hash21(i.yx+3.))*uNight*vec3(1.5,.68,.2)*vFog.y;}
diffuseColor.rgb=fogged(diffuseColor.rgb,vFog);`,
    more: (fragment) => fragment.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gGlow;'),
  });
}

/** Every city in view, each inside its own tile and larger as it grows. */
export function buildCities(view: PlayerView, eras: string[], land: Landscape, material: MeshStandardMaterial): Group {
  const batches = new Map<BufferGeometry, { at: Matrix4; shade: Color }[]>();
  const add = (geometry: BufferGeometry, at: Matrix4, shade = new Color(1, 1, 1)) => {
    if (!batches.has(geometry)) batches.set(geometry, []);
    batches.get(geometry)!.push({ at, shade });
  };
  for (const city of view.cities) {
    const style = cityStyle(eras[city.civ]);
    const { x: cx, z: cz } = tileCentre(view.map, city.tile);
    const roll = diceFor(city.name, 'streets');
    const turn = roll() * Math.PI;
    const radius = mix(0.6, 0.82, clamp((city.size - 1) / 7));
    const gap = 0.155;
    const n = Math.ceil(radius / gap);
    add(style.centre, place(cx, land.heightAt(cx, cz) - 0.02, cz, -turn, 0.3));
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++) {
        if (style.streets && (i % 3 === 0 || j % 3 === 0) && roll() < 0.9) continue;
        const loose = style.streets ? 0.02 : 0.05;
        const a = i * gap + (roll() - 0.5) * loose * 2;
        const b = j * gap + (roll() - 0.5) * loose * 2;
        const away = Math.hypot(a, b);
        const keep = style.streets ? 0.95 : 0.72;
        if (away < 0.31 || away > radius * mix(0.85, 1, roll()) || roll() > keep) continue;
        const x = cx + a * Math.cos(turn) - b * Math.sin(turn);
        const z = cz + a * Math.sin(turn) + b * Math.cos(turn);
        const y = land.heightAt(x, z);
        if (y < 0.05 || (view.map.riverEdges[city.tile] && land.riverAt(x, z) < 0.08)) continue;
        const size = gap * mix(0.85, 1.05, roll());
        const angle = -turn + (style.streets ? (Math.floor(roll() * 4) * Math.PI) / 2 : roll() * 6);
        add(
          style.houses[Math.floor(roll() * style.houses.length)],
          place(x, y - 0.015, z, angle, size, size * mix(0.95, 1.3, roll()), size),
          new Color().setHSL(0.08, 0.2, mix(0.75, 1, roll())),
        );
      }
  }
  const group = new Group();
  for (const [geometry, spots] of batches) {
    const mesh = new InstancedMesh(geometry, material, spots.length);
    spots.forEach(({ at, shade }, i) => {
      mesh.setMatrixAt(i, at);
      mesh.setColorAt(i, shade);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return group;
}
