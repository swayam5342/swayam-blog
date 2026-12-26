import { readInks } from '../press/paint';
import { INKS } from '../press/tone';

const root = document.documentElement;
const menus = document.querySelectorAll<HTMLSelectElement>('select.theme');
const covers = document.querySelectorAll<HTMLImageElement>('picture img, .me img');

/** Redraws a cover, pressed in amber light at build time, with the inks of the current theme. */
async function ink(img: HTMLImageElement, theme: string, inks: number[][]) {
  const from = new Image();
  from.src = img.dataset.src!;
  await from.decode();
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!;
  canvas.width = from.naturalWidth; canvas.height = from.naturalHeight;
  g.drawImage(from, 0, 0);
  const image = g.getImageData(0, 0, canvas.width, canvas.height), px = image.data;
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const n = INKS.light.findIndex((c) => Math.abs(c[0] - px[i]) + Math.abs(c[1] - px[i + 1]) + Math.abs(c[2] - px[i + 2]) < 24);
    if (n < 0) px[i + 3] = 0; // paper
    else px.set(inks[n], i);
  }
  g.putImageData(image, 0, 0);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done));
  if (blob && root.dataset.theme === theme) swap(img, URL.createObjectURL(blob));
}

function swap(img: HTMLImageElement, src: string) {
  if (img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
  if (img.getAttribute('src') !== src) img.src = src;
}

function show() {
  const theme = root.dataset.theme ?? '', extra = theme !== '' && theme !== 'light' && theme !== 'dark', inks = readInks();
  for (const m of menus) { m.value = theme; m.hidden = false; }
  for (const img of covers) {
    img.dataset.src ??= img.getAttribute('src')!;
    const night = img.parentElement!.querySelector<HTMLSourceElement>('source');
    if (night) night.media = theme === '' ? '(prefers-color-scheme: dark)' : theme === 'dark' ? 'all' : 'not all';
    if (!extra) { delete img.dataset.inked; swap(img, img.dataset.src); continue; }
    // If a cover can't be recoloured, show it in amber instead of leaving a hole.
    ink(img, theme, inks).catch(() => {}).finally(() => { img.dataset.inked = ''; });
  }
}

function choose(theme: string) {
  if (theme) root.dataset.theme = theme; else delete root.dataset.theme;
  try { if (theme) localStorage.setItem('theme', theme); else localStorage.removeItem('theme'); } catch { /* private browsing: lasts for this page */ }
  show();
}

for (const m of menus) m.addEventListener('change', () => choose(m.value));
if (root.dataset.theme && ![...menus[0].options].some((o) => o.value === root.dataset.theme)) choose('');
else show();
