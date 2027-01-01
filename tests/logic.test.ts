import assert from 'node:assert/strict';
import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import fs, { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { aes, sources } from '../src/logic/aes.ts';
import { assemble } from '../src/logic/asm6502/assembler.ts';
import { SCREEN, SCREEN_BYTES, SIDE, toPixels } from '../src/logic/asm6502/screen.ts';
import { des, toBits, toHex } from '../src/logic/des.ts';
import { SAND } from '../src/logic/grain/elements.js';
import * as grain from '../src/logic/grain/engine.js';
import { combine, randomKey } from '../src/logic/keys.ts';
import { assemble as subleq, Machine, SourceError } from '../src/logic/subleq/machine.ts';
import { JsEngine } from '../src/logic/thompson/js-engine.js';
import { averageFirst, averageWait, inOrder, takingTurns } from '../src/logic/turns.ts';
import { route, trips } from '../src/logic/walk.ts';
import { cover } from '../src/press/covers.ts';
import { inkAt, THRESHOLDS } from '../src/press/tone.ts';
import { THEMES } from '../src/themes.ts';

test('the threshold grid holds every step once', () => {
  assert.equal(new Set(THRESHOLDS).size, 64);
  assert.ok(Math.min(...THRESHOLDS) > 0 && Math.max(...THRESHOLDS) < 1);
});

test('turns: the example in the article', () => {
  const needs = [5, 6, 3, 2], a = inOrder(needs), b = takingTurns(needs, 1);
  assert.equal(b.map((i) => 'ABCD'[i]).join(''), 'ABCDABCDABCABABB');
  assert.equal(averageWait(a, needs), 7.5);
  assert.equal(averageWait(b, needs), 8.25);
  assert.equal(averageFirst(b, needs), 1.5);
  assert.deepEqual(takingTurns(needs, 6), a);
});

test('walk: the counts in the article', () => {
  const n = (d: 'rows' | 'columns', lines: number) => trips(d, lines).filter(Boolean).length;
  assert.equal(new Set(route('columns')).size, 256);
  assert.equal(n('rows', 2), 32);
  assert.equal(n('columns', 14), 256);
  assert.equal(n('columns', 16), 32);
});

test('keys: twice is the same as never, and a shared key cancels out', () => {
  const a = randomKey(), b = randomKey(), k = randomKey();
  assert.deepEqual(combine(combine(a, k), k), a);
  assert.deepEqual(combine(combine(a, k), combine(b, k)), combine(a, b));
});

test('a title always gets the same cover', () => {
  const draw = (t: string) => { const f = cover(t, 'networks'); return Array.from({ length: 900 }, (_, i) => inkAt(f(i % 30, (i / 30) | 0, 30, 30), i % 30, (i / 30) | 0)).join(''); };
  assert.equal(draw('One'), draw('One'));
  assert.notEqual(draw('One'), draw('Two'));
});

test('6502: the hello example assembles, runs and halts', async () => {
  const out = assemble(fs.readFileSync(new URL('../src/logic/asm6502/examples/print_string.asm', import.meta.url), 'utf8'));
  assert.ok(out.ok && out.entry !== null);
  const m = await (await import(new URL('../public/emu6502/emu6502.mjs', import.meta.url).href)).default();
  const call = (name: string, ...a: number[]) => m.cwrap(name, 'number', a.map(() => 'number'))(...a);
  const at = m._malloc(0x10000);
  call('emu_init');
  for (const s of out.segments) { m.HEAPU8.set(s.bytes, at); call('emu_load', at, s.bytes.length, s.addr); }
  call('emu_reset', out.entry);
  call('emu_run_cycles', 100_000);
  const text = Buffer.from(m.HEAPU8.slice(call('emu_out_ptr'), call('emu_out_ptr') + call('emu_out_len'))).toString();
  assert.equal(call('emu_halted'), 1);
  assert.match(text, /\w{3,}/);
});

test('6502: the screen programs assemble, and the triangle gets every pixel right', async () => {
  const folder = new URL('../src/logic/asm6502/examples/', import.meta.url);
  const [triangle] = ['triangle', 'weave', 'draw', 'snake'].map((name) => {
    const out = assemble(fs.readFileSync(new URL(`screen_${name}.asm`, folder), 'utf8'));
    assert.deepEqual(out.errors, [], name);
    return out;
  });
  const m = await (await import(new URL('../public/emu6502/emu6502.mjs', import.meta.url).href)).default();
  const at = m._malloc(0x10000);
  m._emu_init();
  for (const s of triangle.segments) { m.HEAPU8.set(s.bytes, at); m._emu_load(at, s.bytes.length, s.addr); }
  m._emu_reset(triangle.entry);
  m._emu_run_cycles(20_000_000);
  const pixels = new Uint32Array(SIDE * SIDE), from = m._emu_mem() + SCREEN;
  toPixels(m.HEAPU8.subarray(from, from + SCREEN_BYTES), Uint32Array.from([0, 1, 2, 3]), pixels);
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) assert.equal(pixels[y * SIDE + x], x & y ? 0 : y >> 6 || 2, `pixel ${x}, ${y}`);
});

test('kvetch: the engine and model in public/ work together', async () => {
  const at = (name: string) => new URL(`../public/kvetch/${name}`, import.meta.url), g = globalThis as any;
  await import(at('wasm_exec.js').href);
  const go = new g.Go(), { instance } = await WebAssembly.instantiate(readFileSync(at('kvetch.wasm')), go.importObject);
  go.run(instance);
  assert.equal(g.kvetchLoad(new Uint8Array(readFileSync(at('model.gguf')))), null);
  let story = '';
  assert.equal(g.kvetchGenerate('Once upon a time', { maxTokens: 12, temperature: 0, topK: 0, topP: 1, seed: 1 }, (b: Uint8Array) => { story += Buffer.from(b).toString(); }), null);
  assert.match(story, /^, there was a little/);
});

test('thompson: agrees with RegExp', () => {
  for (const [p, s] of [['(a|b)*abb', 'babaabb'], ['(a|b)*abb', 'ab'], ['colou?r', 'color'], ['(0|1(01*0)*1)*', '1001'], ['(x+x+)+y', 'xxxxxxxx']])
    assert.equal((JsEngine.trace(p, s) as { trace?: { matched: boolean } }).trace?.matched, new RegExp(`^(?:${p})$`).test(s), `${p} on ${s}`);
});

test('grain: sand settles, then every chunk sleeps', () => {
  const ctx = { canvas: {}, createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) };
  grain.initWorld(64, 64, ctx);
  grain.paint(32, 5, SAND, 4, 1);
  grain.step();
  assert.ok(grain.awakeCount() > 0);
  for (let i = 0; i < 500; i++) grain.step();
  assert.equal(grain.awakeCount(), 0);
});

test('themes: every one has colours, and its text is readable', () => {
  const css = fs.readFileSync(new URL('../src/styles/themes.css', import.meta.url), 'utf8');
  const light = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  for (const { id } of THEMES.slice(2)) {
    const c = Object.fromEntries([...(css.match(new RegExp(`^\\[data-theme='${id}'\\] \\{(.*)\\}`, 'm'))?.[1] ?? '').matchAll(/--([\w-]+): (#\w{6})/g)].map((m) => [m[1], m[2]]));
    for (const [text, on] of [['ink', 'bg'], ['ink', 'wash'], ['soft', 'bg'], ['soft', 'wash'], ['on-i1', 'i1'], ['on-i1', 'i2']]) {
      const [a, b] = [light(c[text]), light(c[on])], ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      assert.ok(ratio >= 4.5, `${id}: ${text} on ${on} is ${ratio.toFixed(2)}`);
    }
  }
});

/** Words, steps and pictures below came out of the Go version, so the two machines agree. */
test('subleq: every example matches the Go version', () => {
  const sha = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex').slice(0, 16);
  const load = (name: string, input = '') => {
    const { words } = subleq(readFileSync(new URL(`../src/logic/subleq/examples/${name}.sqa`, import.meta.url), 'utf8'));
    return { m: new Machine(words, input), sum: sha(words.map((w) => `${w} `).join('')) };
  };
  for (const [name, input, sum, output, steps] of [
    ['hello', '', 'bde31f8b9e356778', 'Hello, world!\n', 178],
    ['echo', 'hi\n', '8dc7b7d5360de506', 'hi\n', 15],
    ['countdown', '', 'f50ac69292277d22', '10\n9\n8\n7\n6\n5\n4\n3\n2\n1\nliftoff\n', 145],
  ] as const) {
    const { m, sum: got } = load(name, input);
    m.run(1000);
    assert.deepEqual([got, m.output, m.steps, m.halted, m.fault], [sum, output, steps, true, ''], name);
  }
  for (const [name, frames, held, sum, steps, picture] of [
    ['paddle', 1000, 0, '07833023b0f35df2', 165_559, '015ec36b9953628f'],
    ['dodge', 1500, 0, '1e9c951237acc36c', 400_971, '53beefedd8c0b990'],
    ['rainbow', 10, 0, 'c2aefa9603ce6b6f', 928_773, '5996e4c9af623001'],
    ['paint', 40, 1, '5b1da80cd69c8226', 2_480, '7aa8798426fa0735'],
  ] as const) {
    const { m, sum: got } = load(name);
    m.held = { x: held, y: held, fire: held };
    for (let i = 0; i < frames; i++) m.run(200_000, true);
    assert.deepEqual([got, m.steps, sha(m.screen), m.fault], [sum, steps, picture, ''], name);
  }
});

test('subleq: mistakes and faults are reported, not run', () => {
  for (const [source, line] of [['a b c', 1], ['\n1 2 3 4', 2], ['x: . 0\nx: . 0', 2], ['. "open', 1], ['. 1+', 1], ['. 3000000000', 1]] as const)
    assert.throws(() => subleq(source), (e) => e instanceof SourceError && e.line === line, source);
  const far = new Machine(subleq('99999 0').words);
  far.run(5);
  assert.deepEqual([far.fault, far.pc, far.steps], ['there is no address 99999', 0, 0]);
});

test('aes: matches the worked example in FIPS 197 and Node on random blocks', () => {
  const bytes = (hex: string) => [...Buffer.from(hex, 'hex')], hex = (b: number[]) => Buffer.from(b).toString('hex');
  const frames = aes(bytes('3243f6a8885a308d313198a2e0370734'), bytes('2b7e151628aed2a6abf7158809cf4f3c')), one = frames.filter((f) => f.round === 1);
  assert.deepEqual(one.map((f) => f.step), ['sub', 'shift', 'mix', 'key']);
  assert.deepEqual(one.map((f) => hex(f.state)), ['d42711aee0bf98f1b8b45de51e415230', 'd4bf5d30e0b452aeb84111f11e2798e5', '046681e5e0cb199a48f8d37a2806264c', 'a49c7ff2689f352b6b5bea43026a5049']);
  assert.equal(hex(frames.at(-1)!.state), '3925841d02dc09fbdc118597196a0b32');
  assert.deepEqual([sources('shift', 1), sources('mix', 6)], [[5], [4, 5, 6, 7]]);
  for (let i = 0; i < 200; i++) {
    const text = randomBytes(16), key = randomBytes(16);
    assert.equal(hex(aes([...text], [...key]).at(-1)!.state), createCipheriv('aes-128-ecb', key, null).update(text).toString('hex'));
  }
});

test('des: matches Node on random blocks, and the same rounds with the keys reversed undo it', () => {
  assert.equal(toHex(des(toBits('0123456789abcdef'), toBits('133457799bbcdff1')).out), '85e813540f0ab405');
  const [first] = des(toBits('0123456789abcdef'), toBits('133457799bbcdff1')).rounds;
  assert.deepEqual([first.expanded, first.sum, first.boxes, first.f].map(toHex), ['7a15557a1555', '6117ba866527', '5c82b597', '234aa9bb']);
  for (let i = 0; i < 200; i++) {
    const text = randomBytes(8), key = randomBytes(8), k = toBits(key.toString('hex')), out = des(toBits(text.toString('hex')), k).out;
    // Triple DES with one key three times is plain DES, which Node no longer offers by itself.
    assert.equal(toHex(out), createCipheriv('des-ede3', Buffer.concat([key, key, key]), null).update(text).toString('hex'));
    assert.equal(toHex(des(out, k, true).out), text.toString('hex'));
  }
});
