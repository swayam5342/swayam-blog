import { averageFirst, averageWait, inOrder, takingTurns } from '../logic/turns';
import { live, press, redrawWith } from '../press/paint';

const SHADE = [1, 2, 3, 1.5];
const short = (v: number) => String(Math.round(v * 100) / 100);

class TurnBench extends HTMLElement {
  connectedCallback() {
    this.addEventListener('input', () => this.draw());
    redrawWith(this, () => this.draw());
  }
  private draw() {
    const inputs = [...this.querySelectorAll<HTMLInputElement>('[data-job]')], needs = inputs.map((i) => +i.value);
    inputs.forEach((i) => { i.parentElement!.querySelector('output')!.value = i.value; });
    const turn = +this.querySelector<HTMLInputElement>('.turn')!.value;
    this.querySelector<HTMLOutputElement>('.turnOut')!.value = String(turn);
    const plans = [inOrder(needs), takingTurns(needs, turn)];
    this.querySelectorAll('canvas').forEach((canvas, p) => {
      const slots = plans[p], runs = slots.filter((j, i) => j !== slots[i - 1]).map((j) => 'ABCD'[j]).join(' ');
      canvas.setAttribute('aria-label', `${p ? 'Taking turns' : 'In order'}: ${runs}`);
      canvas.previousElementSibling!.querySelector('span')!.textContent = runs;
      press(canvas, (x, _y, w) => {
        const at = (x / w) * slots.length, k = Math.floor(at), changed = k > 0 && slots[k - 1] !== slots[k];
        return changed && ((at - k) * w) / slots.length < 1 ? 0 : SHADE[slots[k]];
      }, 3);
    });
    const wait = plans.map((s) => averageWait(s, needs)), first = plans.map((s) => averageFirst(s, needs));
    const verdict = (a: number[]) => (a[1] > a[0] ? 'worse' : a[1] < a[0] ? 'better' : 'the same');
    this.querySelector('.figures')!.innerHTML =
      `<div><b>${short(wait[0])} to ${short(wait[1])}</b>average wait, ${verdict(wait)} with turns</div>` +
      `<div><b>${short(first[0])} to ${short(first[1])}</b>average time to a first response, ${verdict(first)} with turns</div>`;
    live(this, { waitOrder: short(wait[0]), waitTurns: short(wait[1]), firstOrder: short(first[0]), firstTurns: short(first[1]) });
  }
}
customElements.define('turn-bench', TurnBench);
