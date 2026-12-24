import { drawFall } from '../display/weather';
import { PRESENT, type Moment } from '../display/moments';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { BALLOON, BIG_STAR, BOX, EASTER_EGG, HEART, LID, MUG, SAD, SHELF_SPRITES, SUN, THUMB } from '../display/sprites';
import { drawTrick, TRICK_MS } from '../display/tricks';
import { TRICKS } from '../family/protocol';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { isAlive, newEgg, type Pet } from '../sim/pet';
import type { App } from './app';
import { drawPlant } from './patch';
import { Cues } from './interlude';
import { LATEST_NEWS, WHATS_NEW, type Feature } from './releases';
import type { Scene } from './scenes';
import { drawCandleCake } from './surprises';
import { unwrapCues } from './unwrap';

const FLOOR = 46;
const STAR_FLOOR = 48;
const WIPE_MS = 350;
const FRIEND: Pet = { ...newEgg(0, 0), stage: 'adult', form: 'round', happy: 80 };
const HERO: Pet = { ...FRIEND, form: 'good' };

/** A present that holds everything new in the game, a page for each thing. */
export class WhatsNewScene implements Scene {
  /** Nothing else should happen until this has been read. */
  readonly busy = true;
  /** The present is page -1. */
  private page = -1;
  private time = 0;
  private readonly cues = new Cues(unwrapCues(0));
  private readonly pages: readonly Feature[];

  /** With everything the player has missed, or all there is when asked for in the settings. */
  constructor(private readonly app: App, private readonly done: () => void, since = 0) {
    this.pages = WHATS_NEW.filter(({ id }) => id > since).sort((a, b) => b.id - a.id).flatMap(({ features }) => features);
  }

  private get wrapped(): boolean {
    return this.page < 0 && this.time < PRESENT.end;
  }

  get moment(): Moment | undefined {
    if (!this.wrapped || !this.app.bigMoments) return undefined;
    return { kind: 'present', time: this.time, item: BIG_STAR, to: { x: 47.5, y: STAR_FLOOR, scale: 2 }, title: t().whatsNew.title, words: t().whatsNew.many(this.pages.length) };
  }

  press(button: Button): void {
    const { app } = this;
    if (this.wrapped) {
      // Leftover taps shouldn't skip the opening.
      if (this.time > 800) this.time = PRESENT.end;
      return;
    }
    if (button === 'A' && this.page <= 0) return;
    const last = this.page === this.pages.length - 1;
    if (button === 'C' || (button === 'B' && last)) {
      app.beep(last ? 'good' : 'click');
      app.update({ caughtUp: LATEST_NEWS });
      return this.done();
    }
    app.beep('click');
    this.page += button === 'A' ? -1 : 1;
    this.time = 0;
  }

  tick(ms: number): void {
    this.time += ms;
    if (this.wrapped) this.cues.reach(this.time, this.app.beep);
  }

  private get keys(): string {
    const { keys } = t().whatsNew;
    return this.page < 0 ? keys.first : this.page === this.pages.length - 1 ? (this.page ? keys.last : keys.only) : this.page ? keys.middle : keys.first;
  }

  draw(s: Screen): void {
    if (this.page < 0) return this.drawPresent(s);
    const { title, lines, where } = t().whatsNew.pages[this.pages[this.page]!];
    this.picture(s, this.pages[this.page]!);
    // Each picture is wiped in from the left.
    const shown = Math.min(1, this.time / WIPE_MS) * WIDTH;
    if (shown < WIDTH) {
      s.rect(shown, 12, WIDTH - shown, FLOOR - 11, false);
      s.rect(shown, 12, 2, FLOOR - 11);
    }
    s.rect(0, 0, WIDTH, 12, false);
    s.centered(title, 4);
    s.invert(0, 0, WIDTH, 11);
    lines.forEach((line, i) => s.centered(line, 51 + i * 8));
    s.centered(where, 76);
    const { length } = this.pages;
    const left = Math.round((WIDTH - length * 5 + 2) / 2);
    for (let i = 0; i < length; i++) s.rect(left + i * 5, 84, i === this.page ? 4 : 2, 1);
    s.centered(this.keys, 88);
  }

  private drawPresent(s: Screen): void {
    const { time } = this;
    if (this.moment) return; // the page has the whole show
    const words = t().whatsNew;
    if (this.wrapped) {
      // For those who want less motion: a small present on the pixel screen, that simply opens.
      const [x, open] = [Math.round(48 - BOX[0]!.length / 2), time > PRESENT.open];
      s.sprite(BOX, x, 56 - BOX.length);
      if (open) s.sprite(LID, Math.round(48 - LID[0]!.length / 2), 26);
      return s.centered(words.title, 5);
    }
    const since = time - PRESENT.end;
    s.centered(words.title, 5);
    s.centered(words.many(this.pages.length), 14);
    s.sprite(BIG_STAR, 37, STAR_FLOOR - BIG_STAR.length * 2, 2);
    for (let i = 0; i < 8; i++) {
      const [angle, far] = [(i / 8) * Math.PI * 2 + since / 1800, 17 + Math.sin(since / 250) * 2];
      s.rect(48 + Math.cos(angle) * far * 1.4, 37 + Math.sin(angle) * far * 0.8, 2, 2);
    }
    const hop = (n: number) => Math.abs(Math.sin(since / 200 + n)) * 5;
    drawPet(s, this.hero, 28, 82 - hop(0), { mood: 'happy', look: 1 });
    drawPet(s, FRIEND, 68, 82 - hop(1.5), { mood: 'happy', look: -1 });
    s.centered(this.keys, 88);
  }

  /** The player's own pet shows what's new, if it can. */
  private get hero(): Pet {
    const { pet } = this.app;
    return isAlive(pet) && pet.stage !== 'egg' ? pet : HERO;
  }

  private picture(s: Screen, feature: Feature): void {
    const { time, hero } = this;
    const hop = (n: number, high = 4) => Math.abs(Math.sin(time / 200 + n)) * high;
    const happy = { mood: 'happy' as const };
    switch (feature) {
      case 'wall': {
        // Types a greeting, and gets a heart for it.
        const { hello } = t().whatsNew;
        const typed = hello.slice(0, Math.floor(Math.max(0, time - 500) / 130));
        const width = hello.length * 4 + 7;
        s.frame(32, 14, width, 13);
        for (let i = 0; i < 4; i++) s.rect(34 - i, 26 + i, 4 - i, 1);
        s.text(typed, 36, 18);
        if (typed.length < hello.length && Math.floor(time / 250) % 2) s.rect(36 + typed.length * 4, 18, 1, 5);
        drawPet(s, hero, 20, FLOOR - (typed.length < hello.length ? 0 : hop(0)), { ...happy, look: 1 });
        drawPet(s, FRIEND, 76, FLOOR, { ...happy, look: -1 });
        if (typed.length === hello.length) s.sprite(HEART, 56, 34 - (time / 110) % 6);
        break;
      }
      case 'drawing': {
        // Draws a face, one stroke after another.
        s.frame(32, 13, 32, 32);
        const steps = Math.floor(time / 45);
        const strokes: [number, number][] = [];
        for (let i = 0; i <= 40; i++) strokes.push([48 + Math.sin((i / 40) * Math.PI * 2) * 12, 29 - Math.cos((i / 40) * Math.PI * 2) * 12]);
        strokes.push([43, 25], [43, 26], [53, 25], [53, 26]);
        for (let i = 0; i <= 12; i++) strokes.push([42 + i, 32 + Math.sin((i / 12) * Math.PI) * 3]);
        strokes.slice(0, steps).forEach(([x, y]) => s.rect(x, y, 2, 2));
        const [x, y] = strokes[Math.min(steps, strokes.length - 1)]!;
        if (steps < strokes.length) for (let i = 0; i < 7; i++) s.rect(x + 1 + i, y - i, 2, 1);
        drawPet(s, hero, 16, FLOOR - (steps < strokes.length ? 0 : hop(0)), { ...happy, look: 1 });
        drawPet(s, FRIEND, 80, FLOOR - (steps < strokes.length ? 0 : hop(1.5)), { ...happy, look: -1 });
        break;
      }
      case 'year': {
        // Pictures of the year drop onto a pile, around a pet that remembers them all.
        const at = time % 6000;
        ([[4, 15], [72, 14], [10, 27], [66, 27]] as const).forEach(([x, y], i) => {
          const fall = Math.min(1, Math.max(0, (at - i * 500) / 400));
          const top = y - (1 - fall) * 40;
          s.frame(x, top, 20, 17);
          s.sprite([HEART, SUN, SHELF_SPRITES.teddy, BIG_STAR][i]!, x + 10 - [HEART, SUN, SHELF_SPRITES.teddy, BIG_STAR][i]![0]!.length / 2, top + 8.5 - [HEART, SUN, SHELF_SPRITES.teddy, BIG_STAR][i]!.length / 2);
        });
        drawPet(s, hero, 48, FLOOR - (at > 2000 ? hop(0) : 0), { ...happy, scale: 1 });
        break;
      }
      case 'contest': {
        // Two drawings, and hearts that rise to the better one.
        for (const [x, sprite] of [[26, SAD], [58, THUMB]] as const) {
          s.frame(x, 15, 22, 22);
          s.sprite(sprite, x + 11 - sprite[0]!.length / 2, 26 - sprite.length / 2);
        }
        const many = Math.min(3, Math.floor(time / 800));
        for (let i = 0; i < many; i++) s.sprite(HEART, 55 + i * 10, 38);
        if (many === 3) s.frame(56, 13, 26, 26), s.frame(58, 15, 22, 22), s.sprite(THUMB, 69 - THUMB[0]!.length / 2, 26 - THUMB.length / 2);
        drawPet(s, hero, 12, FLOOR - (many === 3 ? hop(0) : 0), { ...happy, look: 1 });
        break;
      }
      case 'birthday':
        drawPet(s, FRIEND, 14, FLOOR - hop(1.5), { ...happy, look: 1 });
        drawPet(s, hero, 82, FLOOR - hop(0), { ...happy, look: -1 });
        drawCandleCake(s, 38, FLOOR, time, -1);
        for (const [x, i] of [[30, 0], [62, 1]] as const) s.sprite(BALLOON, x, 14 + Math.sin(time / 400 + i * 2) * 2);
        break;
      case 'tricks': {
        const trick = TRICKS[Math.floor(time / (TRICK_MS + 300)) % TRICKS.length]!;
        drawTrick(s, { ...hero, worn: [] }, trick, 32, FLOOR, time % (TRICK_MS + 300), 1, undefined, 1);
        drawPet(s, FRIEND, 76, FLOOR - hop(0), { ...happy, look: -1 });
        break;
      }
      case 'story': {
        // A book that writes itself, while the two take turns.
        const at = time % 5200;
        const turn = at < 2600;
        s.frame(29, 14, 38, 27);
        s.rect(48, 14, 1, 27);
        for (let i = 0; i < 4; i++) s.rect(33, 18 + i * 5, Math.min(12, Math.max(0, at / 45 - i * 13)), 1);
        const [sx, sy] = [52, 21];
        const suns = Math.max(0, at - 2600) / 160;
        SUN.slice(0, Math.ceil(suns)).forEach((row, j) => [...row].forEach((c, i) => { if (c === '#') s.set(sx + i, sy + j); }));
        drawPet(s, hero, 15, FLOOR - (turn ? hop(0) : 0), { ...happy, look: 1 });
        drawPet(s, FRIEND, 82, FLOOR - (turn ? 0 : hop(1.5)), { ...happy, look: -1 });
        break;
      }
      case 'circus': {
        // One after another in the ring, under a striped roof.
        for (let x = 6; x < WIDTH - 6; x += 12) for (let j = 0; j < 5; j++) s.rect(x + j, 12 + j, 12 - j * 2, 1, (x - 6) % 24 === 0 || j === 0);
        const mine = Math.floor(time / (TRICK_MS + 300)) % 2 === 0;
        drawTrick(s, { ...(mine ? hero : FRIEND), worn: [] }, mine ? 'flip' : 'juggle', 48, FLOOR, time % (TRICK_MS + 300), 1, undefined, 1);
        for (const [x, i] of [[14, 0], [82, 1]] as const) s.sprite(HEART, x - 3, 38 - ((time / 90 + i * 9) % 18));
        break;
      }
      case 'book': {
        // The pages come one by one, and make a sheet.
        const pages = [HEART, SUN, SHELF_SPRITES.teddy, BIG_STAR, THUMB, MUG];
        pages.slice(0, Math.floor((time % 6000) / 500)).forEach((sprite, i) => {
          const [x, y] = [23 + (i % 3) * 17, 13 + Math.floor(i / 3) * 16];
          s.frame(x, y, 16, 15);
          s.sprite(sprite, x + 8 - sprite[0]!.length / 2, y + 7.5 - sprite.length / 2);
        });
        drawPet(s, hero, 12, FLOOR - hop(0), { ...happy, look: 1 });
        drawPet(s, FRIEND, 86, FLOOR - hop(1.5), { ...happy, look: -1 });
        break;
      }
      case 'spring': {
        const grown = Math.min(1, (time % 6000) / 3500);
        drawPlant(s, 'sunflower', grown, 32, FLOOR, time, Date.UTC(2026, 6, 1));
        drawPlant(s, 'strawberry', grown, 52, FLOOR, time, Date.UTC(2026, 6, 1));
        s.sprite(EASTER_EGG, 66, FLOOR - EASTER_EGG.length);
        if (grown < 1) for (let i = 0; i < 9; i++) s.rect(26 + ((i * 13) % 34), 13 + ((time / 15 + i * 7) % 26), 1, 3);
        drawPet(s, hero, 14, FLOOR - (grown < 1 ? 0 : hop(0)), { ...happy, look: 1 });
        drawPet(s, FRIEND, 84, FLOOR - hop(1.5), { ...happy, look: -1 });
        break;
      }
      case 'visits': {
        // Coffee for two, and then a present goes from one to the other.
        const at = time % 4400;
        drawPet(s, hero, 20, FLOOR - (at > 3400 ? hop(0) : 0), { ...happy, look: 1 });
        drawPet(s, FRIEND, 76, FLOOR - (at > 3400 ? hop(1.5) : 0), { ...happy, look: -1 });
        if (at < 2000) {
          const up = at % 1000 > 500 ? 3 : 0;
          s.sprite(MUG, 33, 34 - up);
          s.sprite(MUG, 54, 34 - up);
        } else {
          const way = Math.min(1, (at - 2000) / 1200);
          s.sprite(SHELF_SPRITES.teddy, 56 - way * 24, 32 - Math.sin(way * Math.PI) * 12);
        }
        break;
      }
      case 'quick': {
        // B goes down, and the menu slides in.
        const at = time % 4000;
        const down = at < 400 ? 1 : 0;
        for (let j = -8; j <= 8; j++) { const w = Math.round(Math.sqrt(72 - j * j)); s.rect(20 - w, 30 + down + j, w * 2 + 1, 1); if (!down && Math.abs(j) < 8) s.rect(20 - w + 1, 30 + j, w * 2 - 1, 1, false); }
        s.text('B', 19, 28 + down);
        if (down) { s.rect(19, 29, 3, 5, false); s.text('B', 19, 29); s.invert(19, 29, 3, 5); }
        const { feed, play } = t().quick;
        const chosen = at < 1400 ? 0 : at < 2400 ? 1 : 2;
        [feed, play, t().wall.title].forEach((label, i) => {
          const x = 40 + Math.max(0, 60 - Math.max(0, at - 300 - i * 120) / 5);
          s.text(label, x, 17 + i * 10);
          if (i === chosen && x === 40) s.invert(37, 15 + i * 10, WIDTH - 40, 9);
        });
        break;
      }
      case 'weather': {
        const kind = (['snow', 'rain', 'sun'] as const)[Math.floor(time / 2200) % 3]!;
        if (kind === 'sun') s.sprite(SUN, 76, 14);
        else drawFall(s, kind, time, 4, WIDTH - 4, 13, FLOOR);
        drawPet(s, hero, 48, FLOOR - hop(0), happy);
        break;
      }
    }
    s.rect(6, FLOOR, WIDTH - 12, 1);
  }

  describe(): string {
    const words = t().whatsNew;
    if (this.page < 0) return `${words.title} ${words.many(this.pages.length)}. ${this.keys}`;
    const { title, lines, where } = words.pages[this.pages[this.page]!];
    return `${title}. ${lines.join(' ')} ${where}. ${this.keys}`;
  }
}
