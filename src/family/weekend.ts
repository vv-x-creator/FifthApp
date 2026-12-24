import type { App } from '../app/app';
import type { Scene } from '../app/scenes';
import { drawBuild } from '../display/builds';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { BUILT_COINS, BUILT_HAPPY } from '../sim/config';
import { cheer, isAlive, type Pet } from '../sim/pet';
import type { FamilyClient } from './client';
import { guestPet } from './guest';
import { weekEnd, weekendOf, weekOf, type WeekendKind } from './protocol';

const FLOOR = 74;
const DAY = 86_400_000;
const ROWS = 5;

/** The next weekend the family builds something, this one included. */
function coming(now: number): { kind: WeekendKind; saturday: Date } {
  let week = weekOf(now);
  while (!weekendOf(week)) week++;
  return { kind: weekendOf(week)!, saturday: new Date(weekEnd(week) - 1.5 * DAY) };
}

/** What the family is building this weekend, or will be the next time. */
export class WeekendScene implements Scene {
  private time = 0;
  private listing = false;

  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly back: () => void) {}

  press(button: Button): void {
    // Leftover taps shouldn't dismiss it, when it comes up by itself.
    if (this.time < 500) return;
    this.app.beep('click');
    if (button === 'C' || !this.family.weekend) return this.back();
    this.listing = !this.listing;
  }

  tick(ms: number): void {
    this.time += ms;
  }

  private get next(): string {
    const { saturday } = coming(this.app.now());
    return t().weekend.starts(`${saturday.getUTCDate()}.${saturday.getUTCMonth() + 1}.`);
  }

  draw(s: Screen): void {
    const words = t().weekend;
    const { weekend } = this.family;
    const { time } = this;
    s.centered(words.title, 3);
    if (weekend && this.listing) {
      s.rect(4, 11, WIDTH - 8, 1);
      const { rows } = weekend;
      const mine = rows.findIndex((row) => row.mine);
      const shown = mine >= ROWS ? [...rows.slice(0, ROWS - 1), rows[mine]!] : rows.slice(0, ROWS);
      shown.forEach((row, i) => {
        const y = 20 + i * 12;
        const count = String(row.count);
        s.text(row.nick, 10, y);
        s.text(count, 88 - count.length * 4, y);
        if (row.mine) s.invert(5, y - 3, WIDTH - 10, 11);
      });
      return s.centered(words.keys, 88);
    }
    const { kind } = weekend ?? coming(this.app.now());
    s.centered(words.names[kind], 11);
    s.rect(0, FLOOR, WIDTH, 1);
    // Before it begins, a first look at what's to come.
    const part = weekend ? Math.min(1, weekend.total / weekend.goal) * Math.min(1, time / 1200) : (time / 3000) % 1.5;
    drawBuild(s, kind, Math.min(1, part), time, 64, FLOOR);
    const { pet } = this.app;
    if (isAlive(pet)) drawPet(s, pet, 19, FLOOR - (Math.floor(time / 220) % 2) * (weekend?.done ? 3 : 1), { mood: 'happy', look: 1 });
    if (!weekend) {
      s.centered(this.next, 79);
      return s.centered(t().keys.back, 88);
    }
    s.centered(weekend.done ? words.done : Math.floor(time / 2800) % 2 ? words.how : words.progress(weekend.total, weekend.goal), 79);
    s.centered(words.keys, 88);
  }

  describe(): string {
    const words = t().weekend;
    const { weekend } = this.family;
    if (!weekend) return `${words.title}: ${words.names[coming(this.app.now()).kind]}. ${this.next}`;
    if (this.listing) return `${words.title}: ${weekend.rows.map((row) => `${row.nick} ${row.count}`).join(', ')}`;
    return `${words.title}: ${words.names[weekend.kind]}. ${weekend.done ? words.done : `${words.progress(weekend.total, weekend.goal)}. ${words.how}`}`;
  }
}

/** It's finished, and everyone gets the same thanks. */
export class BuiltScene implements Scene {
  private time = 0;
  private readonly kind: WeekendKind;
  private readonly guests: Pet[];

  constructor(private readonly app: App, family: FamilyClient, week: number) {
    this.kind = weekendOf(week)!;
    this.guests = family.relatives.map(guestPet).filter((pet) => pet.stage !== 'egg' && isAlive(pet)).slice(0, 2);
    const { weekends, coins } = app.save;
    // Noted at once, so that it's paid only once.
    app.update({ weekends: { ...weekends, won: [...weekends.won, week] }, coins: coins + BUILT_COINS, pet: cheer(app.pet, BUILT_HAPPY) });
    app.photograph('weekend', this.guests, this.kind);
    app.beep('fanfare');
  }

  press(): void {
    if (this.time > 1500) this.app.home();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  draw(s: Screen): void {
    const { time, guests, app } = this;
    const words = t().weekend;
    s.centered(words.built[this.kind], 3);
    s.centered(t().life.coins(BUILT_COINS), 11);
    s.rect(0, 80, WIDTH, 1);
    drawBuild(s, this.kind, 1, time, 58, 80);
    const hop = (i: number) => Math.abs(Math.sin(time / 170 + i * 1.1)) * 5;
    if (guests[0]) drawPet(s, guests[0], 86, 80 - hop(1), { mood: 'happy', look: -1 });
    drawPet(s, app.pet, 14, 80 - hop(0), { mood: 'happy', look: 1 });
    if (guests[1]) drawPet(s, guests[1], 30, 80 - hop(2), { mood: 'happy', look: 1 });
    s.centered(time > 1500 ? t().keys.any : words.thanks, 88);
  }

  describe(): string {
    return `${t().weekend.built[this.kind]} ${t().life.coins(BUILT_COINS)}`;
  }
}
