import type { Screen, Sprite } from './display/screen';
import { ART_LENGTH, ART_SIZE } from './family/protocol';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** A drawing's pixels, row by row, as text: six in each letter. */
export function packArt(pixels: readonly boolean[]): string {
  return Array.from({ length: ART_LENGTH }, (_, i) => LETTERS[pixels.slice(i * 6, i * 6 + 6).reduce((bits, on, bit) => bits | (on ? 32 >> bit : 0), 0)]).join('');
}

export function unpackArt(art: string): boolean[] {
  return Array.from({ length: ART_SIZE * ART_SIZE }, (_, i) => (LETTERS.indexOf(art[Math.floor(i / 6)]!) & (32 >> i % 6)) > 0);
}

export function drawArt(s: Screen, art: string, x: number, y: number, scale: number): void {
  unpackArt(art).forEach((on, i) => { if (on) s.rect(x + (i % ART_SIZE) * scale, y + Math.floor(i / ART_SIZE) * scale, scale, scale); });
}

/** Half the size, for the wall at home. */
export function thumbnail(art: string): Sprite {
  const pixels = unpackArt(art);
  const half = ART_SIZE / 2;
  return Array.from({ length: half }, (_, y) => Array.from({ length: half }, (_, x) => {
    const at = y * 2 * ART_SIZE + x * 2;
    return [at, at + 1, at + ART_SIZE, at + ART_SIZE + 1].filter((i) => pixels[i]).length >= 2 ? '#' : 'o';
  }).join(''));
}
