import type { YardItem } from '../yard';
import { noise } from './moments';
import { isDark } from './room';
import { WIDTH, type Screen } from './screen';
import { BLUE_CROSS, LANTERN_PUMPKIN, MOON, STAR, SUN, TREE } from './sprites';

/** One thing in a corner of the yard, standing on `floor` with its middle at `x`. At most 24 wide. */
export function drawYardItem(s: Screen, item: YardItem, x: number, floor: number, time: number, now: number): void {
  x = Math.round(x);
  const box = (dx: number, up: number, w: number, h: number) => { s.rect(x + dx, floor - up, w, h, false); s.frame(x + dx, floor - up, w, h); };
  const rect = (dx: number, up: number, w: number, h: number, on = true) => s.rect(x + dx, floor - up, w, h, on);
  const dark = isDark(now);
  switch (item) {
    case 'gnome':
      for (let i = 0; i < 7; i++) rect(-Math.floor(i / 2) - 0, 17 - i, Math.floor(i / 2) * 2 + 1, 1);
      box(-3, 10, 7, 5);
      rect(-1, 8, 1, 1); rect(1, 8, 1, 1);
      box(-4, 6, 9, 6);
      rect(-2, 6, 5, 3, false); rect(-1, 3, 3, 1);
      break;
    case 'mailbox':
      rect(0, 10, 2, 10);
      box(-6, 18, 13, 9);
      rect(-4, 15, 9, 1);
      // The flag is up when there's post, which is nearly always.
      rect(7, 22, 1, 7); rect(8, 22, 3, 3);
      break;
    case 'bench':
      for (const up of [14, 10]) box(-11, up, 23, 3);
      rect(-11, 7, 23, 2);
      for (const dx of [-9, 8]) rect(dx, 14, 2, 14);
      break;
    case 'birdhouse':
      rect(0, 20, 1, 20);
      box(-5, 32, 11, 12);
      for (let i = 0; i < 8; i++) rect(-7 + i, 32 + i, 15 - i * 2, 1, i === 0 || i === 7 ? true : false);
      for (let i = 0; i < 8; i++) { rect(-7 + i, 32 + i, 1, 1); rect(7 - i, 32 + i, 1, 1); }
      rect(-1, 28, 3, 3); rect(0, 23, 1, 1);
      // Somebody lives there.
      if (Math.floor(time / 900) % 4 === 0) { rect(0, 28, 1, 1, false); rect(3, 27, 2, 1); }
      break;
    case 'lantern':
      rect(0, 22, 1, 22); rect(-3, 1, 7, 1);
      box(-4, 32, 9, 10);
      rect(-5, 33, 11, 1); rect(-2, 35, 5, 2);
      if (dark || Math.floor(time / 300) % 6) rect(-1, 28, 3, 4);
      if (dark) for (const [dx, up] of [[-8, 28], [8, 28], [-7, 34], [7, 34], [-7, 22], [7, 22]] as const) rect(dx, up, 1, 1);
      break;
    case 'sandpit':
      for (let i = -9; i <= 9; i++) rect(i, 5 + Math.round(Math.cos(i / 6) * 3), 1, 1);
      box(-12, 4, 24, 4);
      rect(3, 12, 1, 7); rect(2, 13, 3, 1);
      box(-8, 11, 7, 5); rect(-7, 13, 5, 1);
      break;
    case 'flamingo':
      // On one leg, with a neck like an S.
      rect(1, 11, 1, 11); rect(3, 11, 1, 4); rect(2, 7, 1, 1);
      box(-3, 17, 10, 7); rect(7, 16, 3, 2); rect(-1, 14, 5, 1);
      rect(-4, 20, 2, 5); rect(-5, 24, 2, 5); rect(-4, 27, 2, 3); rect(-6, 29, 4, 3); rect(-8, 28, 2, 3); rect(-5, 28, 1, 1, false);
      break;
    case 'flagpole':
      rect(-6, 44, 1, 44); rect(-7, 46, 3, 2); rect(-8, 1, 5, 1);
      BLUE_CROSS.forEach((row, j) => [...row].forEach((c, i) => {
        const wave = Math.round(Math.sin(time / 260 + i / 2.4) * 0.9);
        s.set(x - 5 + i, floor - 43 + j + (i > 1 ? wave : 0), c === '#');
      }));
      break;
    case 'hammock':
      rect(-12, 22, 2, 22); rect(11, 22, 2, 22);
      for (let i = -10; i <= 10; i++) {
        const sag = Math.round(Math.cos((i / 10) * (Math.PI / 2)) * 9 + Math.sin(time / 700) * 0.8);
        rect(i, 19 - sag, 1, 3); if (i % 3 === 0) rect(i, 18 - sag, 1, 1, false);
      }
      break;
    case 'windmill': {
      for (let i = 0; i < 24; i++) { const w = 3 + Math.floor(i / 5); rect(-w, 24 - i, w * 2 + 1, 1, false); rect(-w, 24 - i, 1, 1); rect(w, 24 - i, 1, 1); }
      rect(-3, 25, 7, 1); rect(-2, 27, 5, 2);
      box(-2, 8, 5, 8);
      for (let sail = 0; sail < 4; sail++) {
        const a = time / 900 + (sail * Math.PI) / 2;
        for (let i = 1; i < 13; i++) { s.set(x + Math.cos(a) * i, floor - 25 + Math.sin(a) * i); if (i > 3) s.set(x + Math.cos(a + 0.22) * i, floor - 25 + Math.sin(a + 0.22) * i); }
      }
      break;
    }
    case 'well':
      box(-9, 11, 19, 11);
      rect(-8, 7, 17, 1); for (const dx of [-3, 4]) rect(dx, 11, 1, 4); for (const dx of [-6, 0, 7]) rect(dx, 7, 1, 7);
      rect(-8, 24, 1, 13); rect(8, 24, 1, 13);
      for (let i = 0; i < 6; i++) { rect(-11 + i, 24 + i, 23 - i * 2, 1, i === 0 || i === 5); rect(-11 + i, 24 + i, 1, 1); rect(11 - i, 24 + i, 1, 1); }
      rect(0, 23, 1, 6); box(-2, 18, 5, 4);
      break;
    case 'spruce': {
      const top = floor - TREE.length;
      s.sprite(TREE, x - 8, top);
      [[7, 6], [5, 10], [10, 11], [7, 15], [3, 18], [11, 19]].forEach(([dx, dy], i) => { if ((Math.floor(time / 600) + i) % 2) s.rect(x - 8 + dx!, top + dy!, 2, 2); });
      break;
    }
    case 'jackolantern':
      s.sprite(LANTERN_PUMPKIN, x - 7, floor - LANTERN_PUMPKIN.length);
      if (dark && Math.floor(time / 250) % 3) for (const dx of [-10, 10]) rect(dx, 7, 1, 2);
      break;
  }
}

/** Sky, fence and ground. `from` is how far along the yard the left edge of the screen is. */
export function drawYard(s: Screen, from: number, floor: number, time: number, now: number, plots: number, width: number): void {
  const month = new Date(now).getMonth();
  const winter = month === 11 || month <= 1;
  if (isDark(now)) {
    s.sprite(MOON, 78 - (from / (plots * width)) * 30, 20);
    for (let i = 0; i < 16; i++) if (Math.floor(time / 600 + i) % 6) s.set((((noise(i + 3) * 130 - from / 8) % WIDTH) + WIDTH) % WIDTH, 12 + noise(i + 33) * 26);
  } else {
    s.sprite(SUN, 78 - (from / (plots * width)) * 30, 19);
    for (let i = 0; i < 3; i++) { const x = ((((time / 260 + i * 50 - from / 4) % 130) + 130) % 130) - 20; s.rect(x, 17 + i * 7, 12, 1); s.rect(x + 2, 15 + i * 7, 6, 1); }
  }
  for (let x = -(((from % 7) + 7) % 7); x < WIDTH; x += 7) { s.rect(x, floor - 9, 2, 9); s.set(x, floor - 10); }
  s.rect(0, floor - 7, WIDTH, 1);
  s.rect(0, floor - 3, WIDTH, 1);
  s.rect(0, floor, WIDTH, 1);
  // A bush between neighbours.
  for (let i = 0; i <= plots; i++) {
    const x = Math.round(i * width - from);
    if (x < -8 || x > WIDTH + 8) continue;
    for (let j = 0; j < 11; j++) { const w = [2, 4, 5, 5, 6, 6, 5, 6, 6, 5, 4][j]!; s.rect(x - w, floor - 11 + j, w * 2, 1, false); s.set(x - w, floor - 11 + j); s.set(x + w - 1, floor - 11 + j); }
    s.rect(x - 2, floor - 12, 4, 1);
    for (const [dx, up] of [[-3, 7], [1, 9], [2, 4], [-1, 3]] as const) s.set(x + dx, floor - up);
  }
  if (winter) for (let i = 0; i < 16; i++) s.set((((noise(i + 40) * WIDTH - from * 0.6) % WIDTH) + WIDTH) % WIDTH, 12 + ((time / (50 + (i % 4) * 12) + noise(i) * 60) % (floor - 13)));
}

/** The family's own tree. It grows with every goal reached together, and has a heart for each member. */
export function drawFamilyTree(s: Screen, x: number, floor: number, size: number, members: number, time: number, shaking: boolean): void {
  const high = 11 + size * 2.5;
  const r = 9 + size * 1.6;
  const sway = Math.sin(time / (shaking ? 70 : 1400)) * (shaking ? 1.4 : 0.6);
  const mid = floor - high - r * 0.7;
  s.rect(x - 2, floor - high, 5, high, false);
  for (const dx of [-2, 2]) s.rect(x + dx, floor - high, 1, high);
  s.set(x, floor - high / 2);
  // Three round crowns make one cloud of leaves.
  const crowns = [[-r * 0.65, r * 0.25, r * 0.65], [r * 0.65, r * 0.25, r * 0.65], [0, -r * 0.3, r * 0.85]] as const;
  const inside = (i: number, j: number) => crowns.some(([cx, cy, cr]) => Math.hypot(i - cx, j - cy) <= cr);
  const reach = Math.ceil(r * 1.5);
  for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
    if (!inside(i, j)) continue;
    const edge = !inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1);
    s.set(x + i + sway, mid + j, edge);
  }
  for (let k = 0; k < Math.min(14, members); k++) {
    // Spread out evenly, like seeds in a sunflower.
    const far = Math.sqrt((k + 0.5) / Math.max(4, members)) * r * 0.95;
    const [hx, hy] = [x + Math.cos(k * 2.4) * far * 1.1 + sway, mid + Math.sin(k * 2.4) * far * 0.75];
    s.rect(hx - 1, hy, 3, 1); s.set(hx - 1, hy - 1); s.set(hx + 1, hy - 1); s.set(hx, hy + 1);
  }
  if (size >= 6) s.sprite(STAR, x - STAR[0]!.length / 2 + sway, mid - r * 1.15 - STAR.length);
  if (shaking) for (let i = 0; i < 9; i++) s.rect(x - r + noise(i) * r * 2 + Math.sin(time / 200 + i) * 3, mid + ((time / 25 + i * 17) % (floor - mid)), 2, 1);
}
