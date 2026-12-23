import { noise } from '../display/moments';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen, type Sprite } from '../display/screen';
import { BOTTLE, HEART, ICONS, MOON, POOP, SKULL, SUN, ZED } from '../display/sprites';
import { t } from '../i18n';
import type { Pet } from '../sim/pet';
import { Interlude } from './interlude';

const FLOOR = 79;
/** The game itself, or a relative's pet in the player's care. */
interface HasPet { readonly pet: Pet }

export class EatScene extends Interlude {
  constructor(private readonly app: HasPet, private readonly food: Sprite, done: () => void) {
    super(2100, done);
  }
  draw(s: Screen): void {
    s.rect(0, FLOOR, WIDTH, 1);
    const chewing = Math.floor(this.time / 250) % 2 === 0;
    drawPet(s, this.app.pet, 66, FLOOR, { mood: chewing ? 'eating' : 'happy', look: -1, scale: 2 });
    // The food disappears bite by bite.
    const bites = Math.floor(this.time / 600);
    s.sprite(this.food.slice(bites * 2), 30, FLOOR - 18 + bites * 4, 2);
  }
  describe(): string {
    return t().say.eating;
  }
}

/** A broom sweeps everything off the screen, and the pet is left sparkling. */
export class CleanScene extends Interlude {
  constructor(private readonly app: HasPet, private readonly poops: number, done: () => void) {
    super(2200, done);
  }
  draw(s: Screen): void {
    s.rect(0, FLOOR, WIDTH, 1);
    const swept = this.time >= 1100;
    const x = WIDTH - (this.time / 1100) * (WIDTH + 24);
    const hop = swept ? Math.abs(Math.sin(this.time / 160)) * 4 : 0;
    drawPet(s, this.app.pet, 48, FLOOR - hop, { mood: swept ? 'happy' : 'neutral', look: swept ? 0 : x > 48 ? 1 : -1, scale: 2 });
    if (!swept) {
      for (let i = 0; i < this.poops; i++) s.sprite(POOP, Math.min(85 - (i % 2) * 12, x - 9 - (i % 2) * 6), FLOOR - 8 - Math.floor(i / 2) * 9);
      s.sprite(ICONS.clean, x, FLOOR - 20 + (Math.floor(this.time / 90) % 2), 2);
      for (let i = 1; i < 5; i++) s.rect(x + 18 + i * 5, FLOOR - 2 - ((i * 3) % 7), 2, 1);
      s.centered(t().swish, 20);
      return;
    }
    for (let i = 0; i < 6; i++) {
      const size = Math.floor(this.time / 140 + i * 1.5) % 4;
      const angle = (i / 6) * Math.PI * 2;
      const [cx, cy] = [48 + Math.cos(angle) * 27, 56 + Math.sin(angle) * 22];
      if (size < 3) {
        s.rect(cx - size, cy, size * 2 + 1, 1);
        s.rect(cx, cy - size, 1, size * 2 + 1);
      }
    }
  }
  describe(): string {
    return t().say.cleaning;
  }
}

/** Down it goes, the pet pulls a face, and the sickness flies off. */
export class MedicineScene extends Interlude {
  constructor(private readonly app: HasPet, done: () => void) {
    super(2900, done);
  }
  draw(s: Screen): void {
    const { time } = this;
    const { pet } = this.app;
    s.rect(0, FLOOR, WIDTH, 1);
    if (time < 1100) {
      const near = Math.min(1, time / 450);
      const gulp = time > 500 && Math.floor(time / 150) % 2 === 0;
      drawPet(s, pet, 60, FLOOR, { mood: gulp ? 'eating' : 'sick', look: -1, scale: 2 });
      s.sprite(BOTTLE, -14 + near * 34, 46 + (gulp ? 1 : 0), 2);
      return;
    }
    const cured = time > 1900;
    const shiver = !cured && Math.floor(time / 60) % 2 ? 1 : 0;
    drawPet(s, pet, 48 + shiver, FLOOR - (cured ? Math.abs(Math.sin((time - 1900) / 170)) * 6 : 0), { mood: cured ? 'happy' : 'sick', scale: 2 });
    const away = (time - 1100) / 800;
    if (away < 1) s.sprite(SKULL, 60 + away * 34, 42 - away * 30);
    if (cured) {
      s.centered(t().notices.better, 12);
      const rise = (time - 1900) / 45;
      s.sprite(HEART, 18, 60 - rise);
      s.sprite(HEART, 73, 66 - rise);
    }
  }
  describe(): string {
    return t().notices.better;
  }
}

/** The moon comes up as the pet nods off, or the sun as it wakes. */
export class SleepScene extends Interlude {
  constructor(private readonly app: HasPet, private readonly waking: boolean, done: () => void) {
    super(2500, done);
  }
  draw(s: Screen): void {
    const { time, waking } = this;
    const { pet } = this.app;
    s.rect(0, FLOOR, WIDTH, 1);
    s.centered(waking ? t().notices.wake : t().notices.night, 87);
    const risen = 1 - (1 - Math.min(1, time / 1300)) ** 2;
    if (waking) {
      s.sprite(SUN, 74, 40 - risen * 34);
      const up = time > 1100;
      drawPet(s, pet, 42, FLOOR - (up ? Math.abs(Math.sin((time - 1100) / 170)) * 7 : 0), { mood: up ? 'happy' : time > 550 ? 'eating' : 'asleep', scale: 2 });
      return;
    }
    s.sprite(MOON, 74, 40 - risen * 34);
    for (let i = 0; i < 12; i++) {
      if (time > 500 + i * 110 && (Math.floor(time / 300) + i) % 5) s.set(4 + noise(i) * 66, 4 + noise(i + 20) * 34);
    }
    const nodding = time < 1400;
    drawPet(s, pet, 42, FLOOR, { mood: time < 350 ? 'neutral' : time < 1000 ? 'eating' : 'asleep', scale: 2 });
    if (!nodding) s.sprite(ZED, 62 + (time - 1400) / 90, 46 - (time - 1400) / 60);
  }
  describe(): string {
    return this.waking ? t().notices.wake : t().notices.night;
  }
}

/** A stern word: a naughty pet learns from it, an innocent one is hurt. */
export class ScoldScene extends Interlude {
  constructor(private readonly app: HasPet, private readonly deserved: boolean, done: () => void) {
    super(2500, done);
  }
  draw(s: Screen): void {
    const { time, deserved } = this;
    s.rect(0, FLOOR, WIDTH, 1);
    const told = time < 1100;
    const jolt = told && Math.floor(time / 90) % 2 ? 1 : 0;
    const nod = !told && deserved && Math.floor(time / 200) % 2 ? 2 : 0;
    drawPet(s, this.app.pet, 58 + jolt, FLOOR + (told ? 0 : -nod), {
      mood: told ? (deserved ? 'angry' : 'neutral') : deserved ? 'neutral' : 'sad', look: told ? -1 : 0, scale: 2,
    });
    if (told) {
      if (time > 150) s.sprite(ICONS.scold, 12 + jolt, 40 - jolt, 2);
      return;
    }
    s.centered(this.describe(), 12);
    if (!deserved) {
      for (const [x, late] of [[48, 0], [67, 350]] as const) {
        const fall = time - 1100 - late;
        if (fall > 0) s.rect(x, 58 + ((fall / 45) % 19), 2, 3);
      }
    }
  }
  describe(): string {
    return this.deserved ? t().notices.lesson : t().notices.unfair;
  }
}
