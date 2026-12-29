/** AES-128, kept slow and readable so that every step can be shown. Bytes run down the columns: row r, column c is byte r + 4c. */
export type AesStep = 'start' | 'sub' | 'shift' | 'mix' | 'key';
/** The state after a step. `key` is the round key of that round. */
export interface AesFrame { round: number; step: AesStep; state: number[]; key: number[] }

export const ROUNDS = 10;
/** Multiplies in the field AES uses: bytes as polynomials, reduced by x^8 + x^4 + x^3 + x + 1. */
export function times(a: number, b: number): number {
  let out = 0;
  for (; b; b >>= 1) { if (b & 1) out ^= a; a = (a << 1) ^ (a & 128 ? 0x11b : 0); }
  return out;
}
/** Each entry is the inverse of its index in that field, then a fixed mix of its bits. */
export const SBOX = Array.from({ length: 256 }, (_, a) => {
  let inverse = 0;
  for (let b = 1; b < 256 && !inverse; b++) if (times(a, b) === 1) inverse = b;
  let out = 0x63;
  for (let turn = 0; turn < 5; turn++) out ^= ((inverse << turn) | (inverse >> (8 - turn))) & 255;
  return out;
});
/** MixColumns multiplies each column by this matrix. */
export const MIX = [[2, 3, 1, 1], [1, 2, 3, 1], [1, 1, 2, 3], [3, 1, 1, 2]];

/** The 11 round keys, 16 bytes each. */
export function roundKeys(key: readonly number[]): number[][] {
  const w = [...key];
  for (let i = 16, power = 1; i < 16 * (ROUNDS + 1); i += 4) {
    let last = w.slice(i - 4, i);
    if (i % 16 === 0) { last = [last[1], last[2], last[3], last[0]].map((b) => SBOX[b]); last[0] ^= power; power = times(power, 2); }
    for (let j = 0; j < 4; j++) w.push(w[i - 16 + j] ^ last[j]);
  }
  return Array.from({ length: ROUNDS + 1 }, (_, r) => w.slice(r * 16, r * 16 + 16));
}

/** Which bytes of the state before a step decide byte i after it. */
export function sources(step: AesStep, i: number): number[] {
  const row = i % 4, column = i >> 2;
  if (step === 'shift') return [row + 4 * ((column + row) % 4)];
  if (step === 'mix') return [0, 1, 2, 3].map((r) => r + 4 * column);
  return [i];
}

function apply(step: AesStep, s: number[], key: number[]): number[] {
  return s.map((b, i) => {
    if (step === 'sub') return SBOX[b];
    if (step === 'key') return b ^ key[i];
    const from = sources(step, i);
    return step === 'shift' ? s[from[0]] : from.reduce((sum, at, r) => sum ^ times(s[at], MIX[i % 4][r]), 0);
  });
}

/** Encrypts one block and keeps the state after every step. The last frame holds the result. */
export function aes(text: readonly number[], key: readonly number[]): AesFrame[] {
  const keys = roundKeys(key), frames: AesFrame[] = [{ round: 0, step: 'start', state: [...text], key: keys[0] }];
  const run = (round: number, step: AesStep) => frames.push({ round, step, state: apply(step, frames.at(-1)!.state, keys[round]), key: keys[round] });
  run(0, 'key');
  for (let round = 1; round <= ROUNDS; round++) {
    run(round, 'sub'); run(round, 'shift');
    if (round < ROUNDS) run(round, 'mix');
    run(round, 'key');
  }
  return frames;
}
