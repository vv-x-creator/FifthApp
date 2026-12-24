import { nextSouvenir, PLACES, SOUVENIRS, type Place, type Souvenir } from '../book';
import { BOOK_SPRITES } from '../display/finds';
import { noise } from '../display/moments';
import { drawPet } from '../display/pet-view';
import { isDark } from '../display/room';
import { WIDTH, type Screen } from '../display/screen';
import { SPRUCE, STAR, SUITCASE } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { TRIP_HAPPY } from '../sim/config';
import { cheer, isAlive } from '../sim/pet';
import type { App } from './app';
import { Interlude } from './interlude';
import type { TuneName } from './music';
import { ListScene, openMore, type Scene } from './scenes';

const FLOOR = 79;
const HOUR = 3_600_000;
/** Long enough to be missed, short enough to be back the same day. */
export const TRIP_MS = 3 * HOUR;
const WALK_MS = 2200;
const SURE_MS = 4000;

/** Where to go today. */
export function openTrips(app: App, back: () => void, index = 0): void {
  const words = t().trip;
  const refuse = (text: string) => { app.say(text); app.beep('refuse'); };
  const { pet, book } = app.save;
  if (pet.stage === 'egg') return refuse(t().refusals['STILL AN EGG']);
  if (!isAlive(pet)) return refuse(t().refusals.GONE);
  if (pet.sleep !== 'awake') return refuse(t().refusals.ASLEEP);
  if (pet.sick) return refuse(t().refusals['TOO SICK']);
  if (app.save.tripped === app.today) return refuse(words.tomorrow);
  app.beep('confirm');
  app.go(new ListScene(app, words.title, back, PLACES.map((place, i) => ({
    label: words.places[place],
    note: () => `${SOUVENIRS[place].filter((item) => book[item]).length}/${SOUVENIRS[place].length}`,
    run: () => { app.beep('confirm'); app.go(new TripHelpScene(app, place, () => openTrips(app, back, i))); },
  })), index));
}

/** The scenery of each place. */
export function drawPlace(s: Screen, place: Place, floor: number, time: number, now: number): void {
  const dark = isDark(now);
  if (dark) for (let i = 0; i < 12; i++) if (Math.floor(time / 700 + i) % 5) s.set(noise(i + 9) * WIDTH, 22 + noise(i + 50) * 20);
  switch (place) {
    case 'lapland': {
      // Round fells one behind the other, with snow coming down, and northern lights after dark.
      const fell = (x: number) => 20 + Math.sin(x / 15 + 0.6) * 7;
      const far = (x: number) => 27 + Math.sin(x / 21 + 3) * 8;
      for (let x = 0; x < WIDTH; x++) {
        if (far(x) > fell(x)) s.set(x, floor - far(x));
        s.set(x, floor - fell(x));
        if (x % 5 === 0) s.set(x, floor - fell(x) + 4 + (x % 3));
      }
      for (const [x, up] of [[8, 0], [22, 5], [84, 1]] as const) s.sprite(SPRUCE, x, floor - up - SPRUCE.length);
      if (dark) for (let x = 0; x < WIDTH; x += 2) { const y = 24 + Math.sin(x / 9 + time / 1500) * 4; s.rect(x, y, 1, 5 + Math.sin(x / 5 + time / 900) * 3); }
      for (let i = 0; i < 14; i++) s.set(noise(i + 40) * WIDTH + Math.sin(time / 700 + i) * 3, 18 + ((time / (60 + (i % 4) * 15) + noise(i) * 60) % (floor - 20)));
      break;
    }
    case 'islands': {
      const horizon = floor - 27;
      s.rect(0, horizon, WIDTH, 1);
      for (let i = 0; i < 3; i++) for (let x = 0; x < WIDTH; x++) if ((x + Math.floor(time / (300 - i * 50))) % 13 < 5) s.set(x, horizon + 6 + i * 6);
      // A sail going by.
      const x = ((time / 160) % 130) - 16;
      for (let i = 0; i < 9; i++) s.rect(x + 5 - i / 2, horizon - 11 + i, 1 + i / 2, 1);
      s.rect(x + 6, horizon - 12, 1, 12); s.rect(x, horizon - 1, 13, 2);
      // A lighthouse on its rock.
      for (let i = 0; i < 8; i++) s.rect(4 - i / 2, floor - 8 + i, 26 + i, 1, i === 0);
      for (let i = 0; i < 8; i++) { s.set(4 - i / 2, floor - 8 + i); s.set(29 + i / 2, floor - 8 + i); }
      for (let i = 0; i < 30; i++) { const w = 4 + i / 10; s.rect(17 - w, floor - 38 + i, w * 2, 1, false); s.set(17 - w, floor - 38 + i); s.set(17 + w, floor - 38 + i); if (i % 12 > 5) s.rect(17 - w, floor - 38 + i, w * 2, 1); }
      s.rect(11, floor - 39, 13, 1); s.frame(13, floor - 46, 9, 7); s.rect(12, floor - 47, 11, 1); s.rect(15, floor - 49, 5, 2);
      if (Math.floor(time / 600) % 3) for (let i = 0; i < 16; i += 2) { s.set(25 + i, floor - 43 - i / 5); s.set(25 + i, floor - 41 + i / 5); }
      break;
    }
    case 'city': {
      // Housetops with windows that go on and off.
      [[0, 14, 34], [15, 12, 45], [28, 15, 29], [44, 11, 39], [56, 16, 31], [73, 10, 48], [84, 12, 36]].forEach(([x, w, h], i) => {
        s.frame(x!, floor - h!, w!, h!);
        if (i % 3 === 1) { s.rect(x! + w! / 2, floor - h! - 5, 1, 5); s.rect(x! + 2, floor - h! - 1, w! - 4, 1); }
        for (let row = 0; row < h! / 7 - 2; row++) for (let col = 0; col < Math.floor((w! - 3) / 4); col++) if (noise(i * 31 + row * 7 + col + Math.floor(time / 9000 + col)) > 0.35) s.rect(x! + 2 + col * 4, floor - h! + 3 + row * 7, 2, 3);
      });
      const x = WIDTH - ((time / 45) % 190);
      s.rect(x, floor - 16, 44, 15, false); s.frame(x, floor - 15, 44, 13);
      for (let i = 0; i < 5; i++) s.frame(x + 3 + i * 8, floor - 12, 6, 5);
      s.rect(x + 1, floor - 5, 42, 1); s.rect(x + 20, floor - 19, 1, 4); s.rect(0, floor - 20, WIDTH, 1);
      for (const dx of [6, 12, 30, 36]) s.rect(x + dx, floor - 2, 3, 2);
      break;
    }
  }
  s.rect(0, floor, WIDTH, 1);
}

/** Explains what a trip is before the pet leaves. */
class TripHelpScene implements Scene {
  private time = 0;
  constructor(private readonly app: App, private readonly place: Place, private readonly back: () => void) {}

  press(button: Button): void {
    const { app, place } = this;
    if (button === 'A') return;
    if (button === 'C') {
      app.beep('click');
      return this.back();
    }
    app.startTrip(place);
    app.beep('good');
    app.go(new TripScene(app, true));
  }

  tick(ms: number): void {
    this.time += ms;
    if (this.app.pet.sleep !== 'awake' || !isAlive(this.app.pet)) this.app.home();
  }

  draw(s: Screen): void {
    const words = t().trip;
    drawPlace(s, this.place, 60, this.time, this.app.now());
    s.rect(0, 0, WIDTH, 11, false);
    s.centered(words.places[this.place], 3);
    s.rect(0, 61, WIDTH, 35, false);
    words.help.forEach((line, i) => s.centered(line, 65 + i * 8));
    s.centered(words.keys.help, 88);
  }

  describe(): string {
    const words = t().trip;
    return `${words.places[this.place]}: ${words.help.join(' ')} ${words.keys.help}`;
  }
}

/** Takes the home screen's place during a trip, until it's time to come home. */
export class TripScene implements Scene {
  readonly tune: TuneName = 'trip';
  private time = 0;
  private sure = 0;

  constructor(private readonly app: App, private readonly leaving = false) {}

  private get onTheWay(): boolean {
    return this.leaving && this.time < WALK_MS;
  }

  private get trip() {
    return this.app.save.trip;
  }

  press(button: Button): void {
    const { app } = this;
    if (this.onTheWay) return;
    if (button === 'B' && this.sure > 0) {
      app.endHoliday();
      app.beep('good');
      return app.go(new TripHomeScene(app, null));
    }
    app.beep('click');
    if (button === 'B') this.sure = SURE_MS;
    else if (this.sure > 0) this.sure = 0;
    else if (button === 'A') openMore(app, () => app.home());
  }

  tick(ms: number): void {
    this.time += ms;
    this.sure = Math.max(0, this.sure - ms);
    const { app, trip } = this;
    if (!trip || this.onTheWay) return;
    if (app.now() >= trip.until) {
      const item = nextSouvenir(Math.random, trip.to, app.save.book);
      app.endHoliday();
      app.setPet(cheer(app.pet, TRIP_HAPPY));
      app.beep('good');
      return app.go(new TripHomeScene(app, item, app.collect(item)));
    }
    if (!trip.card && app.now() >= trip.until - TRIP_MS / 2) {
      app.update({ trip: { ...trip, card: true } });
      app.beep('good');
      app.go(new PostcardScene(app, trip.to));
    }
  }

  private get left(): string {
    const minutes = Math.max(1, Math.ceil(((this.trip?.until ?? 0) - this.app.now()) / 60_000));
    return t().trip.left(Math.floor(minutes / 60), minutes % 60);
  }

  draw(s: Screen): void {
    const { app, time, trip } = this;
    const words = t().trip;
    if (!trip) return;
    if (this.onTheWay) {
      const x = WIDTH / 2 + (time / WALK_MS) * (WIDTH / 2 + 34);
      const step = Math.floor(time / 160) % 2;
      s.rect(0, FLOOR, WIDTH, 1);
      s.centered(t().holiday.leaving, 8);
      drawPet(s, app.pet, x, FLOOR - step * 2, { mood: 'happy', look: 1, scale: 2 });
      return s.sprite(SUITCASE, Math.round(x) - 32, FLOOR - 9 - step);
    }
    drawPlace(s, trip.to, FLOOR, time, app.now());
    s.rect(0, 0, WIDTH, 19, false);
    s.centered(words.places[trip.to], 3);
    s.centered(this.left, 12);
    const x = 58 + Math.sin(time / 2600) * 11;
    drawPet(s, app.pet, x, FLOOR - Math.abs(Math.sin(time / 320)) * 2, { mood: 'happy', look: Math.cos(time / 2600) > 0 ? 1 : -1, scale: 2 });
    s.rect(0, FLOOR + 1, WIDTH, WIDTH, false);
    s.centered(this.sure > 0 ? words.keys.sure : t().holiday.keys.away, 87);
  }

  describe(): string {
    const words = t().trip;
    if (!this.trip) return words.title;
    return `${words.places[this.trip.to]}. ${this.left}. ${this.sure > 0 ? words.keys.sure : t().holiday.keys.away}`;
  }
}

/** Halfway through the pet writes home. */
export class PostcardScene implements Scene {
  private time = 0;
  constructor(private readonly app: App, private readonly place: Place) {}

  press(): void {
    if (this.time < 600) return;
    this.app.beep('click');
    this.app.home();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  draw(s: Screen): void {
    const { app, time, place } = this;
    const words = t().trip;
    drawPlace(s, place, 58, time, app.now());
    drawPet(s, app.pet, 58, 58, { mood: 'happy', look: -1, scale: 1 });
    // Only the picture is left inside the edges.
    s.rect(0, 0, WIDTH, 6, false);
    s.rect(0, 62, WIDTH, WIDTH, false);
    for (const x of [0, WIDTH - 4]) s.rect(x, 0, 4, 64, false);
    for (const y of [6, 61]) s.rect(4, y, WIDTH - 8, 1);
    for (const x of [4, WIDTH - 5]) s.rect(x, 6, 1, 56);
    // A stamp, with its teeth.
    s.frame(78, 9, 11, 13);
    for (let i = 0; i < 6; i++) { s.set(78 + i * 2, 9, false); s.set(78 + i * 2, 21, false); }
    s.sprite(STAR, 81, 12);
    s.centered(words.greetings, 68);
    s.centered(app.pet.name, 77);
    if (time > 600) s.centered(t().keys.any, 88);
  }

  describe(): string {
    return `${t().trip.places[this.place]}: ${t().trip.greetings} ${this.app.pet.name}`;
  }
}

/** Home again, with something in the suitcase unless the trip was cut short. */
class TripHomeScene extends Interlude {
  constructor(private readonly app: App, private readonly item: Souvenir | null, private readonly fresh = false) {
    super(item ? 9000 : WALK_MS + 800, () => app.home());
  }

  override press(): void {
    if (this.time > 1000) super.press();
  }

  draw(s: Screen): void {
    const { app, item, time } = this;
    const along = Math.min(1, time / WALK_MS);
    const x = Math.round(-30 + along * (item ? 58 : 78));
    const step = along < 1 ? Math.floor(time / 160) % 2 : 0;
    s.rect(0, FLOOR, WIDTH, 1);
    drawPet(s, app.pet, x, FLOOR - step * 2, { mood: 'happy', look: along < 1 ? 1 : 0, scale: 2 });
    s.centered(t().holiday.home, 6);
    if (!item || along < 1) return s.sprite(SUITCASE, x - 32, FLOOR - 9 - step);
    const sprite = BOOK_SPRITES[item];
    const up = Math.min(1, (time - WALK_MS) / 500);
    s.sprite(sprite, 70 - sprite[0]!.length, FLOOR - up * 22 - sprite.length, 2);
    s.rect(0, FLOOR + 1, WIDTH, WIDTH, false);
    s.rect(0, FLOOR, WIDTH, 1);
    s.centered(this.line, 16);
    s.centered(t().keys.any, 88);
  }

  private get line(): string {
    const { item } = this;
    if (!item) return '';
    const name = t().book.names[item];
    return this.fresh ? t().book.fresh(name) : name;
  }

  describe(): string {
    return `${t().holiday.home} ${this.line}`.trim();
  }
}
