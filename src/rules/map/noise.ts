import type { Dice } from '../random.ts';

export type Noise = (x: number, y: number) => number;

const GRADIENTS = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;

/** Simplex noise, about -1 to 1. */
export function makeNoise(roll: Dice): Noise {
  const p = new Uint8Array(512);
  const base = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1));
    [base[i], base[j]] = [base[j], base[i]];
  }
  for (let i = 0; i < 512; i++) p[i] = base[i & 255];
  const corner = (dx: number, dy: number, g: number) => {
    let t = 0.5 - dx * dx - dy * dy;
    if (t < 0) return 0;
    t *= t;
    const [gx, gy] = GRADIENTS[g & 7];
    return t * t * (gx * dx + gy * dy);
  };
  return (x, y) => {
    const s = (x + y) * F2;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const t = (i + j) * G2;
    const x0 = x - (i - t);
    const y0 = y - (j - t);
    const i1 = x0 > y0 ? 1 : 0;
    const j1 = 1 - i1;
    const ii = i & 255;
    const jj = j & 255;
    return (
      70 *
      (corner(x0, y0, p[ii + p[jj]]) +
        corner(x0 - i1 + G2, y0 - j1 + G2, p[ii + i1 + p[jj + j1]]) +
        corner(x0 - 1 + 2 * G2, y0 - 1 + 2 * G2, p[ii + 1 + p[jj + 1]]))
    );
  };
}

/** Several layers of noise, each finer and fainter than the last. */
export function layered(noise: Noise, x: number, y: number, layers: number): number {
  let strength = 1;
  let scale = 1;
  let sum = 0;
  let total = 0;
  for (let i = 0; i < layers; i++) {
    sum += strength * noise(x * scale, y * scale);
    total += strength;
    strength *= 0.5;
    scale *= 2.03;
  }
  return sum / total;
}
