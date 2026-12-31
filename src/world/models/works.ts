import { ball, box, cone, cylinder, gable, model, place } from './kit.ts';
import type { Part } from './kit.ts';

const WOOD = '#6b4526';
const PALE = '#a5794a';

export const farmhouse = model([
  [box(0.2, 0.11, 0.15), '#b08a5c'],
  [gable(0.19, 0.1, 0.24), '#c2a052', place(0, 0.11, 0, Math.PI / 2)],
  // Sheaves drying by the wall.
  ...[-0.05, 0.05].map((z): Part => [cylinder(0.014, 0.035, 0.09, 6), '#d9b64e', place(0.16, 0, z)]),
]);

export const mineHead = model([
  // A timbered way into the hill, with spoil around it.
  [box(0.2, 0.17, 0.12), '#1c1613'],
  ...[-1, 1].map((s): Part => [box(0.035, 0.2, 0.05), PALE, place(s * 0.1, 0, 0.06)]),
  [box(0.27, 0.035, 0.06), PALE, place(0, 0.19, 0.06)],
  [ball(0.13), '#7b6c5e', place(0, 0.12, -0.08)],
  [ball(0.1), '#8a7a69', place(-0.13, 0.05, -0.04)],
  [ball(0.09), '#6d6054', place(0.14, 0.05, -0.05)],
  // A cart of ore.
  [box(0.09, 0.05, 0.12), WOOD, place(0.03, 0.03, 0.22)],
  [ball(0.045), '#c17f3f', place(0.03, 0.08, 0.22)],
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
