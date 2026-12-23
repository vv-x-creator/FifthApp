import { drawPet, petPixels } from '../display/pet-view';
import { WIDTH, type Screen, type Sprite } from '../display/screen';
import { ALARM, BOAT, CUP, ENVELOPE, GUITAR, MOTORBIKE, NOTE } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { CRISIS_AT, CRISIS_HAPPY } from '../sim/config';
import { cheer, drunkenness, type Pet } from '../sim/pet';
import type { App } from './app';
import { Interlude } from './interlude';
import { openDrink } from './party';
import type { Scene } from './scenes';

const FLOOR = 79;
const NOON = 12;
/** Nobody bothers to tax less than this. */
const TAX_FREE = 5;
const TAX = 0.2;
const REFUND = 10;
const TOY_PRICE = 30;
/** What a midlife crisis calls for. Pet.toy is the number in this list, from 1. */
const TOYS = [{ id: 'motorbike', sprite: MOTORBIKE }, { id: 'guitar', sprite: GUITAR }, { id: 'boat', sprite: BOAT }] as const;
export type Toy = (typeof TOYS)[number]['id'];

const dayOf = (now: number) => {
  const d = new Date(now);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
};
const monthOf = (now: number) => new Date(now).getFullYear() * 12 + new Date(now).getMonth();

/** Longing for coffee before noon, and even more so on a Monday. */
export function morning(app: App): 'monday' | 'coffee' | null {
  const { save, pet } = app;
  const date = new Date(app.now());
  if (!save.adult || pet.stage !== 'adult' || pet.caffeine > 0 || date.getHours() >= NOON) return null;
  return date.getDay() === 1 ? 'monday' : 'coffee';
}

/** The next thing adult life throws at the pet, if any. Each comes at most once in its time. */
export function nextTrouble(app: App): Scene | null {
  const { save, pet } = app;
  if (!save.adult) return null;
  const now = app.now();
  const [day, month] = [dayOf(now), monthOf(now)];
  const { life } = save;
  const note = (changes: Partial<typeof life>) => app.update({ life: { ...app.save.life, ...changes } });
  // Nothing on the first day: whoever has just told their age shouldn't notice that it mattered.
  if (!life.day) {
    note({ day, month });
    return null;
  }
  if (pet.stage !== 'adult' || pet.sleep !== 'awake' || pet.sick) return null;
  if (month !== life.month) {
    note({ month, day });
    // In Finland the refunds come in December.
    const change = new Date(now).getMonth() === 11 ? REFUND : save.coins < TAX_FREE ? 0 : -Math.max(1, Math.round(save.coins * TAX));
    if (change) return new TaxScene(app, change);
  }
  if (day === app.save.life.day) return null;
  if (morning(app) === 'monday') {
    note({ day });
    return new MondayScene(app);
  }
  if (pet.toy === 0 && pet.ageMinutes >= CRISIS_AT && drunkenness(pet) === 'sober') {
    note({ day });
    return new CrisisScene(app);
  }
  return null;
}

class TaxScene implements Scene {
  private time = 0;
  constructor(private readonly app: App, private readonly change: number) {
    // Settled at once, so that closing the game is no way out.
    app.update({ coins: app.save.coins + change });
    app.beep(change > 0 ? 'good' : 'bad');
  }
  press(): void {
    if (this.time > 800) this.app.home();
  }
  tick(ms: number): void {
    this.time += ms;
  }
  draw(s: Screen): void {
    const { time, change, app } = this;
    s.centered(change > 0 ? t().life.refund : t().life.taxes, 6);
    s.centered(t().life.coins(change), 16);
    s.rect(0, FLOOR, WIDTH, 1);
    const fall = Math.min(1, time / 600);
    s.sprite(ENVELOPE, 10, -14 + fall * 72, 2);
    const shiver = change < 0 && time > 600 && time < 1400 ? Math.floor(time / 60) % 2 : 0;
    drawPet(s, app.pet, 68 + shiver, FLOOR - (change > 0 ? Math.abs(Math.sin(time / 180)) * 5 : 0), { mood: time < 600 ? 'neutral' : change > 0 ? 'happy' : 'sad', look: -1, scale: 2 });
    if (time > 800) s.centered(t().keys.any, 87);
  }
  describe(): string {
    return `${this.change > 0 ? t().life.refund : t().life.taxes}: ${t().life.coins(this.change)}`;
  }
}

class MondayScene implements Scene {
  private time = 0;
  constructor(private readonly app: App) {
    app.beep('alert');
  }
  press(button: Button): void {
    const { app } = this;
    if (this.time < 800 || button === 'A') return;
    if (button === 'B' && openCoffee(app, () => app.home())) return;
    if (button === 'C') {
      app.beep('click');
      app.home();
    }
  }
  tick(ms: number): void {
    this.time += ms;
  }
  draw(s: Screen): void {
    const { time, app } = this;
    s.centered(t().life.monday, 6);
    s.rect(0, FLOOR, WIDTH, 1);
    const ringing = time % 1600 < 900;
    s.sprite(ALARM, 8 + (ringing ? Math.floor(time / 50) % 2 : 0), FLOOR - 26, 2);
    if (ringing) for (let i = 0; i < 3; i++) s.rect(12 + i * 8, FLOOR - 34 - (i % 2) * 3, 2, 4);
    // Under the blanket until it's no use.
    const up = Math.min(1, Math.max(0, (time - 900) / 500));
    drawPet(s, app.pet, 68, FLOOR + 8 - up * 8, { mood: time < 900 ? 'asleep' : 'sad', look: -1, scale: 2 });
    if (up < 1) {
      s.rect(42, FLOOR - 14 + up * 14, 52, 14, false);
      s.frame(42, FLOOR - 14 + up * 14, 52, 15);
      s.rect(0, FLOOR + 1, WIDTH, WIDTH - FLOOR, false);
    }
    if (time > 800) s.centered(t().life.mondayKeys, 87);
  }
  describe(): string {
    return `${t().life.monday} ${t().life.mondayKeys}`;
  }
}

/** Coffee, which can be too much of a good thing. Returns false if the pet won't have any. */
export function openCoffee(app: App, back: () => void): boolean {
  return openDrink(app, { word: 'coffee', glass: CUP, hot: true }, back, 'coffee');
}

/** Old enough to want something it doesn't need. Asks again tomorrow until it gets it. */
class CrisisScene implements Scene {
  private time = 0;
  private readonly number: number;
  constructor(private readonly app: App) {
    this.number = 1 + (app.save.generation % TOYS.length);
    app.beep('alert');
  }
  private get toy() {
    return TOYS[this.number - 1]!;
  }
  press(button: Button): void {
    const { app } = this;
    if (this.time < 800 || button === 'A') return;
    if (button === 'C') {
      app.beep('click');
      app.home();
      return app.say(t().life.tomorrow);
    }
    if (app.save.coins < TOY_PRICE) {
      app.say(t().life.tooDear);
      return app.beep('refuse');
    }
    app.update({ coins: app.save.coins - TOY_PRICE, pet: { ...cheer(app.pet, CRISIS_HAPPY), toy: this.number } });
    app.beep('fanfare');
    app.go(new ToyScene(app));
  }
  tick(ms: number): void {
    this.time += ms;
  }
  draw(s: Screen): void {
    const { life } = t();
    s.centered(life.crisis, 5);
    s.centered(life.wants[this.toy.id], 15);
    s.rect(0, FLOOR, WIDTH, 1);
    const { sprite } = this.toy;
    drawPet(s, this.app.pet, 24, FLOOR, { mood: Math.floor(this.time / 700) % 3 === 2 ? 'sad' : 'happy', look: 1, scale: 2 });
    // A thought, not a thing: it floats.
    s.sprite(sprite, 72 - sprite[0]!.length / 2, 38 + Math.sin(this.time / 400) * 2);
    [[52, 48, 2], [48, 53, 1]].forEach(([x, y, size]) => s.rect(x!, y!, size!, size!));
    s.text(life.price(TOY_PRICE), 47, 60);
    s.text(life.have(this.app.save.coins), 47, 69);
    s.centered(life.crisisKeys, 87);
  }
  describe(): string {
    const { life } = t();
    return `${life.crisis} ${life.wants[this.toy.id]}. ${life.price(TOY_PRICE)}, ${life.have(this.app.save.coins)}. ${life.crisisKeys}`;
  }
}

class ToyScene extends Interlude {
  constructor(private readonly app: App) {
    super(6000, () => app.home());
  }
  draw(s: Screen): void {
    s.rect(0, FLOOR, WIDTH, 1);
    s.centered(t().life.bought, 87);
    drawToy(s, this.app.pet, 48, FLOOR, this.time);
  }
  describe(): string {
    return t().life.bought;
  }
}

/** Showing off: a ride out of the picture and in again from the other side, or a solo. */
export function drawToy(s: Screen, pet: Pet, x: number, floor: number, time: number): void {
  const toy = TOYS[pet.toy - 1];
  if (!toy) return drawPet(s, pet, x, floor, { mood: 'happy', scale: 2 });
  if (toy.id === 'guitar') {
    const beat = Math.floor(time / 150) % 2;
    drawPet(s, pet, x, floor - beat * 2, { mood: beat ? 'eating' : 'happy', look: 1, scale: 2 });
    // Held low, with a clear edge around it.
    const [left, top] = [x - 11, floor - 11 - beat * 2];
    GUITAR.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== '.') s.rect(left + i - 1, top + j - 1, 3, 3, false); });
    s.sprite(GUITAR, left, top);
    for (let i = 0; i < 3; i++) s.sprite(NOTE, x + 14 + i * 7 + Math.sin(time / 200 + i) * 2, 48 - ((time / 45 + i * 9) % 26));
    return;
  }
  const round = WIDTH + 60;
  const at = ((x + 30 + (time / 3500) * round) % round) - 30;
  const bump = Math.floor(time / 120) % 2;
  const width = toy.sprite[0]!.length;
  const seat = floor - toy.sprite.length + (toy.id === 'boat' ? 3 : 4);
  for (const p of petPixels(pet, { look: 1, mood: 'happy' })) s.rect(at + p.x * 1.5, seat - bump + p.y * 1.5, 2, 2, p.ink);
  s.sprite(toy.sprite as Sprite, at - width / 2, floor - toy.sprite.length - bump);
  for (let i = 0; i < 4; i++) {
    // Exhaust, or a wake.
    const away = (time / 30 + i * 7) % 28;
    if (toy.id === 'boat') s.rect(at - width / 2 - away, floor - 1 - (i % 2), 4, 1);
    else s.frame(at - width / 2 - 4 - away, floor - 5 - away / 5, 3, 3);
  }
}
