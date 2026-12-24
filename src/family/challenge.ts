import type { App } from '../app/app';
import { BigMoment } from '../app/interlude';
import { drawAbsence, type Scene } from '../app/scenes';
import { TRIUMPH, type Moment } from '../display/moments';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { FLAG } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { CHALLENGE_HAPPY } from '../sim/config';
import { cheer, isAlive, type Pet } from '../sim/pet';
import type { FamilyClient } from './client';
import { guestPet } from './guest';
import { weekEnd } from './protocol';

const DAY = 86_400_000;
const TRACK = { from: 14, to: 78, floor: 56 };
const ROWS = 5;

/** This week's shared goal: how far the family is, and who has won how much. */
export class ChallengeScene implements Scene {
  private time = 0;
  private listing = false;

  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly back: () => void) {}

  press(button: Button): void {
    this.app.beep('click');
    if (button === 'C') return this.back();
    this.listing = !this.listing;
  }

  tick(ms: number): void {
    this.time += ms;
  }

  private get daysLeft(): number {
    const { week } = this.family.view!;
    return Math.max(1, Math.ceil((weekEnd(week) - this.app.now()) / DAY));
  }

  draw(s: Screen): void {
    const words = t().challenge;
    const { challenge } = this.family;
    s.centered(words.title, 5);
    if (!challenge) return s.centered(t().family.offline, 46); // a new week, not heard of yet
    const { goal, total, rows, done } = challenge;
    if (this.listing) {
      s.rect(4, 14, WIDTH - 8, 1);
      const mine = rows.findIndex((row) => row.mine);
      const shown = mine >= ROWS ? [...rows.slice(0, ROWS - 1), rows[mine]!] : rows.slice(0, ROWS);
      shown.forEach((row, i) => {
        const y = 22 + i * 12;
        const count = String(row.count);
        s.text(row.nick, 10, y);
        s.text(count, 88 - count.length * 4, y);
        if (row.mine) s.invert(5, y - 3, WIDTH - 10, 11);
      });
      return s.centered(words.keys.list, 87);
    }
    s.centered(words.goal(goal), 15);
    const part = Math.min(1, total / goal);
    // The pet walks to where the family has got to, and then on the spot.
    const reached = part * Math.min(1, this.time / 1200);
    const x = TRACK.from + reached * (TRACK.to - TRACK.from);
    s.rect(4, TRACK.floor, WIDTH - 8, 1);
    s.sprite(FLAG, TRACK.to + 5, TRACK.floor - FLAG.length);
    const { pet } = this.app;
    drawPet(s, pet, x, TRACK.floor - (Math.floor(this.time / 220) % 2) * (done ? 3 : 1), { mood: 'happy', look: done ? 0 : 1 });
    s.frame(4, 60, WIDTH - 8, 6);
    s.rect(5, 61, Math.round((WIDTH - 10) * reached), 4);
    s.centered(`${total}/${goal}`, 69);
    s.centered(this.note, 78);
    s.centered(words.keys.track, 88);
  }

  /** What's left to do and what for, taking turns. */
  private get note(): string {
    const words = t().challenge;
    if (this.family.challenge?.done) return words.done;
    return this.app.save.wonWeeks.length < 8 && Math.floor(this.time / 2500) % 2 ? words.prize : words.left(this.daysLeft);
  }

  describe(): string {
    const { challenge } = this.family;
    const words = t().challenge;
    if (!challenge) return `${words.title}: ${t().family.offline}`;
    if (this.listing) return `${words.title}: ${challenge.rows.map((row) => `${row.nick} ${row.count}`).join(', ')}`;
    return `${words.title}: ${words.goal(challenge.goal)}, ${challenge.total}/${challenge.goal}. ${challenge.done ? words.done : words.left(this.daysLeft)}`;
  }
}

/** The family has reached its goal, and everyone's pet comes to celebrate. */
export class TriumphScene extends BigMoment {
  private readonly guests: Pet[];

  constructor(app: App, family: FamilyClient, week: number) {
    super(app, TRIUMPH.end, [
      [0, 'burst'], [TRIUMPH.up, 'grow'], [TRIUMPH.words, 'fanfare'], [TRIUMPH.landed, 'land'],
    ], () => app.home());
    // Noted at once, so that it's celebrated only once.
    app.update({ wonWeeks: [...app.save.wonWeeks, week], pet: cheer(app.pet, CHALLENGE_HAPPY) });
    this.guests = family.relatives.map(guestPet).filter((pet) => pet.stage !== 'egg' && isAlive(pet)).slice(0, 8);
    app.photograph('triumph', this.guests);
  }

  get moment(): Moment {
    const { title, together } = t().triumph;
    return { kind: 'triumph', time: this.time, pet: this.app.pet, guests: this.guests, title, words: together };
  }

  draw(s: Screen): void {
    const { time } = this;
    if (this.app.bigMoments && time < TRIUMPH.landed) return drawAbsence(s, time);
    s.centered(t().triumph.title, 8);
    s.centered(t().triumph.together, 18);
    s.rect(0, 79, WIDTH, 1);
    const hop = (i: number) => Math.abs(Math.sin(time / 170 + i * 1.1)) * 6;
    if (this.guests[0]) drawPet(s, this.guests[0], 16, 79 - hop(1), { mood: 'happy', look: 1 });
    if (this.guests[1]) drawPet(s, this.guests[1], 80, 79 - hop(2), { mood: 'happy', look: -1 });
    drawPet(s, this.app.pet, 48, 79 - hop(0), { mood: 'happy', scale: 2 });
  }

  describe(): string {
    return `${t().triumph.title} ${t().triumph.together}`;
  }
}
