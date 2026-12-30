import { Color, Group, InstancedMesh } from 'three';
import type { BufferGeometry, Matrix4, MeshStandardMaterial } from 'three';

const WHITE = new Color(1, 1, 1);

/** Gathers copies of models, then draws all the copies of each one together. */
export class Copies {
  private spots = new Map<BufferGeometry, { at: Matrix4; shade: Color }[]>();

  add(geometry: BufferGeometry, at: Matrix4, shade = WHITE) {
    if (!this.spots.has(geometry)) this.spots.set(geometry, []);
    this.spots.get(geometry)!.push({ at, shade });
  }

  group(material: MeshStandardMaterial): Group {
    const group = new Group();
    this.spots.forEach((spots, geometry) => {
      const mesh = new InstancedMesh(geometry, material, spots.length);
      spots.forEach(({ at, shade }, i) => {
        mesh.setMatrixAt(i, at);
        mesh.setColorAt(i, shade);
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    });
    return group;
  }
}
