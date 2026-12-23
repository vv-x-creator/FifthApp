import type { Pet } from '../sim/pet';
import { BODIES, EGG, GRAVE, type Body } from './sprites';
import { HEIGHT, Screen, WIDTH, type Sprite } from './screen';

export type Mood = 'neutral' | 'happy' | 'sad' | 'sick' | 'asleep' | 'eating' | 'angry';

export function bodyOf(pet: Pet): Body | null {
  if (pet.stage === 'egg' || pet.stage === 'dead') return null;
  if (pet.stage === 'adult') return BODIES[pet.form ?? 'ok'];
  if (pet.stage === 'teen' && pet.teenForm && pet.teenForm !== 'tidy') return BODIES[pet.teenForm];
  return BODIES[pet.stage];
}

export function moodOf(pet: Pet): Mood {
  if (pet.sleep !== 'awake') return 'asleep';
  if (pet.sick) return 'sick';
  if (pet.tantrum > 0) return 'angry';
  if (pet.hunger < 25 || pet.happy < 25 || pet.energy < 15) return 'sad';
  return pet.happy > 75 ? 'happy' : 'neutral';
}

export interface PetPose {
  mood?: Mood;
  /** Turns the face left (-1) or right (1). */
  look?: number;
  scale?: number;
}

/** Draws the pet standing on `floor`, centred on `x`. */
export function drawPet(s: Screen, pet: Pet, x: number, floor: number, pose: PetPose = {}): void {
  const { mood = moodOf(pet), look = 0, scale = 1 } = pose;
  const body = bodyOf(pet);
  const sprite = body?.sprite ?? (pet.stage === 'egg' ? EGG : GRAVE);
  const left = Math.round(x - (sprite[0]!.length * scale) / 2);
  const top = Math.round(floor - sprite.length * scale);
  s.sprite(sprite, left, top, scale);
  if (!body) return;
  // Narrow faces turn less, and spread their eyes when sick, so features never touch.
  const narrow = body.gap < 4;
  const sick = mood === 'sick';
  const turn = sick ? 0 : look * (narrow ? 1 : 2);
  const gap = body.gap + (sick && narrow ? 1 : 0);
  drawFace(body.eyeX + turn, body.eyeY, gap, mood, (fx, fy, w = 1, h = 1) =>
    s.rect(left + fx * scale, top + fy * scale, w * scale, h * scale));
}

type Dot = (x: number, y: number, w?: number, h?: number) => void;

function drawFace(x: number, y: number, gap: number, mood: Mood, dot: Dot): void {
  for (const eye of [x, x + gap]) {
    if (mood === 'asleep') dot(eye - 1, y + 1, 2);
    else if (mood === 'sick') {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [-1, 2], [1, 2]] as const) dot(eye + dx, y + dy);
    } else dot(eye, y, 1, 2);
  }
  if (mood === 'angry') {
    dot(x - 1, y - 1);
    dot(x + gap + 1, y - 1);
  }
  const mid = x + Math.floor(gap / 2);
  const mouth = y + 3;
  if (mood === 'eating') dot(mid, mouth, 2, 2);
  else if (mood === 'happy') {
    dot(mid - 1, mouth); dot(mid, mouth + 1, 2); dot(mid + 2, mouth);
  } else if (mood === 'sad' || mood === 'angry') {
    dot(mid - 1, mouth + 1); dot(mid, mouth, 2); dot(mid + 2, mouth + 1);
  } else if (mood !== 'sick') dot(mid, mouth, 2);
}

/** Remembers which pixels were drawn at all, so a pet can be lifted off its background. */
class Cutout extends Screen {
  readonly drawn = new Uint8Array(WIDTH * HEIGHT);
  override set(x: number, y: number, on = true): void {
    super.set(x, y, on);
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT) this.drawn[y * WIDTH + x] = 1;
  }
}

/** A lifted-off pixel, measured from the picture's anchor. */
export interface Pixel { x: number; y: number; ink: boolean }

function lift(cutout: Cutout, anchorX: number, anchorY: number): Pixel[] {
  const pixels: Pixel[] = [];
  cutout.drawn.forEach((drawn, i) => {
    if (drawn) pixels.push({ x: (i % WIDTH) - anchorX, y: Math.floor(i / WIDTH) - anchorY, ink: cutout.pixels[i] === 1 });
  });
  return pixels;
}

/** Every pixel of a pet, measured from the middle of its feet. */
export function petPixels(pet: Pet, pose: PetPose = {}): Pixel[] {
  const cutout = new Cutout();
  drawPet(cutout, pet, 48, 60, pose);
  return lift(cutout, 48, 60);
}

/** Every pixel of a sprite, measured from the middle of its bottom edge. */
export function spritePixels(sprite: Sprite): Pixel[] {
  const cutout = new Cutout();
  cutout.sprite(sprite, 0, 0);
  return lift(cutout, sprite[0]!.length / 2, sprite.length);
}

/** Every pixel of a line of text, measured from its middle. */
export function textPixels(text: string): Pixel[] {
  const cutout = new Cutout();
  cutout.text(text, 0, 4);
  return lift(cutout, (text.length * 4 - 1) / 2, 6.5);
}
