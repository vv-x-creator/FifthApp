import type { Trick } from '../family/protocol';
import type { Pet } from '../sim/pet';
import { LESSONS } from '../tricks';
import { bodyOf, drawPet, petPixels, type PetPose } from './pet-view';
import type { Screen } from './screen';
import { STAR } from './sprites';

export const TRICK_MS = 3000;
const REACH = 44;

interface Turn {
  /** Clockwise, in radians, around the middle of the body. */
  angle?: number;
  /** How wide and how tall it looks, 1 being as usual. A negative width is seen from behind, as in a mirror. */
  wide?: number;
  tall?: number;
  /** How high its lowest point is off the floor. */
  lift?: number;
  /** Turns around its feet instead. */
  bend?: boolean;
}

/** Draws the pet turned or squeezed, with its lowest side on the floor. */
export function drawTurned(s: Screen, pet: Pet, x: number, floor: number, { angle = 0, wide = 1, tall = 1, lift = 0, bend = false }: Turn, pose: PetPose): void {
  const { scale = 2 } = pose;
  const body = bodyOf(pet);
  if (!body) return;
  const height = body.sprite.length * scale;
  const ink = new Map(petPixels(pet, { scale, ...pose }).map((p) => [p.y * 256 + p.x, p.ink]));
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const middle = bend ? 0 : height / 2;
  // Never quite edge-on, so that it doesn't vanish.
  const thin = Math.abs(wide) < 0.15 ? 0.15 : wide;
  const drawn: [number, number, boolean][] = [];
  for (let ty = -REACH; ty < REACH; ty++) for (let tx = -REACH; tx < REACH; tx++) {
    const [u, v] = [tx + 0.5, ty + 0.5];
    const px = Math.floor((u * cos + v * sin) / thin);
    const py = Math.floor((v * cos - u * sin) / tall - middle);
    const on = Math.abs(px) < 100 ? ink.get(py * 256 + px) : undefined;
    if (on !== undefined) drawn.push([tx, ty, on]);
  }
  // Whatever is lowest now, be it feet, ears or a hat, stands on the floor.
  const lowest = drawn.reduce((low, [, y, on]) => (on ? Math.max(low, y) : low), -REACH);
  const [left, top] = [Math.round(x), Math.round(floor - lift) - 1 - lowest];
  for (const [dx, dy, on] of drawn) s.set(left + dx, top + dy, on);
}

const smooth = (n: number) => { const p = Math.min(1, Math.max(0, n)); return p * p * (3 - 2 * p); };
/** From 0 to 1 while `p` goes from `from` to `to`. */
const part = (p: number, from: number, to: number) => smooth((p - from) / (to - from));

/**
 * One performance, from 0 to TRICK_MS. `side` is where the audience is. With less than all of its lessons,
 * the pet starts well and ends up on its side.
 */
export function drawTrick(s: Screen, pet: Pet, trick: Trick, x: number, floor: number, time: number, side = 1, skill = LESSONS, scale = 2): void {
  const p = Math.min(1, Math.max(0, time / TRICK_MS));
  const pose: PetPose = { mood: 'happy', look: side, scale };
  const fall = skill >= LESSONS ? 1 : skill === LESSONS - 1 ? 0.6 : 0.3;
  if (p > fall) {
    const down = part(p, fall, fall + 0.08) - part(p, 0.88, 0.98);
    drawTurned(s, pet, x, floor, { angle: (side * down * Math.PI) / 2 }, { ...pose, mood: p < 0.88 ? 'sick' : 'neutral' });
    if (down === 1) for (let i = 0; i < 3; i++) s.sprite(STAR, x - 3 + Math.cos(time / 180 + i * 2.1) * 13, floor - 38 + Math.sin(time / 180 + i * 2.1) * 4);
    return;
  }
  switch (trick) {
    case 'spin': {
      const turns = part(p, 0.05, 0.9) * 4 * Math.PI * 2;
      return drawTurned(s, pet, x, floor, { wide: Math.cos(turns), lift: Math.sin(part(p, 0.05, 0.95) * Math.PI) * 5 }, pose);
    }
    case 'bow': {
      const deep = part(p, 0.05, 0.2) - part(p, 0.35, 0.48) + part(p, 0.52, 0.65) - part(p, 0.8, 0.95);
      return drawTurned(s, pet, x, floor, { angle: side * deep * 0.6, bend: true }, { ...pose, mood: deep > 0.6 ? 'asleep' : 'happy' });
    }
    case 'roll': {
      const way = part(p, 0.05, 0.45) - part(p, 0.55, 0.95);
      return drawTurned(s, pet, x + side * way * 6 * scale, floor, { angle: side * way * Math.PI * 2 }, pose);
    }
    case 'flip': {
      // Crouches and goes, twice.
      const q = (p * 2) % 1;
      const air = Math.min(1, Math.max(0, (q - 0.22) / 0.6));
      if (p === 1 || air === 0 || air === 1) return drawTurned(s, pet, x, floor, { tall: 1 - 0.25 * (q < 0.22 ? Math.sin((q / 0.22) * Math.PI) : Math.sin(((q - 0.82) / 0.18) * Math.PI)) }, pose);
      return drawTurned(s, pet, x, floor, { angle: -side * smooth(air) * Math.PI * 2, lift: Math.sin(air * Math.PI) * 10 * scale }, pose);
    }
    case 'handstand': {
      const over = part(p, 0.05, 0.2) - part(p, 0.85, 0.97);
      const sway = over === 1 ? Math.sin(time / 170) * 0.09 : 0;
      return drawTurned(s, pet, x, floor, { angle: side * over * Math.PI + sway }, pose);
    }
    case 'juggle': {
      const body = bodyOf(pet);
      if (!body) return;
      drawPet(s, pet, x, floor - (Math.floor(time / 180) % 2), { ...pose, look: Math.sign(Math.sin(time / 260)) });
      const [wide, high] = [(body.sprite[0]!.length * scale) / 2 + 4, body.sprite.length * scale];
      for (let i = 0; i < 3; i++) {
        // Up on one side, over its head, and down on the other.
        const way = (time / 900 + i / 3) % 1;
        const [bx, by] = [Math.cos(way * Math.PI) * -wide, Math.sin(way * Math.PI) * (high - 4)];
        s.rect(x + bx - 2, floor - 10 - by - 2, 4, 4, false);
        s.rect(x + bx - 1, floor - 10 - by - 2, 2, 4);
        s.rect(x + bx - 2, floor - 10 - by - 1, 4, 2);
      }
    }
  }
}
