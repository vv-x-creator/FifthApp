import type { Weather, WeatherKind } from '../family/protocol';
import { noise } from './moments';
import type { Screen } from './screen';
import { CLOUD } from './sprites';

/** No sun, moon or stars to be seen. */
export const isOvercast = (sky: Weather | null): boolean => sky !== null && sky.kind !== 'sun';
const wrap = (n: number, size: number) => ((n % size) + size) % size;

/** What comes down between two edges. `shift` moves it along with the ground. */
export function drawFall(s: Screen, kind: WeatherKind, time: number, left: number, right: number, top: number, floor: number, shift = 0): void {
  const [width, height] = [right - left, floor - top];
  const many = Math.max(4, Math.round((width * height) / (kind === 'snow' ? 190 : 230)));
  if (kind === 'snow') {
    for (let i = 0; i < many; i++) s.set(left + wrap(noise(i + 40) * width + Math.sin(time / 700 + i) * 3 - shift, width), top + Math.floor(wrap(time / (50 + (i % 4) * 12) + noise(i) * height, height)));
  } else if (kind === 'rain' || kind === 'thunder') {
    for (let i = 0; i < many; i++) {
      const y = Math.floor(wrap(time / (9 + (i % 3) * 2) + noise(i) * height, height));
      s.rect(left + wrap(noise(i + 40) * width - shift, width), top + y, 1, Math.min(3, height - y));
    }
  } else if (kind === 'fog') {
    for (let i = 0; i < 3; i++) for (let x = left; x < right; x++) if (wrap(x + time / (180 + i * 60) + i * 11 + shift, 16) < 9) s.set(x, top + Math.round(height * (0.3 + i * 0.25)));
  }
  // A bolt now and then, without any flashing.
  if (kind === 'thunder' && time % 5200 < 350 && width > 40) {
    const x = left + 12 + noise(Math.floor(time / 5200)) * (width - 24);
    [0, 1, 2, 3, -1, 0, 1, 2, -2, -1, 0].forEach((dx, i) => s.rect(x - dx, top + 3 + i * 2, 2, 2));
  }
}

/** Heavy clouds, in place of the sun. */
export function drawClouds(s: Screen, time: number, shift = 0): void {
  for (let i = 0; i < 4; i++) {
    s.sprite(CLOUD, Math.round(wrap(time / 420 + i * 34 - shift / 4, 136) - 24), 13 + (i % 2) * 5);
  }
}
