import type { BufferGeometry } from 'three';
import { box, cone, cylinder, gable, hipRoof, model, place, WINDOWS } from './kit.ts';
import type { Part } from './kit.ts';

function columns(w: number, d: number, h: number, color: string): Part[] {
  const out: Part[] = [];
  for (let i = 0; i < 6; i++)
    for (const s of [-1, 1]) {
      out.push([cylinder(0.035, 0.04, h, 7), color, place(-w / 2 + (i * w) / 5, 0.16, (s * d) / 2)]);
      if (i < 4) out.push([cylinder(0.035, 0.04, h, 7), color, place((s * w) / 2, 0.16, -d / 2 + (i * d) / 3)]);
    }
  return out;
}
const corners = [-1, 1].flatMap((a) => [-1, 1].map((b) => [a, b]));

const hut = model([[cylinder(0.42, 0.46, 0.42, 8), '#a9845a'], [cone(0.62, 0.55, 8), '#b99a55', place(0, 0.4, 0)]]);
const longhouse = model([[box(0.7, 0.34, 1), '#9a7448'], [gable(0.95, 0.45, 1.15), '#a88a4b', place(0, 0.34, 0)]]);
const villa = model([[box(0.9, 0.55, 0.9), '#efe3cb', null, WINDOWS], [gable(1.04, 0.32, 1.02), '#c4573a', place(0, 0.55, 0)]]);
const insula = model([[box(0.86, 0.85, 0.86), '#e8d6b5', null, WINDOWS], [hipRoof(1, 0.28), '#b84d33', place(0, 0.85, 0)]]);
const cottage = model([
  [box(0.74, 0.6, 0.9), '#e6d8bd', null, WINDOWS],
  [gable(0.95, 0.72, 1.02), '#8c4632', place(0, 0.6, 0)],
  [box(0.13, 0.5, 0.13), '#6d6258', place(0.22, 0.75, 0.2)],
]);
const townhouse = model([
  [box(0.7, 0.95, 0.8), '#dcc7a2', null, WINDOWS],
  [gable(0.88, 0.85, 0.92), '#5b5f6b', place(0, 0.95, 0)],
]);

const ziggurat = model(
  [0, 1, 2, 3].map((i): Part => [box(1.5 - i * 0.29, 0.22, 1.5 - i * 0.29), i % 2 ? '#d3ac6b' : '#c4985a', place(0, i * 0.22, 0)]),
);
const temple = model([
  [box(1.3, 0.08, 1), '#e9dcc2'],
  [box(1.18, 0.08, 0.88), '#f3e8d2', place(0, 0.08, 0)],
  [box(0.8, 0.5, 0.5), '#e8d5b2', place(0, 0.16, 0)],
  ...columns(1.05, 0.74, 0.5, '#fff7e6'),
  [box(1.18, 0.07, 0.86), '#f3e8d2', place(0, 0.66, 0)],
  [gable(0.88, 0.28, 1.2), '#c4573a', place(0, 0.73, 0, Math.PI / 2)],
]);
const castle = model([
  [box(0.8, 1.1, 0.8), '#b5aa96', null, WINDOWS],
  ...corners.flatMap(([a, b]): Part[] => [
    [cylinder(0.17, 0.19, 1.45, 9), '#c2b7a2', place(a * 0.42, 0, b * 0.42)],
    [cone(0.23, 0.45, 9), '#3f5277', place(a * 0.42, 1.45, b * 0.42)],
  ]),
  [box(1.5, 0.35, 1.5), '#a79b86'],
]);

/** How a city is built in each era that has a look so far. */
export interface CityStyle {
  centre: BufferGeometry;
  houses: BufferGeometry[];
  /** Houses stand in streets rather than scattered. */
  streets: boolean;
}
const STYLES: Record<string, CityStyle> = {
  ancient: { centre: ziggurat, houses: [hut, hut, longhouse], streets: false },
  classical: { centre: temple, houses: [villa, insula, villa], streets: true },
  medieval: { centre: castle, houses: [cottage, cottage, townhouse], streets: true },
};

/** A city's look, from its civ's era. Eras without one yet build in the latest style there is. */
export const cityStyle = (era: string): CityStyle => STYLES[era] ?? STYLES.medieval;
