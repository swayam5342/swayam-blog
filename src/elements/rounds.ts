import { aes, MIX, ROUNDS as AES_ROUNDS, sources, type AesFrame, type AesStep } from '../logic/aes';
import { box, boxRows, des, EXPAND, ROUNDS as DES_ROUNDS, SHUFFLE, toBits, toHex, type DesRound } from '../logic/des';

/** The worked example in FIPS 197, and the block most DES lessons use. */
const START = {
  aes: { text: '3243f6a8885a308d313198a2e0370734', key: '2b7e151628aed2a6abf7158809cf4f3c' },
  des: { text: '0123456789abcdef', key: '133457799bbcdff1' },
};
const AES_SAYS: Record<AesStep, [string, string]> = {
  start: ['The block goes in', 'The 16 bytes fill a four by four grid, down each column in turn. The grid is called the state, and everything from here on happens to it.'],
  sub: ['SubBytes', 'Every byte is swapped for another by looking it up in one fixed table. It is the only step that isn’t linear, and the one that stops the cipher from being a set of equations you could solve.'],
  shift: ['ShiftRows', 'The rows slide left by 0, 1, 2 and 3 places. No byte changes its value. Each column now holds one byte from each of the four old columns.'],
  mix: ['MixColumns', 'Each column is multiplied by a fixed matrix, so all four bytes in a column depend on all four that went in.'],
  key: ['AddRoundKey', 'The round key is added with XOR. It is the only step that uses the key. Without it, anyone could run the others backwards.'],
};
const DES_STEPS = ['expanded', 'sum', 'boxes', 'f', 'swap'] as const;
const hex = (b: number) => b.toString(16).padStart(2, '0');
const toBytes = (s: string) => s.match(/../g)!.map((b) => parseInt(b, 16));
const ones = (n: number) => { let count = 0; for (; n; n &= n - 1) count++; return count; };
const apart = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + ones(v ^ b[i]), 0);

class CipherRounds extends HTMLElement {
  private kept = structuredClone(START);
  private at = 0;
  private cell = 0;
  private box = 0;
  private timer = 0;
  private frames: AesFrame[][] = [];
  private walks: ReturnType<typeof des>[] = [];
  private get cipher() { return this.field<HTMLSelectElement>('cipher').value as 'aes' | 'des'; }
  private get flipped() { return this.field<HTMLInputElement>('flip').checked; }
  private field<T extends HTMLElement>(name: string) { return this.querySelector<T>(`[name=${name}]`)!; }

  connectedCallback() {
    const text = this.field<HTMLInputElement>('text'), key = this.field<HTMLInputElement>('key'), decrypt = this.field<HTMLInputElement>('decrypt');
    const load = () => { text.value = this.kept[this.cipher].text; key.value = this.kept[this.cipher].key; this.at = 0; this.work(); };
    this.field('cipher').addEventListener('change', () => { this.stop(); load(); });
    for (const input of [text, key]) input.addEventListener('input', () => { this.stop(); this.work(); });
    this.field('flip').addEventListener('change', () => this.draw());
    // What came out goes back in, so that decrypting ends at the text you began with.
    decrypt.addEventListener('change', () => { this.stop(); text.value = toHex(this.walks[0].out); this.at = 0; this.work(); });
    this.addEventListener('click', (e) => {
      const button = (e.target as Element).closest<HTMLElement | SVGElement>('button, [data-box]');
      if (!button) return;
      const { do: act, round, cell, box: picked } = button.dataset;
      if (picked) {
        this.box = +picked; this.draw(); this.querySelector<HTMLElement>(`button[data-box="${picked}"]`)!.focus({ preventScroll: true });
        const wide = this.querySelector('.scroll')!;
        wide.scrollLeft = ((194 + this.box * 128) / 1154) * wide.scrollWidth - wide.clientWidth / 2;
        return;
      }
      if (cell) { this.cell = +cell; this.draw(); this.querySelector<HTMLElement>(`[data-cell="${cell}"]`)!.focus(); return; }
      if (act === 'play' && !this.timer) {
        if (this.at === this.end) this.at = 0;
        this.timer = window.setInterval(() => { this.at++; if (this.at >= this.end) this.stop(); this.draw(); }, 1400);
      } else this.stop();
      if (act === 'next') this.at = Math.min(this.end, this.at + 1);
      if (act === 'back') this.at = Math.max(0, this.at - 1);
      if (act === 'restart') this.at = 0;
      if (round) this.at = this.lastOf(+round);
      this.draw();
      if (round) this.querySelector<HTMLElement>(`[data-round="${round}"]`)!.focus();
    });
    load();
  }
  disconnectedCallback() { this.stop(); }

  private stop() { clearInterval(this.timer); this.timer = 0; }
  private get end() { return this.cipher === 'aes' ? this.frames[0].length - 1 : DES_ROUNDS * DES_STEPS.length + 1; }
  /** The step at which a round is complete. */
  private lastOf(round: number) { return this.cipher === 'aes' ? this.frames[0].findLastIndex((f) => f.round === round) : round * DES_STEPS.length; }

  /** Runs the cipher twice: on the block as typed, and with the last bit of its first byte flipped. */
  private work() {
    const cipher = this.cipher, size = cipher === 'aes' ? 32 : 16, wrong = this.querySelector<HTMLElement>('.wrong')!;
    const [text, key] = ['text', 'key'].map((n) => this.field<HTMLInputElement>(n).value.replace(/\s/g, '').toLowerCase());
    const bad = [['The text', text], ['The key', key]].find(([, v]) => v.length !== size || /[^0-9a-f]/.test(v));
    wrong.hidden = !bad;
    if (bad) { wrong.textContent = /[^0-9a-f]/.test(bad[1]) ? `${bad[0]} can only use the digits 0 to 9 and the letters a to f.` : `${bad[0]} needs ${size} hex digits. It has ${bad[1].length}.`; return; }
    const twin = text[0] + (parseInt(text[1], 16) ^ 1).toString(16) + text.slice(2);
    if (cipher === 'aes') { this.kept.aes = { text, key }; this.frames = [text, twin].map((t) => aes(toBytes(t), toBytes(key))); }
    else {
      const decrypt = this.field<HTMLInputElement>('decrypt').checked;
      this.walks = [text, twin].map((t) => des(toBits(t), toBits(key), decrypt));
      this.kept.des = { text, key };
    }
    this.draw();
  }

  private draw() {
    const isAes = this.cipher === 'aes', act = (name: string) => this.querySelector<HTMLButtonElement>(`[data-do=${name}]`)!;
    this.querySelector<HTMLElement>('[data-only=des]')!.hidden = isAes;
    act('play').textContent = this.timer ? 'Pause' : this.at === this.end ? 'Replay' : 'Play';
    act('back').disabled = act('restart').disabled = this.at === 0;
    act('next').disabled = this.at === this.end;
    if (isAes) this.drawAes(); else this.drawDes();
  }

  private say(title: string, text: string) {
    this.querySelector('.now b')!.textContent = title;
    this.querySelector('.now p')!.innerHTML = text;
  }
  /** One button a round. Its bar is the share of bits that differ between the two runs once the round is over. */
  private strip(first: number, current: number, differ: number[], size: number) {
    this.querySelector('.count')!.textContent = this.flipped ? `Rounds, and how many of the ${size} bits differ by the end of each` : 'Rounds';
    this.querySelector('.strip')!.innerHTML = differ.map((n, i) => {
      const round = i + first, tall = Math.round((n / size) * 100);
      return `<button type="button" data-round="${round}" aria-pressed="${round === current}" aria-label="Round ${round}${this.flipped ? `, ${n} of ${size} bits differ` : ''}">${this.flipped ? `<i class="low" style="flex:1;--tall:${tall}%">${n}</i>` : ''}<span>${round}</span></button>`;
    }).join('');
  }

  /** The block passing from round to round. A finished round's output slides over to become the next round's input. */
  private chain(round: number, names: [string, string], blocks: string[], twins: string[], over: boolean) {
    const place = this.querySelector<HTMLElement>('.chain')!, old = place.querySelector('.out.ready')?.getBoundingClientRect();
    const moved = old && round === +place.dataset.at! + 1, size = this.cipher === 'aes' ? 2 : 1;
    const digits = (n: number) => blocks[n].match(/.{8}/g)!.map((part, g) => `<span>${part.match(new RegExp(`.{${size}}`, 'g'))!.map((d, i) => (this.flipped && twins[n].substr(g * 8 + i * size, size) !== d ? `<i class="changed">${d}</i>` : d)).join('')}</span>`).join(' ');
    const [before, after] = names, isFirst = !before.startsWith('Round'), isLast = !after.startsWith('Round');
    place.dataset.at = `${round}`;
    place.innerHTML = `<li>${before}</li><li class="block in"><small>${isFirst ? `Into round ${round}` : `Out of round ${round - 1}, into round ${round}`}</small><b>${digits(0)}</b></li><li class="here">Round ${round}</li><li class="block out${over ? ' ready' : ''}"><small>${isLast ? `Out of round ${round}` : `Out of round ${round}, into round ${round + 1}`}</small><b>${over ? digits(1) : 'not finished yet'}</b></li><li>${after}</li>`;
    if (!moved || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const block = place.querySelector('.in')!, to = block.getBoundingClientRect();
    block.animate([{ transform: `translate(${old.left - to.left}px, ${old.top - to.top}px)` }, { transform: 'none' }], { duration: 600, easing: 'ease-in-out' });
  }

  private drawAes() {
    const [run, twin] = this.frames, now = run[this.at], before = run[Math.max(0, this.at - 1)], { step, round } = now;
    const [name, about] = AES_SAYS[step], i = this.cell, from = step === 'start' ? [] : sources(step, i), v = before.state;
    const last = round === AES_ROUNDS && step === 'shift' ? ' The last round skips MixColumns, so the key comes next.' : '';
    this.say(`${step === 'start' ? '' : round ? `Round ${round} of ${AES_ROUNDS}: ` : 'Before round 1: '}${name}`, about + last);
    this.strip(0, this.at ? round : -1, Array.from({ length: AES_ROUNDS + 1 }, (_, r) => { const k = this.lastOf(r); return apart(run[k].state, twin[k].state); }), 128);
    const ends = [round ? this.lastOf(round - 1) : 0, this.lastOf(round)], states = (frames: AesFrame[]) => ends.map((at) => frames[at].state.map(hex).join(''));
    this.chain(round, [round ? `Round ${round - 1}` : 'Your text', round < AES_ROUNDS ? `Round ${round + 1}` : 'Encrypted block'], states(run), states(twin), this.at === ends[1]);

    const grid = (values: number[], other: number[] | null, kind: 'before' | 'key' | 'after') => Array.from({ length: 16 }, (_, n) => {
      const at = (n % 4) * 4 + (n >> 2), changed = this.flipped && other && other[at] !== values[at] ? ' changed' : '';
      if (kind === 'after') return `<button type="button" class="${changed}" data-cell="${at}" aria-pressed="${at === i && step !== 'start'}" aria-label="Row ${(at % 4) + 1}, column ${(at >> 2) + 1}: ${hex(values[at])}${changed}">${hex(values[at])}</button>`;
      return `<span class="${changed}${(kind === 'key' ? step === 'key' && at === i : from.includes(at)) ? ' source' : ''}">${hex(values[at])}</span>`;
    }).join('');
    const sum = {
      start: '',
      sub: `table[${hex(v[i])}] = ${hex(now.state[i])}`,
      shift: `${hex(now.state[i])} came from column ${(from[0] >> 2) + 1} of the same row`,
      mix: from.map((at, r) => (MIX[i % 4][r] > 1 ? `${MIX[i % 4][r]}·` : '') + hex(v[at])).join(' ⊕ ') + ` = ${hex(now.state[i])}`,
      key: `${hex(v[i])} ⊕ ${hex(now.key[i])} = ${hex(now.state[i])}`,
    }[step];
    this.querySelector('.stage')!.innerHTML = `<div class="grids">
      <figure class="${step === 'start' ? 'idle' : ''}"><figcaption>Before</figcaption><div class="grid">${grid(v, twin[Math.max(0, this.at - 1)].state, 'before')}</div></figure>
      <figure><figcaption>After</figcaption><div class="grid">${grid(now.state, twin[this.at].state, 'after')}</div></figure>
      <figure class="${step === 'key' ? '' : 'idle'}"><figcaption>Round key ${round}</figcaption><div class="grid">${grid(now.key, null, 'key')}</div></figure>
    </div><p class="sum">${sum ? `${sum}<br>Press any byte on the After grid to see where it came from.` : ''}</p>`;
    this.querySelector('.result')!.textContent = `Encrypted block: ${run.at(-1)!.state.map(hex).join('')}`;
  }

  /** Every bit on its way through F, with one S-box picked out and its table below. `k` is the step the round has reached. */
  private insideF(r: DesRound, other: DesRound, k: number) {
    const b = this.box, x48 = (i: number) => 140 + Math.floor(i / 6) * 128 + (i % 6) * 20, x32 = (i: number) => 160 + (i >> 2) * 128 + (i % 4) * 20;
    const row = (y: number, step: number, name: string, part: Exclude<keyof DesRound, 'keyNumber'>) => `<text class="name${k === step ? ' on' : ''}" x="0" y="${y}">${name}</text>` + r[part].map((bit, i) => {
      const x = r[part].length === 48 ? x48(i) : x32(i), changed = this.flipped && k >= step && other[part][i] !== bit;
      return `${changed ? `<rect class="changed" x="${x - 9}" y="${y - 12}" width="18" height="24"/>` : ''}<text class="${changed ? 'changed' : ''}" x="${x}" y="${y}">${k >= step ? bit : '·'}</text>`;
    }).join('');
    const wires = (order: number[], group: (i: number) => number, line: (i: number) => string, step: number) => [false, true].map((mine) =>
      `<path class="wire${mine && k >= step ? ' lit' : ''}" d="${order.map((_, i) => ((group(i) === b) === mine ? line(i) : '')).join('')}"/>`).join('');
    const eight = [0, 1, 2, 3, 4, 5, 6, 7], six = r.sum.slice(b * 6, b * 6 + 6), four = r.boxes.slice(b * 4, b * 4 + 4), found = box(b, six), ready = k >= 2;
    const lands = four.map((_, i) => SHUFFLE.indexOf(b * 4 + i + 1) + 1);
    return `<section class="inside"><h4>Inside F, bit by bit</h4>
      <p>F takes the right half and the round key, and gives back 32 bits to add to the left half. Pick an S-box to follow its bits.</p>
      <div class="scroll" tabindex="0" role="group" aria-label="Diagram of F"><svg viewBox="0 0 1154 372" role="img" aria-label="The right half is stretched to 48 bits, the round key is added, eight S-boxes turn each six bits into four, and the 32 bits that come out are shuffled.">
        <rect class="band" x="${130 + b * 128}" y="84" width="120" height="188"/>
        ${wires(EXPAND, (i) => Math.floor(i / 6), (i) => `M${x32(EXPAND[i] - 1)} 34L${x48(i)} 86`, 0)}
        ${wires(r.sum, (i) => Math.floor(i / 6), (i) => `M${x48(i)} 178V192`, 2)}${wires(r.boxes, (i) => i >> 2, (i) => `M${x32(i)} 228V242`, 2)}
        ${wires(SHUFFLE, (i) => (SHUFFLE[i] - 1) >> 2, (i) => `M${x32(SHUFFLE[i] - 1)} 270L${x32(i)} 338`, 3)}
        ${row(20, -1, 'Right half', 'right')}${row(100, 0, '1. Stretch', 'expanded')}${row(132, -1, `⊕ Key ${r.keyNumber}`, 'key')}${row(164, 1, '2. Add key', 'sum')}
        <text class="name${k === 2 ? ' on' : ''}" x="0" y="210">3. S-boxes</text>
        ${eight.map((n) => `<g data-box="${n}"><rect ${n === b ? 'class="hot"' : ''} x="${132 + n * 128}" y="192" width="116" height="36"/><text class="${n === b ? 'onhot' : ''}" x="${190 + n * 128}" y="210">S${n + 1}</text></g>`).join('')}
        ${row(256, 2, 'Four bits each', 'boxes')}${row(352, 3, '4. Shuffle', 'f')}
      </svg></div>
      <div class="picks" role="group" aria-label="S-box">${eight.map((n) => `<button type="button" data-box="${n}" aria-pressed="${n === b}" aria-label="S-box ${n + 1}">S${n + 1}</button>`).join('')}</div>
      <p class="found">${ready ? `<b>S${b + 1} turns <code>${six.join('')}</code> into <code>${four.join('')}</code>.</b> The outer bits, <code>${six[0]}${six[5]}</code>, pick row ${found.row}. The inner bits, <code>${six.slice(1, 5).join('')}</code>, pick column ${found.column}. The table says ${found.out}, which is <code>${four.join('')}</code> in binary. The shuffle then sends those four bits to places ${lands.slice(0, 3).join(', ')} and ${lands[3]}.` : `<b>This is the table inside S${b + 1}.</b> Step on to the S-boxes to see which answer it gives. Every S-box has its own table, and the tables never change.`}</p>
      <div class="scroll" tabindex="0" role="group" aria-label="Table of S-box ${b + 1}"><table><thead><tr><td></td>${boxRows(b)[0].map((_, c) => `<th scope="col" class="${ready && c === found.column ? 'cross' : ''}">${c}</th>`).join('')}</tr></thead><tbody>${boxRows(b).map((answers, at) => `<tr><th scope="row" class="${ready && at === found.row ? 'cross' : ''}">${at}</th>${answers.map((n, c) => `<td class="${!ready ? '' : at === found.row && c === found.column ? 'hit' : at === found.row || c === found.column ? 'cross' : ''}">${n}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    </section>`;
  }

  private drawDes() {
    const [run, twin] = this.walks, decrypt = this.field<HTMLInputElement>('decrypt').checked, done = this.at === this.end;
    const n = Math.min(DES_ROUNDS - 1, Math.max(0, Math.ceil(this.at / DES_STEPS.length) - 1)), r = run.rounds[n], other = twin.rounds[n];
    const k = this.at === 0 ? -1 : done ? 4 : (this.at - 1) % DES_STEPS.length, last = n === DES_ROUNDS - 1;
    const b = this.box, six = r.sum.slice(b * 6, b * 6 + 6), looked = box(b, six), verb = decrypt ? 'Decrypted' : 'Encrypted';
    const says: [string, string][] = [
      ['Expand', 'The right half is copied. The copy is stretched from 32 bits to 48 by using half of its bits twice, so that it’s as long as the round key.'],
      ['Add the key', `Round key ${r.keyNumber} is added with XOR. Every round uses a different 48 of the key’s 56 bits.`],
      ['The S-boxes', `The 48 bits are cut into eight groups of six, and each group is looked up in its own table to give four bits back. Box ${b + 1} got <code>${six.join('')}</code>: the outer two bits pick row ${looked.row}, the inner four pick column ${looked.column}, and the answer there is ${looked.out}.`],
      ['Shuffle', 'The 32 bits are put in a fixed new order, so that what came out of one box feeds several different boxes in the next round. This is the output of F.'],
      last ? ['Add to the left half', 'F’s output is added to the left half with XOR. The last round leaves the halves where they are instead of swapping them.']
        : ['Add to the left half, and swap', 'F’s output is added to the left half with XOR, and the two sides trade places. The old right half moves across without a single change, which is what makes the round possible to undo.'],
    ];
    if (k < 0) this.say('The block goes in', `The 64 bits are put in a fixed new order, then cut into a left half and a right half.${decrypt ? ' To decrypt, nothing about the rounds changes. Only the keys come in reverse order, from 16 down to 1.' : ''}`);
    else if (done) this.say('The block comes out', `The halves are joined and the first shuffle is undone. ${decrypt ? 'The same 16 rounds, with the keys in reverse, gave the text back.' : 'Tick Decrypt to send this block through the same rounds with the keys reversed.'}`);
    else this.say(`Round ${n + 1} of ${DES_ROUNDS}: ${says[k][0]}`, says[k][1]);
    this.strip(1, k < 0 ? 0 : n + 1, run.rounds.map((a, i) => apart([...a.newLeft, ...a.newRight], [...twin.rounds[i].newLeft, ...twin.rounds[i].newRight])), 64);
    const halves = (a: DesRound) => [toHex(a.left) + toHex(a.right), toHex(a.newLeft) + toHex(a.newRight)];
    this.chain(n + 1, [n ? `Round ${n}` : 'First shuffle', last ? 'Last shuffle' : `Round ${n + 2}`], halves(r), halves(other), k === 4);

    /** Hex digits, with those that differ in the second run marked. */
    const digits = (part: Exclude<keyof DesRound, 'keyNumber'>, tag: 'span' | 'tspan') => {
      const a = toHex(r[part]), b = toHex(other[part]);
      return [...a].map((d, i) => (this.flipped && d !== b[i] ? `<${tag} class="changed">${d}</${tag}>` : d)).join('');
    };
    const lit = (on: boolean) => `class="wire${on ? ' lit' : ''}"`, inF = k >= 0 && k < 4, out = k === 4;
    const half = (x: number, y: number, name: string, part: 'left' | 'right' | 'newLeft' | 'newRight', show = true) =>
      `<rect x="${x}" y="${y}" width="150" height="42"/><text x="${x + 75}" y="${y + 21}">${show ? digits(part, 'tspan') : '· · · ·'}</text><text class="name" x="${x + 75}" y="${y < 100 ? y - 14 : y + 58}">${name}</text>`;
    const cross = last ? 'M85 182V262M275 150V262' : 'M85 182V196L275 246V262M275 150V196L85 246V262';
    const line = (at: number, name: string, part: 'expanded' | 'sum' | 'boxes' | 'f') => `<div class="${k === at ? 'current' : ''}"><dt>${name}</dt><dd>${k >= at ? digits(part, 'span') : ''}</dd></div>`;
    const scrolled = this.querySelector('.scroll')?.scrollLeft ?? 0;
    this.querySelector('.stage')!.innerHTML = `<div class="halves">
      <svg viewBox="0 0 360 335" role="img" aria-label="Round ${n + 1}: the right half goes through F and is added to the left half${last ? '' : ', then the halves swap'}.">
        <path ${lit(out)} d="M85 68V154"/><path ${lit(inF)} d="M275 68V150H222"/><path ${lit(k > 0 && k < 4)} d="M185 100V128"/><path ${lit(out)} d="M150 168H99"/><path ${lit(out)} d="${cross}"/>
        ${half(10, 26, `Left ${n}`, 'left')}${half(200, 26, `Right ${n}`, 'right')}
        <text class="name" x="185" y="88">Key ${r.keyNumber}</text>
        <rect ${inF ? 'class="hot"' : ''} x="150" y="128" width="72" height="54"/><text class="${inF ? 'onhot' : ''}" x="186" y="155">F</text>
        <circle ${out ? 'class="hot"' : ''} cx="85" cy="168" r="14"/><path class="wire" style="stroke:${out ? 'var(--on-i1)' : 'var(--ink)'};stroke-width:1.5" d="M85 160V176M77 168H93"/>
        ${half(10, 262, `Left ${n + 1}`, 'newLeft', out)}${half(200, 262, `Right ${n + 1}`, 'newRight', out)}
      </svg>
      <dl class="lines">${line(0, 'Right half, stretched to 48 bits', 'expanded')}<div class="${k === 1 ? 'current' : ''}"><dt>Round key ${r.keyNumber}</dt><dd>${toHex(r.key)}</dd></div>${line(1, 'The two added', 'sum')}${line(2, 'Out of the S-boxes, 32 bits', 'boxes')}${line(3, 'Shuffled: the output of F', 'f')}</dl>
    </div>${this.insideF(r, other, k)}`;
    this.querySelector('.scroll')!.scrollLeft = scrolled;
    this.querySelector('.result')!.textContent = `${verb} block: ${toHex(run.out)}`;
  }
}
customElements.define('cipher-rounds', CipherRounds);
