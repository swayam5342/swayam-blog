/**
 * The screen is ordinary RAM shown as a picture, as on the machines built around the 6502.
 * 256 by 256 pixels at 2 bits each is 16 KB: 64 bytes a row, leftmost pixel in the top two bits.
 */
export const SCREEN = 0x4000, SIDE = 256, SCREEN_BYTES = (SIDE * SIDE) / 4;

/** Turns screen memory into one 32-bit colour for each pixel. */
export function toPixels(ram: Uint8Array, colours: Uint32Array, out: Uint32Array): void {
  for (let i = 0, p = 0; i < SCREEN_BYTES; i++) {
    const b = ram[i];
    out[p++] = colours[b >> 6];
    out[p++] = colours[(b >> 4) & 3];
    out[p++] = colours[(b >> 2) & 3];
    out[p++] = colours[b & 3];
  }
}
