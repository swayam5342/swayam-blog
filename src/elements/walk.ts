import { PER_LINE, SIDE, route, trips, type Direction } from '../logic/walk';
import { live, putInks, redrawWith } from '../press/paint';

const CELL = 9;

class WalkBench extends HTMLElement {
  private timer = 0;
  private field<T extends HTMLElement>(name: string) { return this.querySelector<T>(`[name=${name}]`)!; }

  connectedCallback() {
    const done = this.field<HTMLInputElement>('done'), button = this.querySelector('button')!;
    const stop = () => { clearInterval(this.timer); this.timer = 0; button.textContent = 'Play'; };
    this.addEventListener('input', (e) => { if (e.target === done) stop(); this.draw(); });
    button.addEventListener('click', () => {
      if (this.timer) return stop();
      if (+done.value >= 256) done.value = '0';
      button.textContent = 'Pause';
      this.timer = window.setInterval(() => {
        done.value = String(+done.value + 1);
        this.draw();
        if (+done.value >= 256) stop();
      }, 30);
    });
    redrawWith(this, () => this.draw());
  }

  private draw() {
    const way = this.field<HTMLSelectElement>('way').value as Direction, lines = +this.field<HTMLInputElement>('lines').value;
    const n = +this.field<HTMLInputElement>('done').value, all = trips(way, lines), order = route(way);
    this.field<HTMLOutputElement>('linesOut').value = `${lines} lines`;
    this.field<HTMLOutputElement>('doneOut').value = String(n);
    const size = SIDE * CELL + 1, dots = new Uint8Array(size * size);
    for (let i = 0; i < 256; i++) {
      const at = order[i], X = (at % SIDE) * CELL + 1, Y = Math.floor(at / SIDE) * CELL + 1, ink = i < n ? (all[i] ? 3 : 1) : 0;
      for (let y = 0; y < CELL - 1; y++)
        for (let x = 0; x < CELL - 1; x++) dots[(Y + y) * size + X + x] = ink || (x % 4 === 1 && y % 4 === 1 ? 1 : 0);
    }
    putInks(this.querySelector('canvas')!, dots, size, size);
    const fetched = all.slice(0, n).filter(Boolean).length;
    this.querySelector('.figures')!.innerHTML =
      `<div><b>${fetched} of ${n}</b>reads went to main memory</div><div><b>${fetched * PER_LINE}</b>numbers moved to use ${n}</div>`;
    live(this, { walkTrips: fetched, walkMoved: fetched * PER_LINE, walkLines: lines });
  }
}
customElements.define('walk-bench', WalkBench);
