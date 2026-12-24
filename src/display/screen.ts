import { ACCENTED, glyphOf } from './font';

export const WIDTH = 96;
export const HEIGHT = 96;

/** '#' is ink, 'o' is paper (hides what's behind), anything else is transparent. */
export type Sprite = readonly string[];

/** A one-bit framebuffer. Knows nothing about the DOM, so it works in tests too. */
export class Screen {
  readonly pixels = new Uint8Array(WIDTH * HEIGHT);

  clear(): void {
    this.pixels.fill(0);
  }

  set(x: number, y: number, on = true): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT) this.pixels[y * WIDTH + x] = on ? 1 : 0;
  }

  rect(x: number, y: number, w: number, h: number, on = true): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, on);
  }

  frame(x: number, y: number, w: number, h: number): void {
    this.rect(x, y, w, h);
    this.rect(x + 1, y + 1, w - 2, h - 2, false);
  }

  invert(x: number, y: number, w: number, h: number): void {
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) {
        if (i >= 0 && i < WIDTH && j >= 0 && j < HEIGHT) this.pixels[j * WIDTH + i]! ^= 1;
      }
    }
  }

  sprite(sprite: Sprite, x: number, y: number, scale = 1): void {
    sprite.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const c = row[i];
        if (c === '#' || c === 'o') this.rect(x + i * scale, y + j * scale, scale, scale, c === '#');
      }
    });
  }

  text(text: string, x: number, y: number, scale = 1): void {
    [...text.toUpperCase()].forEach((char, n) => {
      const [base, mark] = ACCENTED[char] ?? [char, 0];
      const glyph = glyphOf(base);
      if (!glyph) return;
      for (let row = -2; row < 5; row++) {
        const bits = row === -2 ? mark : Number(glyph[row] ?? 0);
        for (let col = 0; col < 3; col++) {
          if (bits & (4 >> col)) this.rect(x + (n * 4 + col) * scale, y + row * scale, scale, scale);
        }
      }
    });
  }

  centered(text: string, y: number, scale = 1): void {
    this.text(text, Math.round((WIDTH - (text.length * 4 - 1) * scale) / 2), y, scale);
  }
}
