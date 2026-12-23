import { WIDTH, type Screen } from './screen';

/** Paints the one-bit screen onto a canvas, with hairline gaps between pixels like a real LCD. */
export function paintLcd(g: CanvasRenderingContext2D, screen: Screen, x: number, y: number, pixel: number): void {
  const size = WIDTH * pixel;
  g.fillStyle = '#a9b98a';
  g.fillRect(x, y, size, size);
  g.fillStyle = '#1d2416';
  screen.pixels.forEach((on, i) => {
    if (on) g.fillRect(x + (i % WIDTH) * pixel, y + Math.floor(i / WIDTH) * pixel, pixel * 0.9, pixel * 0.9);
  });
}
