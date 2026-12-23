import { HEIGHT, WIDTH, type Screen } from './screen';

/** Makes the whole picture sway like water. Strength is how many pixels a line may move. */
export function sway(s: Screen, time: number, strength: number): void {
  const row = new Uint8Array(WIDTH);
  for (let y = 0; y < HEIGHT; y++) {
    const shift = Math.round(Math.sin(y / 22 + time / 420) * strength);
    if (!shift) continue;
    const start = y * WIDTH;
    row.set(s.pixels.subarray(start, start + WIDTH));
    for (let x = 0; x < WIDTH; x++) s.pixels[start + x] = row[x - shift] ?? 0;
  }
}
