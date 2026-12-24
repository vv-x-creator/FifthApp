import type { Weather } from '../family/protocol';
import type { HomeItem } from '../home';
import { noise } from './moments';
import { WIDTH, type Screen } from './screen';
import { MOON, SUN } from './sprites';
import { drawClouds, drawFall, isOvercast } from './weather';

const TOP = 17;

/** Fills a shape with paper before its outline is drawn, so that the wallpaper doesn't show through. */
function box(s: Screen, x: number, y: number, w: number, h: number): void {
  s.rect(x, y, w, h, false);
  s.frame(x, y, w, h);
}

function disc(s: Screen, cx: number, cy: number, radius: number, flat = 1): void {
  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      const far = Math.hypot(x, y);
      if (far <= radius + 0.3) s.set(cx + x, cy + y * flat, far > radius - 0.8);
    }
  }
}

export const isDark = (now: number) => {
  const hour = new Date(now).getHours();
  return hour >= 20 || hour < 7;
};

/** The home around the pet, drawn before it. `side` is false when something else needs the right-hand corner. */
export function drawRoom(s: Screen, items: readonly HomeItem[], floor: number, time: number, now: number, side = true, sky: Weather | null = null): void {
  for (const item of items) {
    switch (item) {
      case 'stripes':
        for (let x = 5; x < WIDTH; x += 12) for (let y = TOP; y < floor - 3; y += 4) s.rect(x, y, 1, 2);
        break;
      case 'dots':
        for (let y = TOP + 1; y < floor - 3; y += 8) for (let x = ((y - TOP) % 16 > 7 ? 10 : 4); x < WIDTH; x += 12) s.rect(x, y, 2, 2);
        break;
      case 'stars':
        for (let i = 0; i < 24; i++) {
          const [x, y] = [6 + (i % 6) * 16 + noise(i + 1) * 7, TOP + 3 + Math.floor(i / 6) * 14 + noise(i + 70) * 8];
          s.rect(x - 1, y, 3, 1);
          s.rect(x, y - 1, 1, 3);
        }
        break;
      case 'bricks':
        for (let y = TOP - 1; y < floor - 3; y += 6) {
          s.rect(0, y, WIDTH, 1);
          for (let x = ((y - TOP + 1) / 6) % 2 ? 4 : 12; x < WIDTH; x += 16) s.rect(x, y, 1, 6);
        }
    }
  }
  for (const item of items) {
    switch (item) {
      case 'map':
        box(s, 34, TOP + 1, 28, 17);
        for (const [y, runs] of [[4, [[37, 6], [48, 9]]], [5, [[37, 7], [47, 12]]], [6, [[38, 5], [47, 11]]], [7, [[39, 3], [47, 4], [53, 5]]], [8, [[41, 2], [47, 5], [55, 2]]], [9, [[41, 4], [48, 4]]], [10, [[41, 4], [48, 3], [56, 2]]], [11, [[42, 2], [49, 2], [55, 4]]], [12, [[42, 1], [56, 2]]]] as [number, [number, number][]][]) for (const [x, w] of runs) s.rect(x, TOP + y, w, 1);
        s.rect(36, TOP + 15, 24, 1);
        break;
      case 'painting':
        box(s, 38, TOP + 1, 21, 15);
        s.frame(40, TOP + 3, 17, 11);
        // Mountains and a sun.
        for (let i = 0; i < 6; i++) { s.set(41 + i, TOP + 12 - i); s.set(46 + i, TOP + 7 + i); s.set(50 + i, TOP + 12 - Math.min(i, 5 - i) * 2); }
        s.rect(53, TOP + 5, 2, 2);
        break;
      case 'clock': {
        const d = new Date(now);
        disc(s, 48, TOP + 9, 8);
        const hand = (turn: number, length: number) => {
          for (let i = 0; i <= length; i++) s.set(48 + Math.sin(turn * Math.PI * 2) * i, TOP + 9 - Math.cos(turn * Math.PI * 2) * i);
        };
        hand(d.getMinutes() / 60, 6);
        hand((d.getHours() + d.getMinutes() / 60) / 12, 4);
        break;
      }
      case 'window': {
        box(s, 37, TOP + 1, 23, 17);
        const dark = isDark(now);
        if (sky && isOvercast(sky)) {
          drawFall(s, sky.kind, time, 38, 59, TOP + (sky.kind === 'cloud' || sky.kind === 'fog' ? 2 : 6), TOP + 17);
          for (let i = 0; i < 3; i++) s.rect(38 + i * 7 + (Math.floor(time / 900) % 2), TOP + 2 + (i % 2), 6, 3);
        } else if (dark) for (let i = 0; i < 7; i++) s.set(39 + noise(i) * 19, TOP + 3 + noise(i + 9) * 12, Math.floor(time / 700 + i) % 5 !== 0);
        else for (let i = 0; i < 2; i++) { const x = 38 + ((time / 400 + i * 12) % 17); s.rect(x, TOP + 5 + i * 5, 4, 1); s.rect(x + 1, TOP + 4 + i * 5, 2, 1); }
        s.rect(48, TOP + 1, 1, 17);
        s.rect(37, TOP + 9, 23, 1);
        s.rect(35, TOP + 18, 27, 2);
        break;
      }
      case 'bookshelf':
        box(s, 1, floor - 32, 21, 33);
        for (let shelf = 0; shelf < 3; shelf++) {
          const y = floor - 22 + shelf * 10;
          s.rect(1, y, 21, 1);
          for (let i = 0; i < 6; i++) { const h = 5 + Math.floor(noise(shelf * 7 + i) * 4); if (i !== 4 - shelf) s.rect(3 + i * 3, y - h, 2, h, true); }
        }
        break;
      case 'sofa':
        box(s, 2, floor - 17, 26, 14);
        box(s, 0, floor - 11, 5, 9);
        box(s, 25, floor - 11, 5, 9);
        s.rect(5, floor - 8, 20, 1);
        s.rect(15, floor - 17, 1, 9);
        s.rect(2, floor - 2, 2, 2);
        s.rect(26, floor - 2, 2, 2);
        break;
      case 'bed':
        s.rect(0, floor - 21, 2, 21);
        box(s, 2, floor - 10, 27, 7);
        box(s, 3, floor - 14, 9, 5);
        for (let x = 14; x < 28; x += 4) s.rect(x, floor - 8, 2, 3);
        s.rect(28, floor - 13, 2, 13);
        break;
    }
    switch (item) {
      case 'piano':
        box(s, 0, floor - 25, 30, 25);
        s.rect(0, floor - 27, 31, 2);
        for (let i = 0; i < 9; i++) s.rect(2 + i * 3, floor - 14, 3, 5, false);
        s.frame(1, floor - 14, 29, 6);
        for (let i = 1; i < 9; i++) { s.rect(1 + i * 3, floor - 14, 1, 6); if (i % 4) s.rect(1 + i * 3 - 1, floor - 14, 2, 3); }
        s.frame(9, floor - 23, 12, 7);
        for (let i = 0; i < 3; i++) s.rect(11, floor - 21 + i * 2, 8 - i * 2, 1);
        break;
      case 'fireplace': {
        box(s, 1, floor - 29, 29, 29);
        s.rect(0, floor - 31, 31, 2);
        s.frame(6, floor - 18, 19, 18);
        for (let y = 0; y < 26; y += 5) for (const x of [2, 26]) s.rect(x, floor - 4 - y, 3, 1);
        s.rect(9, floor - 3, 13, 2);
        for (let i = 0; i < 9; i++) { const h = 3 + Math.abs(Math.sin(time / 170 + i * 1.9)) * (i > 1 && i < 7 ? 8 : 3); s.rect(11 + i, floor - 3 - h, 1, h, (i + Math.floor(time / 200)) % 3 !== 0); }
        // Something small on the mantelpiece.
        s.rect(23, floor - 36, 2, 5);
        s.set(23 + (Math.floor(time / 300) % 2), floor - 38);
        break;
      }
    }
    if (!side) continue;
    switch (item) {
      case 'tv': {
        box(s, 71, floor - 22, 24, 17);
        s.frame(73, floor - 20, 17, 13);
        s.rect(91, floor - 18, 2, 2);
        s.rect(91, floor - 14, 2, 2);
        for (let i = 0; i < 6; i++) { s.set(82 - i, floor - 23 - i); s.set(84 + i, floor - 23 - i); }
        s.rect(74, floor - 5, 2, 5);
        s.rect(90, floor - 5, 2, 5);
        // A football match, or snow after midnight.
        if (new Date(now).getHours() < 6) for (let i = 0; i < 26; i++) s.set(74 + noise(i + Math.floor(time / 90)) * 15, floor - 19 + noise(i + 50 + Math.floor(time / 90)) * 11);
        else {
          s.rect(74, floor - 10, 15, 1);
          const x = 75 + Math.abs(((time / 90) % 24) - 12);
          s.rect(x, floor - 12 - Math.abs(Math.sin(time / 260)) * 4, 2, 2);
          for (const p of [76, 85]) { s.rect(p, floor - 14 + (Math.floor(time / 300 + p) % 2), 1, 3); }
        }
        break;
      }
      case 'plant': {
        box(s, 81, floor - 8, 11, 9);
        const sway = Math.sin(time / 1300) * 1.2;
        for (const [dx, h] of [[-7, 13], [-3, 18], [1, 21], [5, 17], [8, 11]] as const) {
          for (let i = 0; i < h; i++) { const lean = (dx * i * i) / (h * h) + (sway * i) / h; s.rect(86 + lean, floor - 9 - i, i > h / 3 && i < h - 2 ? 3 : 1, 1); }
        }
        break;
      }
      case 'lamp':
        s.rect(85, floor - 26, 1, 26);
        s.rect(81, floor - 1, 9, 2);
        for (let i = 0; i < 8; i++) s.rect(82 - i / 2, floor - 34 + i, 7 + i, 1, i === 0 || i === 7 || i % 2 === 0);
        if (isDark(now)) for (let i = -2; i <= 2; i++) s.rect(85 + i * 4, floor - 23 + Math.abs(i % 2) * 2, 1, 3);
        break;
      case 'aquarium': {
        box(s, 72, floor - 21, 23, 15);
        s.rect(74, floor - 6, 2, 6);
        s.rect(91, floor - 6, 2, 6);
        for (let x = 73; x < 94; x += 3) s.set(x + (Math.floor(time / 500) % 2), floor - 18);
        const swim = (time / 160) % 26;
        const left = swim > 13;
        const x = 75 + (left ? 26 - swim : swim);
        s.rect(x, floor - 14, 4, 2);
        s.rect(left ? x + 4 : x - 1, floor - 15, 1, 4);
        s.rect(77, floor - 10, 1, 3);
        s.rect(89, floor - 11, 1, 4);
        s.set(84, floor - 9 - ((time / 200) % 8));
        break;
      }
    }
  }
  drawCeiling(s, items, time);
}

/** What hangs from the ceiling at different times of the year, in front of everything on the wall. */
function drawCeiling(s: Screen, items: readonly HomeItem[], time: number): void {
  const string = (x: number) => 15 + Math.sin(((x % 32) / 32) * Math.PI) * 4;
  const hanging = items.find((item) => ['lights', 'eggs', 'streamers', 'lanterns'].includes(item));
  if (!hanging) return;
  if (hanging !== 'streamers') for (let x = 0; x < WIDTH; x++) s.set(x, string(x));
  switch (hanging) {
    case 'lights':
      for (let i = 0; i < 12; i++) {
        const [x, y] = [4 + i * 8, string(4 + i * 8)];
        s.rect(x - 1, y + 1, 3, 4, false);
        s.rect(x, y + 1, 1, 1);
        if ((i + Math.floor(time / 600)) % 3) { s.rect(x - 1, y + 2, 3, 2); s.rect(x, y + 4, 1, 1); } else { s.set(x - 1, y + 2); s.set(x + 1, y + 2); s.set(x, y + 4); }
      }
      break;
    case 'eggs':
      for (let i = 0; i < 6; i++) {
        const x = 8 + i * 16;
        const y = string(x) + 1;
        s.rect(x, y, 1, 2);
        for (let j = 0; j < 7; j++) { const w = [2, 4, 6, 6, 6, 6, 4][j]!; s.rect(x - w / 2 + 0.5, y + 2 + j, w, 1); if (j > 0 && j < 6) s.rect(x - w / 2 + 1.5, y + 2 + j, w - 2, 1, j === 3 || (j === 4 && i % 2 === 0)); }
      }
      break;
    case 'lanterns':
      for (let i = 0; i < 4; i++) {
        const x = 11 + i * 25;
        const y = string(x) + 1;
        box(s, x - 3, y + 2, 7, 9);
        s.rect(x - 1, y, 3, 2);
        s.rect(x, y + 6 - (Math.floor(time / 250 + i) % 2), 1, 3);
      }
      break;
    case 'streamers':
      for (let i = 0; i < 8; i++) {
        const long = 9 + noise(i + 4) * 9;
        for (let j = 0; j < long; j++) { const x = 6 + i * 12 + Math.sin(j / 1.6 + time / 700 + i) * 2; s.rect(x - 1, 14 + j, 4, 1, false); s.rect(x, 14 + j, 2, 1); }
      }
  }
}

/** The garden, by day or night. The pet is drawn after it, in the middle. */
export function drawGarden(s: Screen, items: readonly HomeItem[], floor: number, time: number, now: number, swinging = false, sky: Weather | null = null): void {
  const month = new Date(now).getMonth();
  const winter = month === 11 || month <= 1;
  if (isOvercast(sky)) drawClouds(s, time);
  else if (isDark(now)) {
    s.sprite(MOON, 40, 18);
    for (let i = 0; i < 16; i++) if (Math.floor(time / 600 + i) % 6) s.set(noise(i + 3) * WIDTH, 13 + noise(i + 33) * 28);
  } else {
    s.sprite(SUN, 41, 17);
    for (let i = 0; i < 2; i++) { const x = ((time / 250 + i * 60) % 120) - 20; s.rect(x, 21 + i * 9, 12, 1); s.rect(x + 2, 19 + i * 9, 6, 1); }
  }
  // A fence along the back.
  for (let x = 2; x < WIDTH; x += 7) { s.rect(x, floor - 13, 2, 13); s.set(x, floor - 14); }
  s.rect(0, floor - 10, WIDTH, 1);
  s.rect(0, floor - 5, WIDTH, 1);
  s.rect(0, floor, WIDTH, 1);
  if (sky) drawFall(s, sky.kind, time, 0, WIDTH, 26, floor);
  else if (winter) for (let i = 0; i < 14; i++) s.set(noise(i + 40) * WIDTH, 14 + ((time / (50 + (i % 4) * 12) + noise(i) * 60) % (floor - 14)));
  for (const item of items) {
    switch (item) {
      case 'appletree':
        s.rect(12, floor - 18, 5, 18, false);
        s.rect(12, floor - 18, 1, 18);
        s.rect(16, floor - 18, 1, 18);
        disc(s, 7, floor - 24, 7);
        disc(s, 21, floor - 25, 7);
        disc(s, 14, floor - 32, 9);
        s.rect(5, floor - 27, 19, 8, false);
        if (winter) for (let i = 0; i < 7; i++) s.rect(4 + i * 3, floor - 30 + (i % 3) * 4, 2, 1);
        else for (const [x, y] of [[8, 24], [15, 33], [20, 27], [13, 26], [23, 22]] as const) s.rect(x, floor - y, 2, 2);
        break;
      case 'pond':
        for (let y = 0; y < 8; y++) { const w = [18, 26, 30, 32, 32, 30, 26, 18][y]!; s.rect(48 - w / 2, floor + 2 + y * 0.9, w, 1, y === 0 || y >= 7); }
        for (let i = 0; i < 4; i++) s.rect(36 + ((i * 7 + time / 300) % 22), floor + 4 + (i % 2) * 2, 4, 1);
        if (!winter) { s.rect(57, floor + 1, 4, 2); s.rect(60, floor - 1, 2, 2); s.set(62, floor); }
        break;
      case 'swing': {
        const angle = Math.sin(time / 420) * (swinging ? 0.25 : 0.08);
        s.rect(68, floor - 14, 26, 14, false);
        s.rect(68, floor - 36, 26, 1);
        for (let i = 0; i < 36; i++) { s.set(69 - i / 9, floor - 36 + i); s.set(92 + i / 9, floor - 36 + i); }
        const [x, y] = [81 + Math.sin(angle) * 28, floor - 36 + Math.cos(angle) * 28];
        for (let i = 0; i < 28; i++) { s.set(77 + (Math.sin(angle) * i), floor - 36 + Math.cos(angle) * i); s.set(85 + Math.sin(angle) * i, floor - 36 + Math.cos(angle) * i); }
        s.rect(x - 6, y, 12, 2);
        break;
      }
      case 'flowers':
        // In front, on both sides of the pond.
        for (let i = 0; i < 8; i++) {
          const x = 4 + i * 6 + (i > 3 ? 44 : 0);
          const top = floor + 2 + (i % 2) * 2;
          const lean = Math.round(Math.sin(time / 900 + i) * 0.7);
          s.rect(x, top + 1, 1, 6);
          if (winter) s.rect(x - 1, top, 3, 1);
          else { s.rect(x - 1 + lean, top - 1, 3, 3); s.set(x + lean, top, false); }
        }
    }
  }
}

/** Where the swing's seat is, for whoever sits on it. */
export function swingSeat(floor: number, time: number): { x: number; y: number } {
  const angle = Math.sin(time / 420) * 0.25;
  return { x: 81 + Math.sin(angle) * 28, y: floor - 36 + Math.cos(angle) * 28 };
}
