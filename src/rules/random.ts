/** Seeded dice. The same seed always gives the same rolls. */
export type Dice = () => number;

function hash(text: string): number {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

/** Turns a typed seed into a number. Short numbers stand for themselves. */
export function seedNumber(seed: string): number {
  const s = seed.trim();
  return /^\d{1,9}$/.test(s) ? Number(s) >>> 0 : hash(s);
}

/** Dice for one purpose, so adding a roll in one place never shifts another. */
export function diceFor(seed: string, purpose: string): Dice {
  return dice((seedNumber(seed) ^ hash(purpose)) >>> 0);
}

/** Dice for something that happens during a game. Changes `state`, so the next thing rolls differently. */
export function rollFor(state: { setup: { seed: string }; rolls: number }, purpose: string): Dice {
  return diceFor(state.setup.seed, `${purpose} ${state.rolls++}`);
}

export function dice(seed: number): Dice {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(list: readonly T[], roll: Dice): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
