/** The SUBLEQ assembler and machine, ported from the Go version. The words are 32 bits here and 64 there. */
export const SIDE = 128;
const MEMORY = 1 << 16;

export interface Program { words: number[]; labels: Record<string, number>; /** The source line of each word, from 1. */ lines: number[] }
export class SourceError extends Error {
  line: number;
  constructor(line: number, message: string) { super(message); this.line = line; }
}

const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r', '\\': '\\', '"': '"', "'": "'" };
/** Takes the quotes off a string or a character. */
const unquote = (s: string) => s.slice(1, -1).replace(/\\(.)/gs, (_, c: string) => {
  if (!(c in ESCAPES)) throw new Error(`\\${c} isn’t an escape this assembler knows`);
  return ESCAPES[c];
});

/** Cuts a line into statements, and each statement into words. */
function statements(line: string): string[][] {
  const out: string[][] = [[]];
  for (const [token] of line.matchAll(/(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s,;#"'])+|[;#"']/gu)) {
    if (token === '#') break;
    if (token === '"' || token === "'") throw new Error(`a ${token} is never closed`);
    if (token === ';') out.push([]); else out.at(-1)!.push(token);
  }
  return out.filter((s) => s.length);
}

/** Works out "term + term - term". A `?` is the address of whatever comes next. */
function evaluate(text: string, next: number, labels: Map<string, number>): number {
  let total = 0, sign = 1, wantsTerm = true;
  for (const [part] of text.matchAll(/[+-]|\?|'(?:\\.|[^'\\])*'|\d+|[\p{L}_][\p{L}\p{Nd}_]*|./gu)) {
    if (part === '+' || part === '-') { if (part === '-') sign = -sign; wantsTerm = true; continue; }
    if (!wantsTerm) throw new Error(`can’t read “${text}”`);
    let value: number | undefined;
    if (part === '?') value = next;
    else if (part.length > 1 && part[0] === "'") value = unquote(part).codePointAt(0);
    else if (/^\d/.test(part)) value = Number(part);
    else if (/^[\p{L}_]/u.test(part)) { value = labels.get(part); if (value === undefined) throw new Error(`there is no label called “${part}”`); }
    if (value === undefined) throw new Error(`can’t read “${part}”`);
    total += sign * value;
    sign = 1; wantsTerm = false;
  }
  if (wantsTerm) throw new Error(`“${text}” is unfinished`);
  if (total !== (total | 0)) throw new Error(`${text} doesn’t fit in 32 bits`);
  return total;
}

/** Two passes: the first gives every label an address, the second fills the addresses in. */
export function assemble(source: string): Program {
  const labels = new Map<string, number>(), cells: { value: string | number; next: number; line: number }[] = [];
  const at = <T>(line: number, work: () => T): T => { try { return work(); } catch (e) { throw new SourceError(line, (e as Error).message); } };
  source.split('\n').forEach((text, i) => at(i + 1, () => {
    const line = i + 1;
    for (const words of statements(text)) {
      for (let colon; words.length && !/^["']/.test(words[0]) && (colon = words[0].indexOf(':')) >= 0;) {
        const name = words[0].slice(0, colon), rest = words[0].slice(colon + 1);
        if (!/^[\p{L}_][\p{L}\p{Nd}_]*$/u.test(name)) throw new Error(`“${name}” can’t be a label`);
        if (labels.has(name)) throw new Error(`the label “${name}” is already used`);
        labels.set(name, cells.length);
        if (rest) words[0] = rest; else words.shift();
      }
      if (!words.length) continue;
      if (words[0] === '.') {
        for (const w of words.slice(1)) {
          if (w[0] === '"') for (const byte of new TextEncoder().encode(unquote(w))) cells.push({ value: byte, next: 0, line });
          else cells.push({ value: w, next: cells.length + 1, line });
        }
        continue;
      }
      if (words.length > 3) throw new Error(`an instruction has up to 3 parts, not ${words.length}`);
      const [a, b = a, c = '?'] = words, next = cells.length + 3;
      for (const value of [a, b, c]) cells.push({ value, next, line });
    }
  }));
  return {
    words: cells.map((c) => (typeof c.value === 'number' ? c.value : at(c.line, () => evaluate(c.value as string, c.next, labels)))),
    labels: Object.fromEntries(labels),
    lines: cells.map((c) => c.line),
  };
}

export class Machine {
  memory = new Int32Array(MEMORY);
  pc = 0;
  steps = 0;
  halted = false;
  fault = '';
  output = '';
  /** One colour, 0 to 15, for each pixel. */
  screen = new Uint8Array(SIDE * SIDE);
  /** What is held down: -1, 0 or 1 across and down, and 1 for Space. */
  held = { x: 0, y: 0, fire: 0 };
  private input: Uint8Array;
  private read = 0;
  private x = 0;
  private y = 0;
  private frameEnded = false;

  constructor(words: number[], input = '') {
    if (words.length > MEMORY) throw new Error(`The program is ${words.length} words long and memory holds ${MEMORY}.`);
    this.memory.set(words);
    this.input = new TextEncoder().encode(input);
  }

  /** Runs up to `most` instructions. With `frame` set, it also stops when the program finishes a picture. */
  run(most: number, frame = false): void {
    this.frameEnded = false;
    for (let i = 0; i < most && !this.halted && !this.fault && !(frame && this.frameEnded); i++) {
      try { this.step(); } catch (e) { this.fault = (e as Error).message; }
    }
  }

  private load(at: number): number {
    if (at < 0 || at >= MEMORY) throw new Error(`there is no address ${at}`);
    return this.memory[at];
  }
  private store(at: number, value: number): void {
    if (at < 0 || at >= MEMORY) throw new Error(`there is no address ${at}`);
    this.memory[at] = value;
  }

  private step(): void {
    const a = this.load(this.pc), b = this.load(this.pc + 1), c = this.load(this.pc + 2);
    let next = this.pc + 3;
    if (a < 0 && b < 0) throw new Error('both operands are ports');
    if (a < 0) this.store(b, this.in(a));
    else if (b < 0) this.out(b, this.load(a));
    else {
      const left = (this.load(b) - this.load(a)) | 0;
      this.store(b, left);
      if (left <= 0) next = c;
    }
    this.pc = next;
    this.steps++;
    this.halted = next < 0;
  }

  private in(port: number): number {
    switch (port) {
      case -1: return this.read < this.input.length ? this.input[this.read++] : -1;
      case -6: this.frameEnded = true; return 0;
      case -7: return this.held.x;
      case -8: return this.held.y;
      case -9: return this.held.fire;
    }
    throw new Error(`nothing to read on port ${port}`);
  }

  private out(port: number, value: number): void {
    switch (port) {
      case -1: this.print(String.fromCharCode(value & 255)); return;
      case -2: this.print(String(value)); return;
      case -3: this.x = value; return;
      case -4: this.y = value; return;
      case -5:
        if (this.x >= 0 && this.x < SIDE && this.y >= 0 && this.y < SIDE) this.screen[this.y * SIDE + this.x] = value & 15;
        this.x++;
        return;
      case -6: this.screen.fill(value & 15); return;
    }
    throw new Error(`nothing to write to on port ${port}`);
  }

  /** Keeps the last 10,000 characters or so, for programs that never stop printing. */
  private print(text: string): void {
    this.output += text;
    if (this.output.length > 20_000) this.output = this.output.slice(-10_000);
  }
}
