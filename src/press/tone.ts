/** Pictures are functions: give one a dot position and it answers with a tone from 0 (paper) to 3 (deepest ink). */
export type Tone = (x: number, y: number, w: number, h: number) => number;

/** 8 by 8 Bayer matrix, built by its own doubling rule, as thresholds between 0 and 1. */
export const THRESHOLDS: Float32Array = (() => {
  let m = [[0]];
  while (m.length < 8) {
    const n = m.length;
    m = Array.from({ length: n * 2 }, (_, y) =>
      Array.from({ length: n * 2 }, (_, x) => 4 * m[y % n][x % n] + [[0, 2], [3, 1]][(y / n) | 0][(x / n) | 0]),
    );
  }
  return Float32Array.from(m.flat(), (v) => (v + 0.5) / 64);
})();

/** Which ink (0 to 3) a tone becomes at this position. */
export function inkAt(tone: number, x: number, y: number): number {
  const t = Math.min(3, Math.max(0, tone));
  const n = Math.floor(t);
  return t - n > THRESHOLDS[(y & 7) * 8 + (x & 7)] ? n + 1 : n;
}

export function hash(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return h >>> 0;
}

/** Repeatable random numbers from a seed (mulberry32). */
export function sequence(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random value fixed to a grid point. */
export function speck(x: number, y: number, s: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(x: number, y: number, s: number): number {
  const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (speck(X, Y, s) * (1 - a) + speck(X + 1, Y, s) * a) * (1 - b) + (speck(X, Y + 1, s) * (1 - a) + speck(X + 1, Y + 1, s) * a) * b;
}

/** Layered noise, from 0 to 1. */
export function noise(x: number, y: number, s: number, octaves = 4): number {
  let v = 0, a = 0.5;
  for (let i = 0; i < octaves; i++) {
    v += a * smooth(x, y, s + i);
    x *= 2.03; y *= 2.03; a *= 0.5;
  }
  return v / (1 - Math.pow(0.5, octaves));
}

/** Keep these in step with --i1, --i2 and --i3 in src/styles/site.css. */
export const INKS: Record<'light' | 'dark', [number, number, number][]> = {
  light: [[255, 194, 60], [240, 60, 27], [58, 12, 44]],
  dark: [[255, 197, 82], [255, 90, 54], [124, 31, 76]],
};
