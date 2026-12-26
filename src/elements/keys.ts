import { GRID, combine, fromRows, randomKey } from '../logic/keys';
import { putInks, redrawWith } from '../press/paint';

const START = [
  `................ .....######..... ...##########... ..####....####.. ..###......###.. .###........###. .###........###. .###........###.
   .###........###. .###........###. .###........###. ..###......###.. ..####....####.. ...##########... .....######..... ................`,
  `................ .##..........##. .###........###. ..###......###.. ...###....###... ....###..###.... .....######..... ......####......
   ......####...... .....######..... ....###..###.... ...###....###... ..###......###.. .###........###. .##..........##. ................`,
];

class KeyBench extends HTMLElement {
  private pictures = START.map(fromRows);
  private keys = [randomKey(), randomKey()];

  connectedCallback() {
    this.querySelector('[data-do=key]')!.addEventListener('click', () => { this.keys = [randomKey(), randomKey()]; this.draw(); });
    this.querySelector('[data-do=reset]')!.addEventListener('click', () => { this.pictures = START.map(fromRows); this.draw(); });
    this.querySelector('[name=same]')!.addEventListener('change', () => this.draw());
    this.querySelectorAll<HTMLCanvasElement>('[data-draw]').forEach((c) => {
      const picture = () => this.pictures[+c.dataset.draw!];
      let value = 1;
      const mark = (e: PointerEvent, start = false) => {
        const b = c.getBoundingClientRect(), x = Math.floor(((e.clientX - b.left) / b.width) * GRID), y = Math.floor(((e.clientY - b.top) / b.height) * GRID);
        if (x < 0 || y < 0 || x >= GRID || y >= GRID) return;
        if (start) value = 1 - picture()[y * GRID + x];
        picture()[y * GRID + x] = value;
        this.draw();
      };
      c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); mark(e, true); });
      c.addEventListener('pointermove', (e) => { if (e.buttons) mark(e); });
    });
    redrawWith(this, () => this.draw());
  }

  private draw() {
    const same = this.querySelector<HTMLInputElement>('[name=same]')!.checked, [a, b] = this.pictures;
    const hidden = [combine(a, this.keys[0]), combine(b, this.keys[same ? 0 : 1])];
    const put = (what: string, bits: Uint8Array, ink: number) =>
      putInks(this.querySelector<HTMLCanvasElement>(what)!, bits.map((v) => v * ink), GRID, GRID);
    [a, b].forEach((p, i) => put(`[data-draw="${i}"]`, p, 3));
    hidden.forEach((p, i) => put(`[data-show="${i}"]`, p, 2));
    put('[data-show="2"]', combine(hidden[0], hidden[1]), same ? 3 : 2);
    this.querySelector('.verdict')!.textContent = same
      ? 'The key has cancelled out. Anyone holding both hidden pictures can see the two drawings laid over each other, without knowing the key.'
      : 'With a separate key for each, combining the hidden pictures gives only more noise.';
  }
}
customElements.define('key-bench', KeyBench);
