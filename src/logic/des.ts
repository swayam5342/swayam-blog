/** DES, the best known Feistel cipher, on arrays of single bits so that every step can be shown. */
export type Bits = number[];
/** `sum` is the expanded half with the key added. `left` and `right` go in, `newLeft` and `newRight` come out. */
export interface DesRound { left: Bits; right: Bits; keyNumber: number; key: Bits; expanded: Bits; sum: Bits; boxes: Bits; f: Bits; newLeft: Bits; newRight: Bits }

export const ROUNDS = 16;
const table = (s: string) => s.trim().split(/\s+/).map(Number);
const pick = (bits: Bits, order: number[]) => order.map((at) => bits[at - 1]);
const add = (a: Bits, b: Bits) => a.map((v, i) => v ^ b[i]);

// The tables of FIPS 46-3. Positions count from 1.
const FIRST = table(`58 50 42 34 26 18 10 2 60 52 44 36 28 20 12 4 62 54 46 38 30 22 14 6 64 56 48 40 32 24 16 8
  57 49 41 33 25 17 9 1 59 51 43 35 27 19 11 3 61 53 45 37 29 21 13 5 63 55 47 39 31 23 15 7`);
const LAST = FIRST.map((_, i) => FIRST.indexOf(i + 1) + 1);
/** For each bit that comes out, the position it was copied from. */
export const EXPAND = Array.from({ length: 48 }, (_, i) => ((Math.floor(i / 6) * 4 + (i % 6) + 31) % 32) + 1);
export const SHUFFLE = table('16 7 20 21 29 12 28 17 1 15 23 26 5 18 31 10 2 8 24 14 32 27 3 9 19 13 30 6 22 11 4 25');
const KEY_START = table(`57 49 41 33 25 17 9 1 58 50 42 34 26 18 10 2 59 51 43 35 27 19 11 3 60 52 44 36
  63 55 47 39 31 23 15 7 62 54 46 38 30 22 14 6 61 53 45 37 29 21 13 5 28 20 12 4`);
const KEY_PICK = table(`14 17 11 24 1 5 3 28 15 6 21 10 23 19 12 4 26 8 16 7 27 20 13 2
  41 52 31 37 47 55 30 40 51 45 33 48 44 49 39 56 34 53 46 42 50 36 29 32`);
const SHIFTS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];
/** Eight boxes of four rows, written in hex. */
const BOXES = `
  e4d12fb83a6c5907 0f74e2d1a6cb9538 41e8d62bfc973a50 fc8249175b3ea06d
  f18e6b34972dc05a 3d47f28ec01a69b5 0e7ba4d158c6932f d8a13f42b67c05e9
  a09e63f51dc7b428 d709346a285ecbf1 d6498f30b12c5ae7 1ad069874fe3b52c
  7de3069a1285bc4f d8b56f03472c1ae9 a690cb7df13e5284 3f06a1d8945bc72e
  2c417ab6853fd0e9 eb2c47d150fa3986 421bad78f9c5630e b8c71e2d6f09a453
  c1af92680d34e75b af427c9561de0b38 9ef528c3704a1db6 432c95fabe17608d
  4b2ef08d3c975a61 d0b7491ae35c2f86 14bdc37eaf680592 6bd814a7950fe23c
  d2846fb1a93e50c7 1fd8a374c56b0e92 7b419ce206adf358 21e74a8dfc90356b`.trim().split(/\s+/);

export const toBits = (hex: string): Bits => [...hex].flatMap((d) => [8, 4, 2, 1].map((n) => (parseInt(d, 16) & n ? 1 : 0)));
export const toHex = (bits: Bits) => (bits.join('').match(/.{4}/g) ?? []).map((b) => parseInt(b, 2).toString(16)).join('');
/** Box n as four rows of 16 answers. */
export const boxRows = (n: number) => BOXES.slice(n * 4, n * 4 + 4).map((row) => [...row].map((d) => parseInt(d, 16)));
/** What box n makes of six bits: the outer two choose the row, the inner four the column. */
export function box(n: number, six: Bits) {
  const row = six[0] * 2 + six[5], column = parseInt(six.slice(1, 5).join(''), 2);
  return { row, column, out: parseInt(BOXES[n * 4 + row][column], 16) };
}

/** The 16 round keys, 48 bits each. */
export function roundKeys(key: Bits): Bits[] {
  let c = pick(key, KEY_START);
  return SHIFTS.map((n) => {
    c = [c.slice(0, 28), c.slice(28)].flatMap((half) => [...half.slice(n), ...half.slice(0, n)]);
    return pick(c, KEY_PICK);
  });
}

/** Runs one block through and keeps every round. Decrypting is the same walk with the keys in reverse order. */
export function des(text: Bits, key: Bits, decrypt = false): { rounds: DesRound[]; out: Bits } {
  const keys = roundKeys(key), start = pick(text, FIRST), rounds: DesRound[] = [];
  let left = start.slice(0, 32), right = start.slice(32);
  for (let i = 0; i < ROUNDS; i++) {
    const at = decrypt ? ROUNDS - 1 - i : i, expanded = pick(right, EXPAND), sum = add(expanded, keys[at]);
    const boxes = Array.from({ length: 8 }, (_, n) => toBits(box(n, sum.slice(n * 6, n * 6 + 6)).out.toString(16))).flat();
    const f = pick(boxes, SHUFFLE), mixed = add(left, f), last = i === ROUNDS - 1;
    // The last round doesn't swap, which is what lets the same walk undo itself.
    const [newLeft, newRight] = last ? [mixed, right] : [right, mixed];
    rounds.push({ left, right, keyNumber: at + 1, key: keys[at], expanded, sum, boxes, f, newLeft, newRight });
    [left, right] = [newLeft, newRight];
  }
  return { rounds, out: pick([...left, ...right], LAST) };
}
