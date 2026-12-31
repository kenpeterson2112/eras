import { TorusGeometry } from 'three';
import { ball, box, cone, cylinder, gable, model, place } from './kit.ts';
import type { Part } from './kit.ts';

const WOOD = '#6b4526';
const PALE = '#a5794a';

/** A whitewashed house and barn under red roofs, which stand out against fields and grass alike. */
export const farmhouse = model([
  [box(0.2, 0.13, 0.15), '#efe2c4'],
  [gable(0.2, 0.12, 0.25), '#c2452c', place(0, 0.13, 0, Math.PI / 2)],
  [box(0.045, 0.08, 0.012), '#4a2f1c', place(0.03, 0, 0.076)],
  [box(0.13, 0.17, 0.2), '#d9c49a', place(-0.2, 0, 0.02)],
  [gable(0.17, 0.11, 0.24), '#a93a26', place(-0.2, 0.17, 0.02)],
  // A round grain store.
  [cylinder(0.055, 0.055, 0.19, 9), '#e6d3a4', place(0.17, 0, -0.03)],
  [cone(0.075, 0.09, 9), '#c2452c', place(0.17, 0.19, -0.03)],
]);

/** Cut grain stood up to dry. */
export const sheaf = model([
  [cylinder(0.018, 0.05, 0.1, 7), '#e0b03e'],
  [cylinder(0.034, 0.018, 0.05, 7), '#f3cd62', place(0, 0.1, 0)],
]);

/** A length of fence, along x. */
export const fence = model([
  ...[0.06, 0.11].map((y): Part => [box(0.62, 0.018, 0.014), '#d8b988', place(0, y, 0)]),
  ...[-0.29, 0, 0.29].map((x): Part => [box(0.026, 0.15, 0.026), '#b48c5a', place(x, 0, 0)]),
]);

export const mineHead = model([
  // A timbered way into the hill, with spoil around it.
  [box(0.2, 0.17, 0.12), '#0d0a08'],
  ...[-1, 1].map((s): Part => [box(0.04, 0.2, 0.05), PALE, place(s * 0.1, 0, 0.06)]),
  [box(0.29, 0.04, 0.06), PALE, place(0, 0.19, 0.06)],
  [ball(0.13), '#7b6c5e', place(0, 0.12, -0.08)],
  [ball(0.1), '#8a7a69', place(-0.13, 0.05, -0.04)],
  // A hoist over the shaft, tall enough to be seen over the trees.
  ...[-1, 1].flatMap((s) => [-1, 1].map((t): Part => [
    box(0.024, 0.46, 0.024).rotateZ(s * 0.2).rotateX(-t * 0.14), '#c59a63', place(0.28 + s * 0.1, 0, -0.04 + t * 0.07),
  ])),
  [box(0.13, 0.025, 0.12), '#8a5b33', place(0.28, 0.43, -0.04)],
  [new TorusGeometry(0.07, 0.014, 5, 14), '#e8e2d4', place(0.28, 0.52, -0.04)],
  [box(0.13, 0.012, 0.012), '#e8e2d4', place(0.28, 0.514, -0.04)],
  [box(0.012, 0.13, 0.012), '#e8e2d4', place(0.28, 0.455, -0.04)],
  // Heaps of ore, and a cart of it on its rails.
  [cone(0.12, 0.13, 7), '#d9782d', place(-0.27, 0, 0.1)],
  [cone(0.08, 0.09, 6), '#f0983f', place(-0.17, 0, 0.2)],
  ...[-1, 1].map((s): Part => [box(0.014, 0.012, 0.3), '#4b4540', place(0.03 + s * 0.035, 0, 0.23)]),
  [box(0.1, 0.06, 0.13), WOOD, place(0.03, 0.03, 0.24)],
  [ball(0.05), '#f0983f', place(0.03, 0.09, 0.24)],
]);

/** A round hut with a thatched roof, and a totem that catches the eye. */
export const discoveryHut = model([
  [cylinder(0.16, 0.17, 0.13, 10), '#c79a63'],
  [cone(0.24, 0.2, 10), '#d8b659', place(0, 0.12, 0)],
  [box(0.07, 0.1, 0.03), '#3a2415', place(0, 0, 0.16)],
  [cylinder(0.018, 0.022, 0.42, 6), WOOD, place(0.27, 0, 0.1)],
  [ball(0.045), '#3cc4c9', place(0.27, 0.42, 0.1)],
  [box(0.13, 0.03, 0.03), '#e2673a', place(0.27, 0.32, 0.1)],
]);

/** Hide tents round a fire, behind sharpened stakes. */
export const barbarianCamp = model([
  ...[[-0.24, -0.05, 0.2], [0.2, -0.14, 0.17]].map(([x, z, r]): Part => [cone(r, r * 1.5, 6), '#7a5236', place(x, 0, z)]),
  ...[[-0.24, -0.05], [0.2, -0.14]].map(([x, z]): Part => [cylinder(0.008, 0.008, 0.36, 4), WOOD, place(x, 0, z)]),
  [cone(0.05, 0.13, 6), '#ff9a2e', place(0.02, 0, 0.12)],
  [cylinder(0.08, 0.09, 0.025, 8), '#3b3330', place(0.02, 0, 0.12)],
  ...[-0.42, -0.3, -0.18, 0.18, 0.3, 0.42].map((x): Part => [cone(0.022, 0.2, 5), PALE, place(x, 0, 0.27 - Math.abs(x) * 0.4)]),
  [cylinder(0.012, 0.012, 0.6, 5), WOOD, place(0, 0, -0.2)],
  [box(0.17, 0.12, 0.012), '#c8321f', place(0.09, 0.46, -0.2)],
]);

/** Lies along z, from bank to bank. */
export const bridge = model([
  [box(0.17, 0.025, 0.5), PALE, place(0, 0.03, 0)],
  ...[-1, 1].map((s): Part => [box(0.018, 0.018, 0.5), WOOD, place(s * 0.08, 0.1, 0)]),
  ...[-1, 1].flatMap((s) => [-0.22, 0, 0.22].map((z): Part => [box(0.02, 0.2, 0.02), WOOD, place(s * 0.08, -0.08, z)])),
]);
