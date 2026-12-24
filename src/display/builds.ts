import type { WeekendKind } from '../family/protocol';
import { noise } from './moments';
import type { Screen } from './screen';

/** How much of something that takes several steps is there, from 0 to 1 each. */
const step = (part: number, n: number, of: number) => Math.max(0, Math.min(1, part * of - n));

/** What the family builds together, as far as it has got. Drawn around `x`, standing on `floor`, about 50 pixels tall. */
export function drawBuild(s: Screen, kind: WeekendKind, part: number, time: number, x: number, floor: number, size = 1): void {
  const px = (n: number) => n * size;
  const rect = (dx: number, up: number, w: number, h: number, on = true) =>
    s.rect(Math.round(x + px(dx)), Math.round(floor - px(up)), Math.max(1, Math.round(px(w))), Math.max(1, Math.round(px(h))), on);
  const ball = (dx: number, up: number, radius: number, solid = false) => {
    const r = px(radius);
    for (let j = -Math.ceil(r); j <= r; j++) for (let i = -Math.ceil(r); i <= r; i++) {
      const far = Math.hypot(i, j);
      if (far <= r + 0.3) s.set(x + px(dx) + i, floor - px(up) + j, solid || far > r - 0.8);
    }
  };
  const done = part >= 1;
  switch (kind) {
    case 'snowman': {
      // From the ground up, each ball rolled to its size.
      const [low, middle, head] = [step(part, 0, 4), step(part, 1, 4), step(part, 2, 4)];
      if (low) ball(0, 1 + low * 12, low * 12);
      if (middle) ball(0, 26 + middle * 4, middle * 9);
      if (head) ball(0, 41 + head * 2, head * 6);
      if (part >= 0.8) { rect(-3, 45, 1, 2); rect(2, 45, 1, 2); rect(0, 42, 5, 1); }
      if (part >= 0.88) for (const up of [33, 28, 16]) rect(0, up, 2, 2);
      if (part >= 0.94) { for (const side of [-1, 1]) for (let i = 0; i < 9; i++) rect(side * (9 + i), 31 + i, 1, 1); }
      if (done) { rect(-7, 49, 15, 2); rect(-5, 57, 11, 8); rect(-7, 36, 15, 2); rect(4, 35, 3, 7); }
      if (part < 0.05) for (let i = 0; i < 9; i++) rect(-14 + i * 3, 1 + noise(i) * 3, 2, 2);
      break;
    }
    case 'eggs': {
      // A basket that fills up.
      const count = Math.round(part * 12);
      for (let i = 0; i < count; i++) {
        const row = i < 5 ? 0 : i < 9 ? 1 : i < 11 ? 2 : 3;
        const [first, of] = [[0, 5], [5, 4], [9, 2], [11, 1]][row] as [number, number];
        const ex = (i - first - (of - 1) / 2) * 8;
        const up = 20 + row * 6;
        for (let j = 0; j < 9; j++) { const w = [3, 5, 6, 7, 7, 7, 7, 6, 4][j]!; rect(ex - w / 2, up + 4 - j, w, 1); if (j && j < 8) rect(ex - w / 2 + 1, up + 4 - j, w - 2, 1, j === 3 + (i % 3)); }
      }
      for (let j = 0; j < 17; j++) { const w = 44 - j * 0.9; rect(-w / 2, 17 - j, w, 1, false); for (let i = 0; i < w; i += 1) if (j === 0 || j === 16 || i < 1 || i >= w - 1 || (Math.floor(i / 4) + Math.floor(j / 4)) % 2 === 0 && j % 4 !== 3) rect(-w / 2 + i, 17 - j, 1, 1); }
      break;
    }
    case 'meadow': {
      const count = Math.round(part * 16);
      for (let i = 0; i < 16; i++) {
        const fx = -29 + i * 3.8;
        const tall = 9 + noise(i + 2) * 24;
        const lean = Math.sin(time / 800 + i) * 1.2;
        if (i % 2) rect(fx + 2, 4, 1, 4);
        // Planted here and there, not from one side to the other.
        if ((i * 7) % 16 >= count) continue;
        for (let j = 0; j < tall; j++) rect(fx + (lean * j) / tall, j, 1, 1);
        const top = tall;
        if (i % 3 === 0) { rect(fx - 2 + lean, top + 4, 5, 5); rect(fx - 1 + lean, top + 3, 3, 3, false); rect(fx + lean, top + 2, 1, 1); }
        else if (i % 3 === 1) { rect(fx - 2 + lean, top + 3, 1, 3); rect(fx + 2 + lean, top + 3, 1, 3); rect(fx - 1 + lean, top + 1, 3, 2); }
        else { rect(fx - 1 + lean, top + 3, 3, 1); rect(fx + lean, top + 4, 1, 3); }
      }
      break;
    }
    case 'bonfire': {
      // Logs leaning on each other, and a fire once it's ready.
      const logs = Math.round(part * 12);
      for (let i = 0; i < logs; i++) {
        const foot = (i % 2 ? 1 : -1) * (21 - Math.floor(i / 2) * 3.4);
        for (let j = 0; j <= 30; j++) { const lx = foot * (1 - j / 32); rect(lx - 1, j + 1, 3, 1, false); rect(lx - 2, j + 1, 1, 1); rect(lx + 1, j + 1, 1, 1); }
      }
      if (done) {
        for (let i = 0; i < 26; i++) {
          const life = (time / 900 + noise(i)) % 1;
          const wide = (1 - life) * 14;
          rect((noise(i + 30) - 0.5) * 2 * wide + Math.sin(time / 150 + i) * 1.5, 14 + life * 40, 3 - life * 2, 4 - life * 3);
        }
      }
      break;
    }
    case 'castle': {
      const wall = step(part, 0, 4), towers = step(part, 1, 4), keep = step(part, 2, 4);
      const block = (dx: number, w: number, h: number) => { rect(dx - w / 2, h, w, h); rect(dx - w / 2 + 1, h - 1, w - 2, h - 1, false); };
      if (keep) { block(0, 14, 18 + keep * 18); if (keep >= 1) for (let i = 0; i < 4; i++) rect(-7 + i * 4, 39, 2, 3); }
      if (wall) { block(0, 44, wall * 18); if (wall >= 1) for (let i = 0; i < 9; i++) rect(-21 + i * 5, 20, 3, 2); }
      if (towers) for (const side of [-1, 1]) { block(side * 20, 12, 18 + towers * 10); if (towers >= 1) for (let i = 0; i < 3; i++) rect(side * 20 - 6 + i * 5, 31, 2, 3); }
      if (part >= 0.8) { rect(-4, 11, 9, 11); rect(-3, 12, 7, 1); for (const side of [-1, 1]) rect(side * 20 - 1, 22, 2, 5); rect(-1, 30, 2, 5); }
      if (done) { rect(0, 53, 1, 14); const wave = Math.floor(time / 300) % 2; rect(1, 53 - wave, 9, 5); }
      for (let i = 0; i < 12; i++) rect(-28 + i * 5, 1 + noise(i) * 2, 1, 1);
      break;
    }
    case 'leaves': {
      const count = Math.round(part * 110) + 6;
      for (let i = 0; i < count; i++) {
        // Raked together: a wide heap that grows upwards.
        const up = noise(i + 7) ** 1.6 * 34 * Math.sqrt(part);
        const wide = 30 * (1 - up / 42);
        const lx = (noise(i * 3 + 1) - 0.5) * 2 * wide;
        rect(lx - 1, up + 2, 3, 2, i % 3 !== 0);
        if (i % 3 === 0) { rect(lx - 1, up + 3, 3, 1); rect(lx, up + 1, 1, 1); }
      }
      if (done) for (let i = 0; i < 9; i++) { const life = (time / 1500 + noise(i + 60)) % 1; rect((noise(i) - 0.5) * 50 + Math.sin(time / 300 + i) * 3, 10 + Math.sin(life * Math.PI) * 42, 3, 2); }
    }
  }
}
