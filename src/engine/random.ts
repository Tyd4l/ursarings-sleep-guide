// Seeded random numbers: the same seed always gives the same sequence, so results never flicker.
import type { PreGeneratedRandom } from 'nerolis-lab-sim';

/** Small, fast, seedable random numbers in [0, 1) (mulberry32). */
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A 32-bit seed from text (FNV-1a): the same build always gets the same luck. */
export function seedFrom(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * A seeded stream for Neroli's Lab's simulators, in the shape of their PreGeneratedRandom.
 * Theirs reads one shared list that every run starts at the top of, rounded to steps of 1/256:
 * runs then share their luck (it doesn't average out over thousands of catches), and small
 * chances come out too high (a 2.5% skill chance acts like 2.7%). Each stream here is its own,
 * at full precision. getUint8 keeps their 0–254 range, which their ingredient roll expects.
 */
export function randomStream(seed: number): PreGeneratedRandom {
  const next = seededRandom(seed);
  let index = 0;
  const draw = () => {
    index++;
    return next();
  };
  // No type cast: if their PreGeneratedRandom gains a method, this stops compiling.
  return Object.assign(draw, {
    getUint8: () => {
      index++;
      return Math.floor(next() * 255);
    },
    getIndex: () => index,
    randomElement: <T>(array: T[]): T => {
      if (array.length === 0) throw new Error('Cannot get random element from empty array');
      return array[Math.floor(draw() * array.length)]!;
    },
  });
}
