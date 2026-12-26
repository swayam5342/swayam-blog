import sharp from 'sharp';
import { INKS, inkAt, type Tone } from './tone.ts';

type RGB = [number, number, number];

/** Presses a tone into a PNG, `dot` pixels per dot. Paper is left transparent unless `paper` is given. */
export async function pressPng(tone: Tone, wide: number, high: number, dot: number, inks: 'light' | 'dark', paper?: RGB) {
  const px = Buffer.alloc(wide * high * 4);
  for (let y = 0, k = 0; y < high; y++)
    for (let x = 0; x < wide; x++, k += 4) {
      const n = inkAt(tone(x, y, wide, high), x, y);
      const c = n ? INKS[inks][n - 1] : paper;
      if (c) px.set([...c, 255], k);
    }
  return sharp(px, { raw: { width: wide, height: high, channels: 4 } })
    .resize(wide * dot, high * dot, { kernel: 'nearest' })
    .png({ palette: true, colours: 5, dither: 0, compressionLevel: 9 })
    .toBuffer();
}
