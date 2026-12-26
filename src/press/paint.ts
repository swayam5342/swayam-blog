import { inkAt, type Tone } from './tone.ts';

type RGB = [number, number, number];

/** Reads the three inks as the browser resolves them, so pictures follow light and dark mode. */
export function readInks(): RGB[] {
  const probe = document.createElement('i');
  document.body.append(probe);
  const inks = [1, 2, 3].map((n) => {
    probe.style.color = `var(--i${n})`;
    return getComputedStyle(probe).color.match(/[\d.]+/g)!.slice(0, 3).map(Number) as RGB;
  });
  probe.remove();
  return inks;
}

/** Puts already chosen inks (0 to 3) on a canvas, one canvas pixel each. */
export function putInks(canvas: HTMLCanvasElement, inks: ArrayLike<number>, w: number, h: number, palette = readInks()) {
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d')!, image = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) if (inks[i]) image.data.set([...palette[inks[i] - 1], 255], i * 4);
  g.putImageData(image, 0, 0);
}

/** Fills a canvas at its displayed size with dots `dot` CSS pixels wide. */
export function press(canvas: HTMLCanvasElement, tone: Tone, dot = 4) {
  const box = canvas.getBoundingClientRect(), w = Math.ceil(box.width / dot), h = Math.ceil(box.height / dot);
  if (w < 2 || h < 2) return;
  const out = new Uint8Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) out[i] = inkAt(tone(x, y, w, h), x, y);
  putInks(canvas, out, w, h);
}

/** Runs `draw` now, when the element changes size, and when the colour scheme changes. */
export function redrawWith(el: HTMLElement, draw: () => void) {
  let frame = 0;
  const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); };
  new ResizeObserver(later).observe(el);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', later);
  new MutationObserver(later).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

/** Writes values wherever the article around `tool` says <Live of="name" />. */
export function live(tool: HTMLElement, values: Record<string, string | number>) {
  for (const [name, value] of Object.entries(values))
    tool.closest('article')?.querySelectorAll(`[data-live="${name}"]`).forEach((n) => { n.textContent = String(value); });
}
