import { cover } from '../press/covers';
import { press, redrawWith } from '../press/paint';
import type { LayerId } from '../site';

class CoverPress extends HTMLElement {
  connectedCallback() {
    const value = (n: string) => this.querySelector<HTMLInputElement | HTMLSelectElement>(`[name=${n}]`)!.value;
    const draw = () => press(this.querySelector('canvas')!, cover(value('title'), value('layer') as LayerId), +value('size'));
    this.addEventListener('input', draw);
    redrawWith(this, draw);
  }
}
customElements.define('cover-press', CoverPress);
