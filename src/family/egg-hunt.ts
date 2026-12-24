import type { App } from '../app/app';
import type { Scene } from '../app/scenes';
import { noise } from '../display/moments';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { EASTER_EGG, STAR } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { EGG_HAPPY, GOLDEN_COINS } from '../sim/config';
import { cheer } from '../sim/pet';
import type { FamilyClient } from './client';
import { EGGS_A_DAY, huntYear, yardDay } from './protocol';

const FLOOR = 62;
const SPOTS = [17, 48, 79];
const FOUND_MS = 1300;
const CHICK_MS = 900;
/** Eggs for each member that earn everyone a golden one. */
const EGGS_EACH = 10;
export const eggGoal = (members: number): number => Math.min(60, Math.max(1, members) * EGGS_EACH);

/** Five eggs a day are hidden in the yard at Easter, each in one of three places. Looking in the wrong one only wakes up a chick. */
export class EggHuntScene implements Scene {
  readonly busy = true;
  private time = 0;
  private since = 0;
  private found = 0;
  /** Which places of this round have been looked in. */
  private looked: number[] = [];
  private happening: { what: 'egg' | 'chick'; spot: number; ms: number } | null = null;
  private readonly day: number;
  private readonly year: number;
  private over = 0;
  private golden = false;

  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly back: () => void) {
    this.day = yardDay(app.now());
    this.year = huntYear(this.day) ?? 0;
    const { hunt } = app.save;
    this.found = hunt.day === this.day ? hunt.found : 0;
    // What was found on an earlier day may not have reached the family. Telling it twice does no harm.
    if (hunt.day !== this.day && hunt.found && huntYear(hunt.day) === this.year) void family.askYard({ eggs: { day: hunt.day, found: hunt.found } });
    else this.tellFound();
  }

  private tellFound(): void {
    void this.family.askYard(this.found ? { eggs: { day: this.day, found: this.found } } : {});
  }

  private get spot(): number {
    return Math.floor(noise(this.day * 7 + this.found * 31) * 3) % 3;
  }

  private get done(): boolean {
    return this.found >= EGGS_A_DAY && !this.happening;
  }

  private get total(): number {
    return this.family.eggs.reduce((sum, { count }) => sum + count, 0);
  }

  private get goal(): number {
    return eggGoal(this.family.members.length);
  }

  press(button: Button): void {
    const { app } = this;
    if (this.done) {
      if (this.over < 700) return;
      app.beep('click');
      return this.back();
    }
    if (this.happening) return;
    const spot = 'ABC'.indexOf(button);
    if (this.looked.includes(spot)) return;
    if (spot !== this.spot) {
      this.looked.push(spot);
      this.happening = { what: 'chick', spot, ms: CHICK_MS };
      return app.beep('click');
    }
    this.happening = { what: 'egg', spot, ms: FOUND_MS };
    app.beep('good');
    app.update({ hunt: { day: this.day, found: this.found + 1 }, pet: cheer(app.pet, EGG_HAPPY) });
  }

  tick(ms: number): void {
    this.time += ms;
    this.since += ms;
    if (this.happening) {
      if ((this.happening.ms -= ms) > 0) return;
      const { what } = this.happening;
      this.happening = null;
      this.since = 0;
      if (what === 'chick') return;
      this.found++;
      this.looked = [];
      if (this.found >= EGGS_A_DAY) this.app.beep('fanfare');
      this.tellFound();
      return;
    }
    if (!this.done) return;
    this.over += ms;
    const { app } = this;
    if (this.golden || !this.family.yardKnown || this.total < this.goal || app.save.spring.golden === this.year) return;
    this.golden = true;
    app.update({ spring: { ...app.save.spring, golden: this.year }, coins: app.save.coins + GOLDEN_COINS });
    app.beep('fanfare');
  }

  private hideout(s: Screen, x: number, shift: number): void {
    x += shift;
    switch ((this.day + this.found) % 3) {
      case 0: // a bush
        for (let j = 0; j < 13; j++) { const w = [4, 7, 9, 10, 11, 12, 12, 12, 13, 13, 12, 12, 11][j]!; s.rect(x - w, FLOOR - 13 + j, w * 2, 1, false); s.set(x - w, FLOOR - 13 + j); s.set(x + w - 1, FLOOR - 13 + j); }
        s.rect(x - 4, FLOOR - 14, 8, 1);
        for (const [dx, up] of [[-7, 6], [-2, 9], [4, 5], [7, 8], [0, 3]] as const) s.rect(x + dx, FLOOR - up, 2, 1);
        return;
      case 1: // a flowerpot with daffodils
        s.frame(x - 10, FLOOR - 9, 20, 4);
        for (let j = 0; j < 5; j++) { s.rect(x - 9 + (j >> 1), FLOOR - 5 + j, 18 - (j >> 1) * 2, 1, false); s.set(x - 9 + (j >> 1), FLOOR - 5 + j); s.set(x + 8 - (j >> 1), FLOOR - 5 + j); }
        for (const dx of [-6, 0, 6]) { const up = dx ? 15 : 18; s.rect(x + dx, FLOOR - up, 1, up - 9); s.rect(x + dx - 2, FLOOR - up - 2, 5, 3); s.rect(x + dx - 1, FLOOR - up - 3, 3, 5); s.set(x + dx, FLOOR - up - 1, false); }
        return;
      default: // a basket
        for (let i = 0; i <= 20; i++) s.set(x - 10 + i, FLOOR - 10 - Math.round(Math.sin((i / 20) * Math.PI) * 9));
        s.frame(x - 11, FLOOR - 10, 22, 10);
        for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) if ((i + j) % 2) s.rect(x - 9 + i * 2, FLOOR - 8 + j * 3, 2, 1);
    }
  }

  private chick(s: Screen, x: number, up: number): void {
    const y = FLOOR - 13 - up;
    s.rect(x - 4, y, 8, 7, false);
    s.rect(x - 3, y - 1, 6, 1); s.rect(x - 3, y + 7, 6, 1); s.rect(x - 4, y, 1, 7); s.rect(x + 3, y, 1, 7);
    s.set(x - 2, y + 2); s.set(x + 1, y + 2);
    s.rect(x - 1, y + 3, 2, 1);
    s.set(x, y - 3); s.set(x + 1, y - 2);
    const flap = Math.floor(this.time / 90) % 2;
    s.rect(x - 7, y + 3 - flap, 3, 1); s.rect(x + 4, y + 3 - flap, 3, 1);
  }

  draw(s: Screen): void {
    const words = t().hunt;
    const { app, time, happening } = this;
    s.centered(this.title, 3);
    if (this.done) {
      s.centered(words.done, 13);
      for (let i = 0; i < EGGS_A_DAY; i++) s.sprite(EASTER_EGG, 12 + i * 15, 23 - (Math.floor(time / 300 + i) % 2));
      if (this.family.yardKnown) {
        s.centered(words.together(this.total, this.goal), 39);
        s.frame(16, 47, 64, 5);
        s.rect(17, 48, Math.round(62 * Math.min(1, this.total / this.goal)), 3);
        if (this.golden) { s.centered(words.golden(GOLDEN_COINS), 57); for (const x of [22, 70]) s.sprite(STAR, x, 70 + (Math.floor(time / 300) % 2)); }
        else if (app.save.spring.golden === this.year) s.centered(words.all, 57);
      } else s.centered(this.family.offline ? t().family.offline : t().story.wait, 44);
      drawPet(s, app.pet, 48, 86 - Math.abs(Math.sin(time / 160)) * 4, { mood: 'happy' });
      if (this.over >= 700) { s.rect(0, 87, WIDTH, 9, false); s.centered(t().keys.any, 89); }
      return;
    }
    s.centered(happening ? (happening.what === 'egg' ? words.found : words.chick) : words.where, 12);
    s.rect(0, FLOOR, WIDTH, 1);
    if (happening?.what === 'egg') s.sprite(EASTER_EGG, SPOTS[happening.spot]! - 4, FLOOR - 13 - Math.min(1, (FOUND_MS - happening.ms) / 250) * 13);
    if (happening?.what === 'chick') this.chick(s, SPOTS[happening.spot]!, Math.sin(Math.min(1, (CHICK_MS - happening.ms) / CHICK_MS) * Math.PI) * 14);
    SPOTS.forEach((x, i) => {
      // Whoever looks closely sees something move.
      const hint = !happening && i === this.spot && this.since > 1800 && this.since % 2400 < 400 ? Math.round(Math.sin(time / 40)) : 0;
      this.hideout(s, x, hint);
      if (!this.looked.includes(i)) s.text('ABC'[i]!, x - 1, FLOOR + 4);
    });
    if (happening?.what === 'egg') for (const dx of [-12, 10]) s.sprite(STAR, SPOTS[happening.spot]! + dx, FLOOR - 28);
    const glad = happening?.what === 'egg';
    drawPet(s, app.pet, 48, 94 - (glad ? Math.abs(Math.sin(time / 90)) * 4 : 0), { ...(glad && { mood: 'happy' as const }), look: happening ? Math.sign(happening.spot - 1) : 0 });
  }

  private get title(): string {
    return `${t().hunt.title} ${this.found}/${EGGS_A_DAY}`;
  }

  describe(): string {
    const words = t().hunt;
    if (this.done) return `${this.title}. ${words.done}${this.family.yardKnown ? ` ${words.together(this.total, this.goal)}` : ''}${this.golden ? ` ${words.golden(GOLDEN_COINS)}` : ''}`;
    // The hint in words, for those who can't see it.
    const hint = !this.happening && this.since > 1800 ? ` ${'ABC'[this.spot]}` : '';
    return `${this.title}. ${this.happening ? (this.happening.what === 'egg' ? words.found : words.chick) : words.where}${hint}`;
  }
}
