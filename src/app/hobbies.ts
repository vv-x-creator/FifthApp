import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { BUTTERFLY, CAN, DRUM, EASEL, FISH, GIFT_SPRITES, NOTE, STAR, SUN } from '../display/sprites';
import { MAX_SKILL, type Hobby } from '../hobby';
import { t } from '../i18n';
import { FRIEND_HAPPY } from '../sim/config';
import { cheer, type Pet } from '../sim/pet';
import type { App } from './app';
import type { Scene } from './scenes';

/** How long a pet stays at it before starting over. */
export const HOBBY_MS = 3500;

/** What it looks like when a pet does what it loves: the better it is, the more comes of it. */
export function drawHobby(s: Screen, pet: Pet, hobby: Hobby, skill: number, x: number, floor: number, time: number): void {
  const since = time % HOBBY_MS;
  const beat = Math.floor(since / 180);
  const pose = { mood: 'happy' as const, look: 1, scale: 2 };
  switch (hobby) {
    case 'music': {
      drawPet(s, pet, x, floor - (beat % 2), pose);
      const left = x + 14;
      s.sprite(DRUM, left, floor - DRUM.length);
      // The sticks take turns.
      for (const [i, sx] of [[0, left + 2], [1, left + 12]] as const) {
        const up = beat % 2 === i ? 0 : 5;
        for (let j = 0; j < 7; j++) s.set(sx + (i ? -j : j) * 0.6, floor - DRUM.length - 1 - up - j * 0.8);
      }
      for (let i = 0; i < skill; i++) s.sprite(NOTE, left + 2 + i * 9 + Math.sin(since / 200 + i) * 2, floor - 26 - ((since / 55 + i * 9) % 18));
      return;
    }
    case 'football': {
      // Keeps the ball up, higher and higher with practice.
      const kick = (since % 700) / 700;
      const height = 12 + skill * 6;
      drawPet(s, pet, x, floor - (kick < 0.2 ? 2 : 0), pose);
      const ball = GIFT_SPRITES.ball;
      s.sprite(ball, x + 13, floor - ball.length - Math.sin(kick * Math.PI) * height);
      return;
    }
    case 'painting': {
      drawPet(s, pet, x, floor, { ...pose, mood: 'neutral' });
      const left = x + 20;
      const top = floor - EASEL.length;
      s.sprite(EASEL, left, top);
      // The picture appears stroke by stroke. What's in it depends on how good the painter is.
      const done = Math.min(1, since / (HOBBY_MS - 700));
      const strokes: [number, number][] = skill === 1
        ? Array.from({ length: 14 }, (_, i) => [2 + (i % 9), 5 + Math.round(Math.sin(i * 1.7) * 2)])
        : [...Array.from({ length: 9 }, (_, i): [number, number] => [2 + i, 8 - Math.round(Math.sin((i / 8) * Math.PI) * 3)]), ...([[3, 3], [4, 3], [3, 4], [4, 4]] as [number, number][]),
            ...(skill > 2 ? ([[8, 3], [9, 3], [7, 4], [10, 4], [2, 9], [4, 9], [6, 9], [8, 9]] as [number, number][]) : [])];
      const shown = Math.floor(strokes.length * done);
      for (const [px, py] of strokes.slice(0, shown)) s.set(left + px, top + py);
      const [bx, by] = done < 1 ? strokes[Math.max(0, shown - 1)]! : [-3, 8];
      for (let i = 0; i < 6; i++) s.set(left + bx - i, top + by + 1 + i * 0.7);
      return;
    }
    case 'gardening': {
      drawPet(s, pet, x, floor, pose);
      const pouring = since < 2200;
      const left = x + 13;
      const top = floor - 24 + (pouring ? Math.sin(since / 150) : 0);
      // The spout is on the far side.
      CAN.forEach((row, y) => [...row].forEach((c, i) => { if (c === '#') s.set(left + (row.length - 1 - i) + (pouring ? y * -0.3 : 0), top + y + (pouring ? (row.length - 1 - i) * 0.3 : 0)); }));
      if (pouring) for (let i = 0; i < 5; i++) s.set(left + 11 + (i % 3) * 2, top + 7 + ((since / 40 + i * 4) % 14));
      const grown = Math.min(1, since / 2200);
      const flower = GIFT_SPRITES.flower;
      const count = Math.min(2, skill);
      for (let i = 0; i < count; i++) {
        const rows = Math.max(2, Math.round(flower.length * grown));
        s.sprite(grown < 1 ? flower.slice(flower.length - rows) : flower, x + 22 + i * 11, floor - rows);
      }
      if (skill >= MAX_SKILL && !pouring) s.sprite(BUTTERFLY[beat % 2]!, x + 28 + Math.sin(since / 200) * 5, floor - 22);
      return;
    }
    case 'fishing': {
      const pulled = since > 2300;
      drawPet(s, pet, x, floor, { ...pose, mood: pulled ? 'happy' : 'neutral' });
      const tip = floor - (pulled ? 32 : 24);
      for (let i = 0; i <= 20; i++) s.set(x + 11 + i, floor - 12 - ((floor - 12 - tip) * i) / 20 - Math.sin((i / 20) * Math.PI) * 2);
      // A hole with water in it.
      s.rect(x + 23, floor, 18, 3, false);
      for (let i = 0; i < 18; i++) if ((i + beat) % 6 < 4) s.set(x + 23 + i, floor + 1);
      const end = pulled ? tip + 8 : floor;
      for (let row = tip; row < end; row++) s.set(x + 31, row);
      if (pulled) for (let i = 0; i < Math.min(2, skill); i++) s.sprite(FISH, x + 26, end + i * 7 + Math.sin(since / 60) * 0.8);
      if (skill >= MAX_SKILL && pulled) s.sprite(STAR, x + 40, tip);
    }
  }
}

/** The pet has taken something up, or got better at it. */
export class SkillScene implements Scene {
  private time = 0;
  private readonly hobby: Hobby;
  private readonly skill: number;

  constructor(private readonly app: App, after: Pet) {
    this.hobby = after.hobby!;
    this.skill = after.skill;
    app.setPet(cheer(after, FRIEND_HAPPY));
    app.beep('fanfare');
    // Relatives see it too.
    if (after.skill === 1) app.tellFamily();
  }

  press(): void {
    if (this.time > 1000) this.app.home();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  private get lines(): [string, string] {
    const words = t().hobby;
    return [this.skill === 1 ? words.fresh : words.better, `${words.names[this.hobby]}: ${words.levels[this.skill - 1]}`];
  }

  draw(s: Screen): void {
    const [title, what] = this.lines;
    s.centered(title, 4);
    s.centered(what, 13);
    const floor = 79;
    s.rect(0, floor, WIDTH, 1);
    if (this.hobby === 'gardening') s.sprite(SUN, 78, 22);
    drawHobby(s, this.app.pet, this.hobby, this.skill, 28, floor, this.time);
    if (this.time > 1000) s.centered(t().keys.any, 88);
  }

  describe(): string {
    return this.lines.join(' ');
  }
}
