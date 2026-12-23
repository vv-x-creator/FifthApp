import { LEAVE, RETURN, STAND, type Moment } from '../display/moments';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { PALM, SUITCASE, SUN } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { isAlive } from '../sim/pet';
import type { App } from './app';
import { Interlude } from './interlude';
import { openMore, type Scene } from './scenes';

const FLOOR = 79;
const WALK_MS = 2200;
const SURE_MS = 4000;

/** Explains what a holiday does before the pet leaves. */
export class HolidayHelpScene implements Scene {
  constructor(private readonly app: App, private readonly back: () => void) {}

  press(button: Button): void {
    const { app } = this;
    if (button === 'A') return;
    if (button === 'C') {
      app.beep('click');
      return this.back();
    }
    if (!isAlive(app.pet)) {
      app.say(t().refusals[app.pet.stage === 'egg' ? 'STILL AN EGG' : 'GONE']);
      return app.beep('refuse');
    }
    app.startHoliday();
    app.beep('good');
    app.go(new HolidayScene(app, true));
  }

  tick(): void {}

  draw(s: Screen): void {
    const { title, help, keys } = t().holiday;
    s.centered(title, 8);
    s.rect(4, 17, WIDTH - 8, 1);
    help.forEach((line, i) => s.centered(line, 26 + i * 11));
    s.centered(keys.help, 87);
  }

  describe(): string {
    return t().say.holidayHelp(t().holiday.help.join(' '));
  }
}

/** Takes the home screen's place while the pet is away. Nothing happens to it here. */
export class HolidayScene implements Scene {
  private time = 0;
  /** Time left to confirm coming home. */
  private sure = 0;

  constructor(private readonly app: App, private readonly leaving = false) {}

  private get onTheWay(): boolean {
    return this.leaving && this.time < (this.app.bigMoments ? LEAVE.end : WALK_MS);
  }

  get moment(): Moment | undefined {
    if (!this.onTheWay || !this.app.bigMoments) return undefined;
    return { kind: 'leave', time: this.time, pet: this.app.pet, words: t().holiday.leaving };
  }

  /** Arrived, and not about to leave. */
  get settled(): boolean {
    return !this.onTheWay && this.sure === 0;
  }

  press(button: Button): void {
    const { app } = this;
    if (this.onTheWay) return;
    if (button === 'B' && this.sure > 0) {
      app.endHoliday();
      app.beep('good');
      return app.go(new HomecomingScene(app));
    }
    app.beep('click');
    if (button === 'B') this.sure = SURE_MS;
    else if (this.sure > 0) this.sure = 0;
    else if (button === 'A') openMore(app, () => app.home());
  }

  tick(ms: number): void {
    this.time += ms;
    this.sure = Math.max(0, this.sure - ms);
  }

  draw(s: Screen): void {
    const { pet } = this.app;
    const { time } = this;
    const { title, keys } = t().holiday;
    s.rect(0, FLOOR, WIDTH, 1);
    if (this.onTheWay) {
      if (this.app.bigMoments) return;
      const x = WIDTH / 2 + (time / WALK_MS) * (WIDTH / 2 + 34);
      const step = Math.floor(time / 160) % 2;
      s.centered(t().holiday.leaving, 8);
      drawPet(s, pet, x, FLOOR - step * 2, { mood: 'happy', look: 1, scale: 2 });
      s.sprite(SUITCASE, Math.round(x) - 32, FLOOR - 9 - step);
      return;
    }
    s.centered(title, 5);
    s.centered(t().days(this.days), 15);
    s.sprite(SUN, 76, 24 + (Math.floor(time / 900) % 2));
    // The sea, with waves rolling by.
    for (let x = 0; x < WIDTH; x++) {
      for (const [y, speed] of [[50, 260], [56, 180]] as const) {
        if ((x + Math.floor(time / speed)) % 12 < 7) s.set(x, y + ((x + Math.floor(time / speed)) % 12 === 3 ? -1 : 0));
      }
    }
    s.rect(0, 26, 34, 53, false);
    s.rect(38, 44, 42, 35, false);
    s.sprite(PALM, 3, FLOOR - PALM.length * 2, 2);
    const hop = Math.max(0, Math.sin(time / 500)) * 3;
    drawPet(s, pet, 59, FLOOR - Math.round(hop), { mood: 'happy', look: Math.floor(time / 2500) % 2 ? 1 : -1, scale: 2 });
    s.centered(this.sure > 0 ? keys.sure : keys.away, 87);
  }

  /** The day it left counts as the first. */
  private get days(): number {
    return 1 + Math.max(0, Math.floor((this.app.now() - (this.app.save.holiday ?? 0)) / 86_400_000));
  }

  describe(): string {
    return t().say.holiday(this.app.pet.name, t().days(this.days)) + (this.sure > 0 ? ` ${t().say.holidaySure}` : '');
  }
}

/** Back from the beach, by plane or on foot. */
export class HomecomingScene extends Interlude {
  private landed = false;

  constructor(private readonly app: App, done = () => app.home()) {
    super(app.bigMoments ? RETURN.end : WALK_MS + 800, done);
  }

  get moment(): Moment | undefined {
    return this.app.bigMoments ? { kind: 'return', time: this.time, pet: this.app.pet, words: t().holiday.home } : undefined;
  }

  override tick(ms: number): void {
    if (!this.landed && this.app.bigMoments && this.time + ms >= RETURN.landed) {
      this.landed = true;
      this.app.beep('land');
    }
    super.tick(ms);
  }

  draw(s: Screen): void {
    const { pet } = this.app;
    s.centered(t().holiday.home, 87);
    if (this.app.bigMoments) {
      s.rect(0, STAND.floor, WIDTH, 1);
      if (this.time >= RETURN.landed) drawPet(s, pet, STAND.x, STAND.floor, { mood: 'happy', scale: STAND.scale });
      return;
    }
    s.rect(0, FLOOR, WIDTH, 1);
    const along = Math.min(1, this.time / WALK_MS);
    const x = Math.round(-30 + along * 78);
    const step = along < 1 ? Math.floor(this.time / 160) % 2 : 0;
    drawPet(s, pet, x, FLOOR - step * 2, { mood: 'happy', look: along < 1 ? 1 : 0, scale: 2 });
    s.sprite(SUITCASE, x - 32, FLOOR - 9 - step);
  }

  describe(): string {
    return t().holiday.home;
  }
}
