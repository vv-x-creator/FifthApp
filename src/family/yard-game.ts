import type { App } from '../app/app';
import type { Scene } from '../app/scenes';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { HEART } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { VISIT_HAPPY } from '../sim/config';
import { cheer, type Pet } from '../sim/pet';
import type { FamilyClient } from './client';
import { guestPet } from './guest';
import type { Member } from './protocol';

const FLOOR = 60;
const SPOTS = [17, 48, 79];
const ROUNDS = 10;
const TO_WIN = 6;
const END_MS = 900;

export const isSnowy = (now: number): boolean => { const month = new Date(now).getMonth(); return month === 11 || month <= 1; };

/** The other pet peeks out from one of three places, and the button for that place finds it, or hits it with a snowball. */
export class HideScene implements Scene {
  readonly busy = true;
  private readonly guest: Pet;
  private readonly snow: boolean;
  private time = 0;
  private round = 0;
  private hits = 0;
  private spot = 1;
  /** Time to go until it shows itself, and then until it's gone. */
  private wait = 1200;
  private shown = 0;
  /** How the last round went, for a moment. */
  private last: { hit: boolean; spot: number; ms: number } | null = null;
  private over = 0;

  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly member: Member, private readonly back: () => void, private readonly rng: () => number = Math.random) {
    this.guest = guestPet(member);
    this.snow = isSnowy(app.now());
  }

  private get done(): boolean {
    return this.round >= ROUNDS;
  }

  press(button: Button): void {
    const { app } = this;
    if (this.done) {
      if (this.over < END_MS) return;
      app.beep('click');
      return this.back();
    }
    if (this.shown <= 0) return; // too early does no harm
    const spot = 'ABC'.indexOf(button);
    const hit = spot === this.spot;
    if (hit) this.hits++;
    app.beep(hit ? 'good' : 'bad');
    this.next({ hit, spot, ms: 700 });
  }

  private next(last: { hit: boolean; spot: number; ms: number }): void {
    this.last = last;
    this.shown = 0;
    this.round++;
    // Never twice in a row from the same place.
    this.spot = (this.spot + 1 + Math.floor(this.rng() * 2)) % 3;
    this.wait = 800 + this.rng() * 900;
    if (this.done) this.finish();
  }

  private finish(): void {
    const { app, family, member } = this;
    app.beep(this.hits >= TO_WIN ? 'fanfare' : 'confirm');
    // Playing together is a joy once a day, like on a visit, and the other one hears of it.
    if (!family.canVisit(member, 'play') || !family.relatives.some((m) => m.id === member.id)) return;
    family.visit(member, 'play');
    app.setPet(cheer(app.pet, VISIT_HAPPY));
  }

  tick(ms: number): void {
    this.time += ms;
    if (this.last && (this.last.ms -= ms) <= 0) this.last = null;
    if (this.done) {
      this.over += ms;
      return;
    }
    if (this.shown > 0) {
      if ((this.shown -= ms) <= 0) this.next({ hit: false, spot: this.spot, ms: 500 });
    } else if ((this.wait -= ms) <= 0) {
      this.shown = 1250 - this.round * 60;
      this.app.beep('click');
    }
  }

  private hideout(s: Screen, x: number): void {
    if (this.snow) {
      // A wall of snow blocks.
      for (let row = 0; row < 2; row++) for (let i = 0; i < 3; i++) s.frame(x - 12 + i * 8 - (row ? 0 : 1), FLOOR - 12 + row * 6, 9, 7);
      return;
    }
    for (let j = 0; j < 13; j++) { const w = [4, 7, 9, 10, 11, 12, 12, 12, 13, 13, 12, 12, 11][j]!; s.rect(x - w, FLOOR - 13 + j, w * 2, 1, false); s.set(x - w, FLOOR - 13 + j); s.set(x + w - 1, FLOOR - 13 + j); }
    s.rect(x - 4, FLOOR - 14, 8, 1);
    for (const [dx, up] of [[-7, 6], [-2, 9], [4, 5], [7, 8], [0, 3]] as const) s.rect(x + dx, FLOOR - up, 2, 1);
  }

  draw(s: Screen): void {
    const { app, last, time, done } = this;
    s.centered(this.title, 3);
    s.rect(0, FLOOR, WIDTH, 1);
    const hit = last?.hit ? last.spot : -1;
    const at = hit >= 0 ? hit : this.shown > 0 ? this.spot : -1;
    if (at >= 0 && !done) {
      const up = hit >= 0 ? 15 : Math.min(1, (1250 - this.round * 60 - this.shown) / 120, this.shown / 120) * 13;
      drawPet(s, this.guest, SPOTS[at]!, FLOOR - Math.max(0, up), { mood: hit >= 0 ? 'happy' : 'neutral' });
    }
    SPOTS.forEach((x, i) => { this.hideout(s, x); s.text('ABC'[i]!, x - 1, FLOOR + 4); });
    if (last && this.snow) {
      const x = SPOTS[last.spot]!;
      for (let i = 0; i < 8; i++) { const r = (700 - last.ms) / 45; if (last.hit) s.rect(x + Math.cos(i * 0.8) * r, FLOOR - 26 + Math.sin(i * 0.8) * r, 2, 2); }
    } else if (hit >= 0) s.sprite(HEART, SPOTS[hit]! - 2, FLOOR - 40);
    if (done) {
      s.rect(8, 18, 80, 30, false);
      s.centered(this.hits >= TO_WIN ? t().result.win : t().hide.close, 24, this.hits >= TO_WIN ? 2 : 1);
      s.centered(t().hide.found(this.hits, ROUNDS), 40);
    }
    const glad = last?.hit || (done && this.hits >= TO_WIN);
    drawPet(s, app.pet, 48 + (glad ? Math.sin(time / 90) * 3 : 0), 87, { ...(glad && { mood: 'happy' as const }) });
    if (done && this.over >= END_MS) { s.rect(0, 87, WIDTH, 9, false); s.centered(t().keys.any, 89); }
  }

  private get title(): string {
    const words = t().hide;
    return `${this.snow ? words.snow : words.title} ${this.hits}/${ROUNDS}`;
  }

  describe(): string {
    const where = this.done ? t().hide.found(this.hits, ROUNDS) : this.shown > 0 ? 'ABC'[this.spot] : '';
    return `${this.title}. ${where}`;
  }
}
