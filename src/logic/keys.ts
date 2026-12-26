export const GRID = 16;
export const combine = (a: Uint8Array, b: Uint8Array) => a.map((v, i) => v ^ b[i]);
export const fromRows = (rows: string) => Uint8Array.from(rows.replace(/\s/g, ''), (c) => (c === '#' ? 1 : 0));
export function randomKey(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(GRID * GRID)).map((v) => v & 1);
}
