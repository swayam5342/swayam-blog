export const SIDE = 16;
export const PER_LINE = 8;
export type Direction = 'rows' | 'columns';

/** Grid positions in the order the program reads them. The grid is stored row after row. */
export const route = (d: Direction) =>
  Array.from({ length: SIDE * SIDE }, (_, i) => (d === 'rows' ? i : (i % SIDE) * SIDE + Math.floor(i / SIDE)));

/** For each read, whether the number had to come from main memory. The cache drops whatever it used longest ago. */
export function trips(d: Direction, lines: number): boolean[] {
  const held: number[] = [];
  return route(d).map((at) => {
    const line = Math.floor(at / PER_LINE), i = held.indexOf(line);
    if (i >= 0) held.splice(i, 1);
    else if (held.length === lines) held.shift();
    held.push(line);
    return i < 0;
  });
}
