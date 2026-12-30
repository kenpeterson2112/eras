import {
  BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, ExtrudeGeometry, Float32BufferAttribute, Matrix4,
  Quaternion, Shape, SphereGeometry, Vector3,
} from 'three';

/** Surfaces that need more than a colour: walls with windows that light up at night. */
export const PLAIN = 0;
export const WINDOWS = 1;

export type Part = [geometry: BufferGeometry, color: string, place?: Matrix4 | null, surface?: number];

export const place = (x = 0, y = 0, z = 0, turn = 0, sx = 1, sy = sx, sz = sx) =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, turn, 0)), new Vector3(sx, sy, sz));

/** Joins coloured parts into one shape, so a whole model draws in one go. */
export function model(parts: Part[]): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const surface: number[] = [];
  for (const [shape, paint, where, kind = PLAIN] of parts) {
    const g = shape.index ? shape.toNonIndexed() : shape.clone();
    if (where) g.applyMatrix4(where);
    const c = new Color(paint);
    for (const v of g.attributes.position.array) position.push(v);
    for (const v of g.attributes.normal.array) normal.push(v);
    for (let i = 0; i < g.attributes.position.count; i++) {
      color.push(c.r, c.g, c.b);
      surface.push(kind);
    }
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(position, 3));
  out.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  out.setAttribute('color', new Float32BufferAttribute(color, 3));
  out.setAttribute('surface', new Float32BufferAttribute(surface, 1));
  return out;
}

// Basic shapes, all standing on the ground.
export const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d).translate(0, h / 2, 0);
export const cylinder = (top: number, bottom: number, h: number, sides = 8) =>
  new CylinderGeometry(top, bottom, h, sides).translate(0, h / 2, 0);
export const cone = (r: number, h: number, sides = 8) => new ConeGeometry(r, h, sides).translate(0, h / 2, 0);
export const ball = (r: number) => new SphereGeometry(r, 7, 6);
export const hipRoof = (w: number, h: number) =>
  new ConeGeometry(w * 0.7072, h, 4).rotateY(Math.PI / 4).translate(0, h / 2, 0);
export function gable(w: number, h: number, d: number) {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  return new ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
}
