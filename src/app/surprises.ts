import { noise } from '../display/moments';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen, type Sprite } from '../display/screen';
import { APPLE, BULLFINCH, CHEST, GIFT_SPRITES, HEART, HEDGEHOG } from '../display/sprites';
import { guestPet } from '../family/guest';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { BIRTHDAY, BIRTHDAY_COINS, BIRTHDAY_HAPPY, SURPRISE_CHANCE, SURPRISE_COINS, SURPRISE_HAPPY } from '../sim/config';
import { ageInDays, cheer, isAlive, type Pet } from '../sim/pet';
import type { App } from './app';
import type { Scene } from './scenes';

const FLOOR = 79;
/** How long the player has to stay on the home screen for something to happen. */
const LINGER_MS = 6000;

export type Surprise = 'star' | 'visitor' | 'treasure';

/** What the day has in store, if anything. The same all day, however often the game is opened. */
export function surpriseOf(day: number, generation: number): Surprise | null {
  const roll = noise(day * 1.73 + generation * 31);
  return roll < SURPRISE_CHANCE ? (['star', 'visitor', 'treasure'] as const)[Math.floor((roll / SURPRISE_CHANCE) * 3)]! : null;
}

/** Something rare, for a pet that's up and well. */
export function nextSurprise(app: App, lingered: number): Scene | null {
  const { pet, save } = app;
  if (pet.sleep !== 'awake' || pet.sick) return null;
  const { surprise, generation } = save;
  if (ageInDays(pet) >= BIRTHDAY && surprise.feted !== generation) {
    app.update({ surprise: { ...surprise, feted: generation } });
    return new BirthdayScene(app);
  }
  if (lingered < LINGER_MS || surprise.day === app.today) return null;
  const kind = surpriseOf(app.today, generation);
  const hour = new Date(app.now()).getHours();
  // Stars can only be seen after dark.
  if (!kind || (kind === 'star' && hour < 18 && hour >= 7)) return null;
  app.update({ surprise: { ...surprise, day: app.today } });
  app.beep('alert');
  return kind === 'star' ? new StarScene(app) : kind === 'visitor' ? new VisitorScene(app) : new TreasureScene(app);
}

function reward(app: App): void {
  app.update({ coins: app.save.coins + SURPRISE_COINS, pet: cheer(app.pet, SURPRISE_HAPPY) });
  app.beep('good');
}

/** A shooting star, and a wish. */
class StarScene implements Scene {
  private time = 0;
  private wished = -1;
  constructor(private readonly app: App) {}

  press(button: Button): void {
    if (this.wished < 0) {
      if (button !== 'B' || this.time < 900) return;
      this.wished = 0;
      reward(this.app);
    } else if (this.wished > 1200) this.app.home();
  }

  tick(ms: number): void {
    this.time += ms;
    if (this.wished >= 0) this.wished += ms;
  }

  draw(s: Screen): void {
    const { time, wished } = this;
    for (let i = 0; i < 26; i++) if (Math.floor(time / 500 + i) % 7) s.set(noise(i) * WIDTH, 22 + noise(i + 50) * 34);
    // It comes by again and again, so that nobody misses it.
    const at = (time % 2400) / 900;
    if (at < 1) for (let i = 0; i < 16; i++) { const x = 92 - at * 90 + i; s.rect(x, 20 + at * 28 - i * 0.31, i < 3 ? 2 : 1, i < 3 ? 2 : 1); }
    s.rect(0, FLOOR, WIDTH, 1);
    drawPet(s, this.app.pet, 48, FLOOR - (wished >= 0 ? Math.abs(Math.sin(time / 170)) * 6 : 0), { mood: wished >= 0 ? 'happy' : 'neutral', look: 1, scale: 2 });
    if (wished >= 0) for (let i = 0; i < 10; i++) s.sprite(['.#.', '###', '.#.'], 6 + noise(i + 8) * 82, 74 - ((time / 30 + noise(i) * 60) % 56));
    const words = t().surprise;
    s.centered(wished >= 0 ? words.granted : words.star, 4);
    if (wished >= 0) s.centered(t().life.coins(SURPRISE_COINS), 13);
    if (wished > 1200) s.centered(t().keys.any, 87);
    else if (wished < 0 && time >= 900) s.centered(words.wish, 87);
  }

  describe(): string {
    const words = t().surprise;
    return this.wished >= 0 ? words.granted : `${words.star} ${words.wish}`;
  }
}

/** Someone small and lost at the door. Hedgehogs sleep through the winter, so then it's a bird. */
class VisitorScene implements Scene {
  private time = 0;
  private helped: { how: 'A' | 'B'; ms: number } | null = null;
  private readonly bird: boolean;

  constructor(private readonly app: App) {
    const month = new Date(app.now()).getMonth();
    this.bird = month >= 10 || month <= 2;
  }

  press(button: Button): void {
    const { app } = this;
    if (this.helped) {
      if (this.helped.ms > 2600) app.home();
      return;
    }
    if (this.time < 900) return;
    if (button === 'C') {
      app.beep('click');
      return app.home();
    }
    this.helped = { how: button, ms: 0 };
    reward(app);
  }

  tick(ms: number): void {
    this.time += ms;
    if (this.helped) this.helped.ms += ms;
  }

  private get title(): string {
    const words = t().surprise;
    return this.helped ? words.thanks : this.bird ? words.bird : words.hedgehog;
  }

  draw(s: Screen): void {
    const { time, helped } = this;
    const sprite: Sprite = this.bird ? BULLFINCH : HEDGEHOG;
    const width = sprite[0]!.length;
    s.rect(0, FLOOR, WIDTH, 1);
    const step = Math.floor(time / 180) % 2;
    let pet = 28;
    let guest = WIDTH + 2 - (WIDTH + 2 - 62) * Math.min(1, time / 900);
    if (helped?.how === 'A') {
      // Off they go together, and the pet comes back alone.
      const away = Math.min(1, helped.ms / 1600);
      guest += away * 60;
      pet += helped.ms < 1600 ? away * 34 : Math.max(0, 1 - (helped.ms - 1600) / 900) * 34;
    }
    drawPet(s, this.app.pet, pet, FLOOR - (helped ? step * 2 : 0), { mood: helped ? 'happy' : 'neutral', look: 1, scale: 2 });
    s.sprite(sprite, guest, FLOOR - sprite.length * 2 - (time < 900 || helped ? step : 0), 2);
    if (helped?.how === 'B') {
      const eaten = Math.min(3, Math.floor(helped.ms / 700));
      if (eaten < 3) s.sprite(APPLE.map((row) => row.slice(0, 9 - eaten * 3)), 51, FLOOR - APPLE.length);
      else s.sprite(HEART, 62 + width / 2, 42 - ((time / 50) % 14));
    }
    s.centered(this.title, 4);
    if (helped) s.centered(t().life.coins(SURPRISE_COINS), 13);
    if (helped && helped.ms > 2600) s.centered(t().keys.any, 87);
    else if (!helped && time >= 900) s.centered(t().surprise.help, 87);
  }

  describe(): string {
    return this.helped ? this.title : `${this.title} ${t().surprise.help}`;
  }
}

const DIGS = 5;
/** Something is buried under the floor. */
class TreasureScene implements Scene {
  private time = 0;
  private digs = 0;
  private since = 1000;
  constructor(private readonly app: App) {}

  press(): void {
    const { app } = this;
    if (this.digs >= DIGS) {
      if (this.since > 1000) app.home();
      return;
    }
    if (this.time < 600) return;
    this.since = 0;
    if (++this.digs >= DIGS) reward(app);
    else app.beep('land');
  }

  tick(ms: number): void {
    this.time += ms;
    this.since += ms;
  }

  draw(s: Screen): void {
    const { digs, since, time } = this;
    const found = digs >= DIGS;
    s.rect(0, 66, WIDTH, 1);
    s.rect(50, 66, 30, 1, false);
    // The hole gets deeper, and a corner of the chest shows.
    const deep = 2 + digs * 3;
    s.rect(50, 66, 1, deep);
    s.rect(79, 66, 1, deep);
    s.rect(50, 66 + deep, 30, 1);
    const up = found ? Math.min(1, since / 400) : 0;
    if (digs > 2) s.sprite(CHEST, 58, 66 + deep - CHEST.length - up * 12);
    if (!found) for (let i = 0; i < 6; i++) if (since < 400) s.rect(64 + (i - 3) * (3 + since / 40), 64 - Math.sin((since / 400) * Math.PI) * (10 + i * 2), 2, 2);
    if (found) for (let i = 0; i < 8; i++) { const a = (since / 700 + i / 8) % 1; s.frame(64 + (i - 4) * 7 * a, 50 - Math.sin(a * Math.PI) * 24, 3, 3); }
    drawPet(s, this.app.pet, 26, 66 - (since < 200 ? 4 : found ? Math.abs(Math.sin(time / 170)) * 6 : 0), { mood: found ? 'happy' : 'neutral', look: 1, scale: 2 });
    s.centered(found ? t().surprise.found : t().surprise.buried, 4);
    if (found) s.centered(t().life.coins(SURPRISE_COINS), 13);
    s.centered(found ? (since > 1000 ? t().keys.any : '') : t().surprise.dig, 87);
  }

  describe(): string {
    const words = t().surprise;
    return this.digs >= DIGS ? words.found : `${words.buried} ${words.dig}`;
  }
}

export function drawBunting(s: Screen): void {
  for (let i = 0; i < 12; i++) { const y = 21 + Math.sin(((i + 0.5) / 12) * Math.PI) * 5; s.rect(i * 8, y, 8, 1); for (let j = 0; j < 4; j++) s.rect(i * 8 + 1 + j / 2, y + 1 + j, 6 - j * 1.5, 1, i % 2 === 0 || j === 3); }
}

/** A cake with one candle. `blown` is the time since it was blown out, or less than 0. */
export function drawCandleCake(s: Screen, x: number, floor: number, time: number, blown: number): void {
  const cake = GIFT_SPRITES.cake.slice(2);
  s.sprite(cake, x, floor - cake.length * 2, 2);
  s.rect(x + 8, floor - 20, 2, 6);
  if (blown < 0) s.rect(x + 8, floor - 25 + (Math.floor(time / 120) % 2), 2, 4);
  else if (blown < 900) for (let i = 0; i < 3; i++) s.set(x + 9 + Math.sin(time / 90 + i) * 2, floor - 23 - blown / 60 - i * 3);
}

/** A week is a great age for a pixel pet. Relatives' pets come to the party. */
class BirthdayScene implements Scene {
  private time = 0;
  private blown = -1;
  private readonly guests: Pet[];

  constructor(private readonly app: App) {
    this.guests = (app.family?.relatives ?? []).filter(({ card }) => !card.away).map(guestPet).filter(isAlive).slice(0, 2);
    app.beep('fanfare');
  }

  press(): void {
    const { app } = this;
    if (this.blown < 0) {
      if (this.time < 1200) return;
      this.blown = 0;
      app.update({ coins: app.save.coins + BIRTHDAY_COINS, pet: cheer(app.pet, BIRTHDAY_HAPPY) });
      app.photograph('birthday', this.guests);
      app.beep('good');
    } else if (this.blown > 1500) app.home();
  }

  tick(ms: number): void {
    this.time += ms;
    if (this.blown >= 0) this.blown += ms;
  }

  draw(s: Screen): void {
    const { time, blown, guests, app } = this;
    const words = t().surprise;
    s.centered(words.birthday, 4);
    s.centered(blown < 0 ? app.pet.name : t().life.coins(BIRTHDAY_COINS), 13);
    drawBunting(s);
    s.rect(0, FLOOR, WIDTH, 1);
    const hop = (i: number) => (blown >= 0 ? Math.abs(Math.sin(time / 170 + i)) * 6 : 0);
    if (guests[0]) drawPet(s, guests[0], 11, FLOOR - hop(1), { mood: 'happy', look: 1 });
    if (guests[1]) drawPet(s, guests[1], 85, FLOOR - hop(2), { mood: 'happy', look: -1 });
    drawPet(s, app.pet, 37, FLOOR - hop(0), { mood: blown >= 0 ? 'happy' : 'eating', look: 1, scale: 2 });
    drawCandleCake(s, 57, FLOOR, time, blown);
    if (blown >= 0) for (let i = 0; i < 12; i++) s.rect(noise(i + 5) * WIDTH, 28 + ((time / 25 + noise(i) * 50) % 50), 1 + (i % 2), 2);
    if (blown > 1500) s.centered(t().keys.any, 87);
    else if (blown < 0 && time >= 1200) s.centered(words.blow, 87);
  }

  describe(): string {
    const words = t().surprise;
    return this.blown >= 0 ? words.birthday : `${words.birthday} ${words.blow}`;
  }
}
