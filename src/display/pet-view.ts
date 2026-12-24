import { drunkenness, isHungover, type Pet } from '../sim/pet';
import { BALLOON, BODIES, EGG, GRAVE, HATS, type Body } from './sprites';
import { HEIGHT, Screen, WIDTH, type Sprite } from './screen';

export type Mood = 'neutral' | 'happy' | 'sad' | 'sick' | 'asleep' | 'eating' | 'angry' | 'woozy' | 'hungover';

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
  if (drunkenness(pet) !== 'sober') return 'woozy';
  if (isHungover(pet)) return 'hungover';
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
  const dot: Dot = (fx, fy, w = 1, h = 1, on = true) => s.rect(left + fx * scale, top + fy * scale, w * scale, h * scale, on);
  drawTraits(pet, body, turn, gap, dot);
  drawFace(body.eyeX + turn, body.eyeY, gap, mood, dot);
  for (const item of pet.worn) {
    if (item === 'shades') drawShades(body.eyeX + turn, body.eyeY, gap, dot);
    else if (item === 'scarf') drawScarf(body, dot);
    // Held at its side, with the string ending at its hand.
    else if (item === 'balloon') s.sprite(BALLOON, left + sprite[0]!.length * scale, top + (body.eyeY + 6 - BALLOON.length) * scale, scale);
    else {
      const hat: Sprite = HATS[item];
      s.sprite(hat, left + ((sprite[0]!.length - hat[0]!.length) / 2) * scale, top + (body.hatY + 1 - hat.length) * scale, scale);
    }
  }
}

/** How many rows a hat adds above the pet's own. */
export function hatRows(pet: Pet): number {
  const body = bodyOf(pet);
  const hats = pet.worn.filter((item) => item in HATS) as (keyof typeof HATS)[];
  return body ? Math.max(0, ...hats.map((item) => HATS[item].length - 1 - body.hatY)) : 0;
}

/** The marks of its forebears. Small ones, that fit every body. */
function drawTraits({ traits, worn }: Pet, { sprite, eyeX, eyeY, hatY }: Body, turn: number, gap: number, dot: Dot): void {
  const rows = sprite.length;
  const width = sprite[0]!.length;
  const x = eyeX + turn;
  const mid = x + Math.floor(gap / 2);
  for (const trait of traits) {
    switch (trait) {
      case 'kind': // rosy cheeks
        dot(x - 2, eyeY + 3);
        dot(x + gap + 2, eyeY + 3);
        break;
      case 'tough': { // stripes on its sides
        for (const y of rows < 12 ? [rows - 4] : [rows - 5, rows - 7]) {
          const edge = sprite[y]!.search(/[#o]/);
          dot(edge + 1, y, 2);
          dot(width - edge - 3, y, 2);
        }
        break;
      }
      case 'brave': { // a mark on its forehead, above a headband
        const y = sprite[eyeY - 2]![mid] === '#' ? eyeY - 4 : eyeY - 2;
        if (y > hatY) dot(mid, y - 1, 2);
        dot(mid, y, 2);
        break;
      }
      case 'quick': { // a tail
        const y = rows - 4;
        const edge = Math.max(0, sprite[y]!.search(/[#o]/));
        dot(edge - 1, y); dot(edge - 2, y - 1); dot(edge - 3, y - 2); dot(edge - 3, y - 3); dot(edge - 2, y - 4);
        break;
      }
      case 'cuddly': // a heart on its belly
        if (rows >= 14) { dot(mid - 1, rows - 6); dot(mid + 1, rows - 6); dot(mid - 1, rows - 5, 3); dot(mid, rows - 4); }
        else dot(mid, rows - (rows < 12 ? 2 : 4), 2);
        break;
      case 'lively': // a tuft of hair, unless it's under a hat
        if (!worn.some((item) => item in HATS)) { const c = width / 2; dot(c - 1, hatY - 2, 1, 3); dot(c + 1, hatY - 3, 1, 3); dot(c - 2, hatY - 3); dot(c + 2, hatY - 4); }
    }
  }
}

function drawShades(x: number, y: number, gap: number, dot: Dot): void {
  const lens = gap < 5 ? 2 : 3;
  dot(x - 1, y - 1, gap + lens, 1);
  dot(x - 1, y, lens, 2);
  dot(x - 1 + gap, y, lens, 2);
}

function drawScarf({ sprite, eyeY }: Body, dot: Dot): void {
  const rows = sprite.length;
  // A baby is all head, so its scarf goes right at the bottom.
  const small = rows < 12;
  const y = small ? rows - 2 : Math.min(eyeY + 6, rows - 3);
  const row = sprite[y]!;
  const from = small ? 0 : row.search(/[#o]/);
  const width = row.length - 2 * from;
  const height = small ? 2 : 3;
  // Light with dark edges and stripes, and one end blowing in the wind.
  dot(from, y, width, height);
  if (!small) for (let i = 1; i < width - 1; i++) if (i % 3) dot(from + i, y + 1, 1, 1, false);
  dot(from + width, y, 3, 2);
  dot(from + width + 1, y + 2, 2, 1);
}

type Dot = (x: number, y: number, w?: number, h?: number, on?: boolean) => void;

function drawFace(x: number, y: number, gap: number, mood: Mood, dot: Dot): void {
  for (const eye of [x, x + gap]) {
    if (mood === 'asleep') dot(eye - 1, y + 1, 2);
    else if (mood === 'sick') {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [-1, 2], [1, 2]] as const) dot(eye + dx, y + dy);
    } else if (mood === 'hungover') {
      // Heavy lids over what's left of the eyes.
      dot(eye - 1, y, 3);
      dot(eye, y + 1);
    } else if (mood === 'woozy' && eye !== x) dot(eye - 1, y + 1, 2);
    else dot(eye, y, 1, 2);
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
  } else if (mood === 'woozy') {
    // A lopsided grin.
    dot(mid - 1, mouth); dot(mid, mouth + 1, 2); dot(mid + 2, mouth + 1);
  } else if (mood === 'sad' || mood === 'hungover' || mood === 'angry') {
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
