import { CylinderGeometry, TorusGeometry } from 'three';
import type { BufferGeometry } from 'three';
import { ball, box, cone, cylinder, model, place } from './kit.ts';
import type { Part } from './kit.ts';

const SKIN = '#c98f64';
const WOOD = '#6b4526';
const LINEN = '#efe2c4';
const BRONZE = '#c9923f';

/** One person, about a third of a tile's radius tall. `hold` adds what they carry. */
function person(x: number, z: number, turn: number, tunic: string, hold: Part[] = []): Part[] {
  const at = place(x, 0, z, turn);
  const body: Part[] = [
    [cylinder(0.018, 0.018, 0.1, 5), SKIN, place(-0.025, 0, 0)],
    [cylinder(0.018, 0.018, 0.1, 5), SKIN, place(0.025, 0, 0)],
    [cylinder(0.035, 0.062, 0.16, 7), tunic, place(0, 0.08, 0)],
    [ball(0.042), SKIN, place(0, 0.275, 0)],
    [ball(0.044), '#2e2018', place(0, 0.29, -0.012)],
  ];
  return [...body, ...hold].map(([g, c, where, kind]) => [g, c, at.clone().multiply(where ?? place()), kind]);
}

const wheel = () => new TorusGeometry(0.075, 0.016, 5, 12).rotateY(Math.PI / 2);
const shield = (color: string): Part[] => [
  [cylinder(0.075, 0.075, 0.018, 10).rotateX(Math.PI / 2), color, place(-0.05, 0.17, 0.06)],
  [ball(0.022), BRONZE, place(-0.05, 0.17, 0.082)],
];
const axe: Part[] = [
  [cylinder(0.009, 0.009, 0.24, 5), WOOD, place(0.085, 0.12, 0.03)],
  [box(0.075, 0.06, 0.016), BRONZE, place(0.11, 0.29, 0.03)],
];
const bow: Part[] = [
  [new TorusGeometry(0.13, 0.01, 4, 12, Math.PI).rotateZ(-Math.PI / 2).rotateY(-Math.PI / 2), WOOD, place(0.07, 0.19, 0.04)],
  [cylinder(0.004, 0.004, 0.26, 3), LINEN, place(0.07, 0.06, 0.04)],
  [cylinder(0.022, 0.018, 0.13, 6), WOOD, place(-0.02, 0.13, -0.06)],
];
const spear: Part[] = [
  [cylinder(0.008, 0.008, 0.42, 5), WOOD, place(0.085, 0, 0.03)],
  [cone(0.02, 0.07, 5), BRONZE, place(0.085, 0.42, 0.03)],
];

const settlers = (civ: string): Part[] => [
  // A covered wagon and the ox that pulls it.
  [box(0.22, 0.08, 0.38), WOOD, place(0, 0.08, -0.12)],
  [new CylinderGeometry(0.125, 0.125, 0.38, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), LINEN, place(0, 0.16, -0.12)],
  [box(0.256, 0.02, 0.06), civ, place(0, 0.278, -0.12)],
  ...[-1, 1].flatMap((s) => [-0.25, 0.01].map((z): Part => [wheel(), '#4a2f1a', place(s * 0.125, 0.08, z)])),
  [box(0.1, 0.11, 0.2), '#8a5a3a', place(0, 0.07, 0.24)],
  [box(0.07, 0.08, 0.08), '#734a30', place(0, 0.13, 0.36)],
  ...[-1, 1].flatMap((s) => [0.17, 0.31].map((z): Part => [box(0.026, 0.08, 0.026), '#5e3c26', place(s * 0.035, 0, z)])),
  ...person(0.3, 0.16, 0.2, civ, [[cylinder(0.008, 0.008, 0.36, 5), WOOD, place(0.08, 0, 0.03)]]),
  ...person(-0.29, 0.02, -0.3, LINEN, [[ball(0.05), '#9a6b3c', place(0, 0.2, -0.08)]]),
];
const warriors = (civ: string): Part[] =>
  [[0, 0.2], [-0.23, 0.02], [0.23, 0.02], [0, -0.18]].flatMap(([x, z]) => person(x, z, 0, '#8d5b38', [...shield(civ), ...axe]));
const archers = (civ: string): Part[] => [[0, 0.16], [-0.24, -0.06], [0.24, -0.06]].flatMap(([x, z]) => person(x, z, 0, civ, bow));
const scout = (civ: string): Part[] => [
  ...person(0, 0.05, 0, '#7d6a42', [
    [cone(0.085, 0.24, 7), civ, place(0, 0.04, -0.025)],
    [cylinder(0.008, 0.008, 0.4, 5), WOOD, place(0.09, 0, 0.04)],
  ]),
  // A dog, running ahead.
  [box(0.05, 0.05, 0.14), '#8f6b45', place(0.2, 0.06, 0.2)],
  [box(0.045, 0.045, 0.06), '#7c5a38', place(0.2, 0.1, 0.29)],
  ...[-1, 1].flatMap((s) => [0.15, 0.25].map((z): Part => [box(0.014, 0.06, 0.014), '#7c5a38', place(0.2 + s * 0.017, 0, z)])),
];
const workers = (civ: string): Part[] => [
  ...person(0.13, 0.08, 0.3, civ, [
    // A pick over the shoulder.
    [cylinder(0.009, 0.009, 0.26, 5), WOOD, place(0.085, 0.13, 0.03)],
    [box(0.17, 0.022, 0.022), BRONZE, place(0.085, 0.38, 0.03)],
  ]),
  ...person(-0.15, -0.04, -0.4, '#a5794a', [
    [cylinder(0.008, 0.008, 0.3, 5), WOOD, place(0.085, 0.04, 0.03)],
    [box(0.06, 0.07, 0.014), BRONZE, place(0.085, 0, 0.03)],
  ]),
  // A basket of stones.
  [cylinder(0.075, 0.055, 0.08, 9), '#9a6b3c', place(0.02, 0, 0.27)],
  [ball(0.04), '#8a8178', place(0.0, 0.085, 0.27)],
  [ball(0.034), '#9c9389', place(0.045, 0.085, 0.29)],
];
const galley = (civ: string): Part[] => [
  [new CylinderGeometry(0.17, 0.09, 0.17, 10).scale(1, 1, 3.1).translate(0, 0.05, 0), '#7a4b2a'],
  [box(0.05, 0.24, 0.05), '#7a4b2a', place(0, 0.1, 0.5)],
  [box(0.05, 0.3, 0.05), '#7a4b2a', place(0, 0.1, -0.5)],
  [cylinder(0.013, 0.018, 0.72, 5), '#4e3320', place(0, 0.1, 0)],
  [new CylinderGeometry(0.3, 0.33, 0.38, 10, 1, true, -0.95, 1.9), LINEN, place(0, 0.55, -0.24)],
  [new CylinderGeometry(0.306, 0.322, 0.15, 10, 1, true, -0.95, 1.9), civ, place(0, 0.55, -0.24)],
  ...[-1, 1].flatMap((s) =>
    [-0.3, -0.15, 0, 0.15, 0.3].map(
      (z): Part => [box(0.26, 0.012, 0.022).rotateZ(s * -0.42), '#a87a4c', place(s * 0.24, 0.05, z)],
    ),
  ),
];
/** Riders, leaning into it. */
const riders = (civ: string, arms: Part[]): Part[] =>
  [[0, 0.17], [-0.24, -0.1], [0.24, -0.1]].flatMap(([x, z], i): Part[] => {
    const coat = ['#7a4a2c', '#8f5f3a', '#5f3a25'][i];
    return [
      [box(0.085, 0.1, 0.25), coat, place(x, 0.12, z)],
      [box(0.05, 0.15, 0.06), coat, place(x, 0.18, z + 0.13)],
      [box(0.045, 0.05, 0.11), coat, place(x, 0.3, z + 0.17)],
      [box(0.018, 0.12, 0.05), '#2e2018', place(x, 0.22, z + 0.1)],
      [box(0.02, 0.13, 0.03), '#2e2018', place(x, 0.07, z - 0.14)],
      ...[-1, 1].flatMap((s) => [-0.09, 0.09].map((d): Part => [box(0.024, 0.13, 0.024), coat, place(x + s * 0.03, 0, z + d)])),
      [cylinder(0.032, 0.05, 0.14, 7), civ, place(x, 0.21, z - 0.02)],
      [ball(0.04), SKIN, place(x, 0.38, z - 0.02)],
      ...arms.map(([g, c, where]): Part => [g, c, place(x, 0, z).multiply(where!)]),
    ];
  });
const horsemen = (civ: string): Part[] => riders(civ, [
  [cylinder(0.007, 0.007, 0.36, 5), WOOD, place(0.07, 0.16, 0)],
  [cone(0.018, 0.06, 5), BRONZE, place(0.07, 0.52, 0)],
]);
const horseArchers = (civ: string): Part[] => riders(civ, bow.map(([g, c, where]): Part => [g, c, place(0, 0.13, 0).multiply(where!)]));
const trebuchet = (civ: string): Part[] => [
  ...[-1, 1].flatMap((s): Part[] => [
    [box(0.04, 0.04, 0.56), WOOD, place(s * 0.13, 0.05, 0)],
    [box(0.03, 0.42, 0.03).rotateX(0.38), '#7d5433', place(s * 0.13, 0.07, -0.15)],
    [box(0.03, 0.42, 0.03).rotateX(-0.38), '#7d5433', place(s * 0.13, 0.07, 0.15)],
    ...[-0.2, 0.2].map((z): Part => [wheel(), '#4a2f1a', place(s * 0.17, 0.075, z)]),
  ]),
  [box(0.3, 0.035, 0.035), WOOD, place(0, 0.44, 0)],
  // The long arm, with its weight at the front.
  [box(0.035, 0.035, 0.78).rotateX(0.75), '#9a6b3c', place(0, 0.53, -0.12)],
  [box(0.15, 0.13, 0.13), '#5a5450', place(0, 0.2, 0.17)],
  [ball(0.045), '#8a8178', place(0, 0.82, -0.4)],
  [box(0.27, 0.05, 0.012), civ, place(0, 0.4, 0.03)],
  ...person(0.32, 0.1, -0.4, civ),
];
/** A wall of shields, with spears over the top. */
const spearmen = (civ: string): Part[] =>
  [-0.24, 0, 0.24].flatMap((x) => [0.13, -0.13].flatMap((z) => person(x, z, 0, LINEN, [
    ...spear,
    [cylinder(0.095, 0.095, 0.02, 12).rotateX(Math.PI / 2), civ, place(-0.03, 0.18, 0.065)],
    [ball(0.03), BRONZE, place(-0.03, 0.18, 0.088)],
    [cone(0.05, 0.075, 7), BRONZE, place(0, 0.3, 0)],
  ])));
/** Two horses, a light car behind them, and the driver and archer in it. */
const chariot = (civ: string): Part[] => [
  ...[-0.085, 0.085].flatMap((x, i): Part[] => {
    const coat = ['#8f5f3a', '#6d4229'][i];
    return [
      [box(0.085, 0.1, 0.25), coat, place(x, 0.13, 0.22)],
      [box(0.05, 0.15, 0.06), coat, place(x, 0.19, 0.35)],
      [box(0.045, 0.05, 0.11), coat, place(x, 0.31, 0.39)],
      [box(0.018, 0.12, 0.05), '#2e2018', place(x, 0.23, 0.32)],
      ...[-1, 1].flatMap((s) => [0.13, 0.31].map((z): Part => [box(0.024, 0.14, 0.024), coat, place(x + s * 0.03, 0, z)])),
    ];
  }),
  [box(0.02, 0.02, 0.36), WOOD, place(0, 0.17, 0.08)],
  [box(0.26, 0.02, 0.2), WOOD, place(0, 0.12, -0.2)],
  [box(0.26, 0.14, 0.018), civ, place(0, 0.13, -0.1)],
  ...[-1, 1].flatMap((s): Part[] => [
    [box(0.018, 0.12, 0.2), civ, place(s * 0.13, 0.13, -0.2)],
    [new TorusGeometry(0.115, 0.016, 5, 14).rotateY(Math.PI / 2), '#4a2f1a', place(s * 0.165, 0.125, -0.22)],
    [box(0.014, 0.21, 0.018), '#4a2f1a', place(s * 0.165, 0.02, -0.22)],
    [box(0.014, 0.018, 0.21), '#4a2f1a', place(s * 0.165, 0.116, -0.22)],
  ]),
  ...person(-0.06, -0.2, 0, LINEN).map(([g, c, where]): Part => [g, c, place(0, 0.13, 0).multiply(where!)]),
  ...person(0.065, -0.22, 0, LINEN, bow).map(([g, c, where]): Part => [g, c, place(0, 0.13, 0).multiply(where!)]),
];
/** Soldiers with spears, for units that have no model of their own yet. */
const troop = (civ: string): Part[] => [[0, 0.16], [-0.22, -0.06], [0.22, -0.06]].flatMap(([x, z]) => person(x, z, 0, civ, spear));

const MODELS: Record<string, (civ: string) => Part[]> = { settlers, warriors, archers, scout, workers, galley, horsemen, 'horse-archers': horseArchers, trebuchet, spearmen, chariot };

const built = new Map<string, BufferGeometry>();

/** A unit's model in its civ's colour. Each is built once and kept. */
export function unitModel(type: string, civ: string): BufferGeometry {
  const key = type + civ;
  let geometry = built.get(key);
  if (!geometry) built.set(key, (geometry = model((MODELS[type] ?? troop)(civ))));
  return geometry;
}
