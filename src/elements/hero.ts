import { putInks, readInks, redrawWith } from '../press/paint';
import { inkAt, noise } from '../press/tone';
import { LAYERS } from '../site';

interface Rock { w: number; h: number; depth: Float32Array; edge: Float32Array; speckle: Float32Array }

/** The folded layers at the top of the home page. Sends a `layer` event when one is chosen. */
class StrataHero extends HTMLElement {
  private canvas!: HTMLCanvasElement;
  private tip!: HTMLElement;
  private counts: Record<string, number> = {};
  private rock: Rock | null = null;
  private inks = readInks();
  private chosen = -1;
  private under = -1;
  private push = { x: 0, y: 0, now: 0, goal: 0 };
  private frame = 0;
  private still = matchMedia('(prefers-reduced-motion: reduce)');

  connectedCallback() {
    this.canvas = this.querySelector('canvas')!;
    this.tip = this.querySelector('.tip')!;
    this.counts = JSON.parse(this.dataset.counts ?? '{}');
    redrawWith(this, () => { this.inks = readInks(); this.fold(); this.draw(); });
    this.canvas.addEventListener('pointermove', (e) => this.over(e));
    this.canvas.addEventListener('pointerleave', () => { this.tip.hidden = true; this.under = -1; this.bend(0); });
    this.canvas.addEventListener('click', () => {
      if (this.under >= 0) this.dispatchEvent(new CustomEvent('layer', { detail: LAYERS[this.under].id, bubbles: true }));
    });
  }

  /** Dims every layer but this one. Pass null to show them all. */
  show(id: string | null) { this.chosen = LAYERS.findIndex((l) => l.id === id); this.draw(); }

  /** Works out the rock once per size: how deep each dot is, and how strongly it is printed. */
  private fold() {
    const box = this.getBoundingClientRect(), small = box.width < 760, dot = small ? 3 : 4;
    const w = Math.ceil(box.width / dot), h = Math.ceil(box.height / dot), wide = w / h;
    if (w < 4) { this.rock = null; return; }
    const depth = new Float32Array(w * h), edge = new Float32Array(w * h), speckle = new Float32Array(w * h);
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        const u = x / h, v = y / h;
        const a = noise(u * 1.5 + 3, v * 1.5, 21), b = noise(u * 1.25 + a * 1.9, v * 1.7 + a * 1.2, 55, 5);
        depth[i] = v * (small ? 1.15 : 0.8) + (b - 0.5) * 1.25 + (small ? 0.12 : 0.2) - (u / wide - 0.5) * 0.12;
        speckle[i] = noise(u * 13, v * 13, 90, 3) - 0.5;
        // Keep the rock clear of the headline: below it on phones, to the right of it elsewhere.
        const e = small ? (0.6 - v + (a - 0.5) * 0.75) * 3.4 : ((u / wide) * 1.75 + (1 - v) * 0.55 - 1.13 + (a - 0.5) * 0.8) * 2.9;
        edge[i] = Math.min(1, Math.max(0, e));
      }
    this.rock = { w, h, depth, edge, speckle };
  }

  private layerAt(d: number) { return Math.max(0, Math.min(LAYERS.length - 1, Math.floor(d * LAYERS.length))); }

  private draw() {
    const k = this.rock;
    if (!k) return;
    const out = new Uint8Array(k.w * k.h), { x: px, y: py, now } = this.push, reach = k.h * 0.17;
    for (let y = 0, i = 0; y < k.h; y++)
      for (let x = 0; x < k.w; x++, i++) {
        if (!k.edge[i]) continue;
        let d = k.depth[i];
        if (now > 0.002) {
          const X = (x - px) / reach, Y = (y - py) / reach, e = X * X + Y * Y;
          if (e < 6) d += now * Math.exp(-e) * 0.3;
        }
        const q = d * LAYERS.length, layer = this.layerAt(d);
        let t = 0.35 + Math.min(1, Math.max(0, d)) * 2.55 + Math.sin(d * 92) * 0.34 + k.speckle[i] * 1.5;
        if (q - Math.floor(q) < 0.055 && q > 0 && q < LAYERS.length) t += 1.1;
        if (this.chosen >= 0 && layer !== this.chosen) t *= 0.28;
        out[i] = inkAt(t * k.edge[i], x, y);
      }
    putInks(this.canvas, out, k.w, k.h, this.inks);
  }

  private over(e: PointerEvent) {
    const k = this.rock;
    if (!k) return;
    const box = this.canvas.getBoundingClientRect(), left = e.clientX - box.left, top = e.clientY - box.top;
    const x = Math.min(k.w - 1, Math.floor((left / box.width) * k.w)), y = Math.min(k.h - 1, Math.floor((top / box.height) * k.h)), i = y * k.w + x;
    if (!(k.edge[i] > 0.35)) { this.tip.hidden = true; this.under = -1; return this.bend(0); }
    this.under = this.layerAt(k.depth[i]);
    const layer = LAYERS[this.under], n = this.counts[layer.id] ?? 0, note = document.createElement('small');
    note.textContent = n === 0 ? 'nothing yet' : n === 1 ? '1 article' : `${n} articles`;
    this.tip.replaceChildren(layer.name, note);
    this.tip.hidden = false;
    this.tip.style.top = `${top}px`;
    this.tip.style.left = `${Math.min(left, box.width - this.tip.offsetWidth - 24)}px`;
    this.push.x = x; this.push.y = y;
    this.bend(this.still.matches ? 0 : 1);
  }

  private bend(goal: number) {
    this.push.goal = goal;
    if (this.frame) return;
    const step = () => {
      const p = this.push;
      p.now += (p.goal - p.now) * 0.16;
      const done = Math.abs(p.goal - p.now) < 0.004;
      if (done) p.now = p.goal;
      this.draw();
      this.frame = done ? 0 : requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }
}
customElements.define('strata-hero', StrataHero);
declare global { interface HTMLElementTagNameMap { 'strata-hero': StrataHero } }
