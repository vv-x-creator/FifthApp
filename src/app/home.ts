import { drawPet } from '../display/pet-view';
import { drawGarden, drawRoom, swingSeat } from '../display/room';
import { WIDTH, type Screen } from '../display/screen';
import { HEART } from '../display/sprites';
import { nextFind, type FindKind } from '../book';
import { BOOK_SPRITES } from '../display/finds';
import type { Button } from '../games/types';
import { HOME_ITEMS, isIndoors, priceOf, seasonOf, toggleHome, type HomeItem } from '../home';
import { t } from '../i18n';
import { GARDEN_HAPPY } from '../sim/config';
import { cheer, isAlive } from '../sim/pet';
import type { App } from './app';
import { drawPlant, PatchScene, PLANTS } from './patch';
import { SaunaScene } from './sauna';
import { openTrips } from './trip';
import { ListScene, type Scene } from './scenes';
import { onSale } from './seasons';

const FLOOR = 79;
const GROUND = 74;

export function openHome(app: App, back: () => void, index = 0): void {
  const words = t().home;
  const again = (at: number) => () => openHome(app, back, at);
  const shop = (row: number, items: HomeItem[]) => () => { app.beep('confirm'); app.go(new ShopScene(app, items, again(row))); };
  app.go(new ListScene(app, words.sign(app.save.coins), back, [
    {
      label: words.goOut,
      note: () => (app.sky ? t().weather.degrees(app.sky.temp) : ''),
      run: () => goOutside(app, again(0)),
    },
    { label: t().sauna.title, run: () => { if (app.do('sauna')) app.go(new SaunaScene(app)); } },
    { label: words.room, run: shop(2, HOME_ITEMS.filter(isIndoors)) },
    { label: words.garden, run: shop(3, HOME_ITEMS.filter((item) => !isIndoors(item))) },
    { label: t().trip.title, run: () => openTrips(app, again(4)) },
  ], index));
}

export function goOutside(app: App, back: () => void): void {
  const { pet } = app;
  const why = pet.stage === 'egg' ? 'STILL AN EGG' : !isAlive(pet) ? 'GONE' : pet.sleep !== 'awake' ? 'ASLEEP' : pet.sick ? 'TOO SICK' : null;
  if (why) {
    app.say(t().refusals[why]);
    return app.beep('refuse');
  }
  app.beep('confirm');
  app.go(new GardenScene(app, back));
}

/** One page per thing, tried out where it would go. */
class ShopScene implements Scene {
  private page = 0;
  private time = 0;

  constructor(private readonly app: App, private readonly items: HomeItem[], private readonly back: () => void) {}

  private get item(): HomeItem {
    return this.items[this.page]!;
  }

  press(button: Button): void {
    const { app, item } = this;
    if (button === 'B') {
      const { home, coins } = app.save;
      if (!home.owned.includes(item)) {
        if (!onSale(seasonOf(item), app.now())) {
          app.say(t().home.notNow);
          return app.beep('refuse');
        }
        if (coins < priceOf(item)) {
          app.say(t().home.broke);
          return app.beep('refuse');
        }
        const placed = home.placed.includes(item) ? home.placed : toggleHome(home.placed, item);
        app.update({ coins: coins - priceOf(item), home: { ...home, owned: [...home.owned, item], placed } });
        app.beep('good');
      } else {
        app.update({ home: { ...home, placed: toggleHome(home.placed, item) } });
        app.beep('confirm');
      }
      return app.tellFamily();
    }
    app.beep('click');
    if (button === 'C') return this.back();
    this.page = (this.page + 1) % this.items.length;
  }

  tick(ms: number): void {
    this.time += ms;
  }

  private get note(): string {
    const words = t().home;
    const { home, coins } = this.app.save;
    const season = seasonOf(this.item);
    if (!home.owned.includes(this.item) && !onSale(season, this.app.now())) return words.seasons[season!];
    if (!home.owned.includes(this.item)) return words.price(priceOf(this.item), coins);
    return home.placed.includes(this.item) ? words.on : words.off;
  }

  private get title(): string {
    return `${t().home.names[this.item]} ${this.page + 1}/${this.items.length}`;
  }

  private get keys(): string {
    const { home } = this.app.save;
    const { keys } = t().home;
    return !home.owned.includes(this.item) ? keys.buy : home.placed.includes(this.item) ? keys.away : keys.put;
  }

  draw(s: Screen): void {
    const { app, item, time } = this;
    const { placed } = app.save.home;
    const shown = placed.includes(item) ? placed : toggleHome(placed, item);
    if (isIndoors(item)) {
      drawRoom(s, shown, FLOOR, time, app.now(), true, app.sky);
      s.rect(0, FLOOR, WIDTH, 1);
      drawPet(s, app.pet, 50, FLOOR, { scale: 1 });
    } else {
      drawGarden(s, shown, GROUND, time, app.now(), false, app.sky);
      drawPet(s, app.pet, 48, GROUND, { scale: 1 });
    }
    s.rect(0, 0, WIDTH, 15, false);
    s.centered(this.title, 2);
    s.centered(this.note, 10);
    s.rect(0, 85, WIDTH, 11, false);
    s.centered(this.keys, 88);
  }

  describe(): string {
    return `${this.title}: ${this.note}. ${this.keys}`;
  }
}

/** Fresh air, with whatever there is to play with. A joy once a day. */
class GardenScene implements Scene {
  private time = 0;
  private playing = 0;
  private round = 0;
  /** What turned up while playing, and whether it was new. */
  private find: { item: FindKind; fresh: boolean } | null = null;

  constructor(private readonly app: App, private readonly back: () => void) {}

  press(button: Button): void {
    const { app } = this;
    if (button === 'C') {
      app.beep('click');
      return this.back();
    }
    if (this.playing > 0) return;
    if (button === 'B') {
      app.beep('confirm');
      return app.go(new PatchScene(app, () => app.go(this)));
    }
    this.playing = 4200;
    this.find = null;
    this.round++;
    app.beep('good');
    app.did('garden');
    const { home } = app.save;
    if (home.day === app.today) return;
    app.update({ home: { ...home, day: app.today }, pet: cheer(app.pet, GARDEN_HAPPY) });
    // The first time each day it finds something.
    const item = nextFind(Math.random, app.save.book);
    this.find = { item, fresh: app.collect(item) };
  }

  tick(ms: number): void {
    this.time += ms;
    this.playing -= ms;
    if (this.app.pet.sleep !== 'awake') this.app.home();
  }

  draw(s: Screen): void {
    const { app, time } = this;
    const { placed } = app.save.home;
    const playing = this.playing > 0;
    // Takes turns between the swing and running about.
    const swinging = playing && placed.includes('swing') && this.round % 2 === 1;
    drawGarden(s, placed, GROUND, time, app.now(), swinging, app.sky);
    const { patch } = app.save;
    if (patch) drawPlant(s, patch.seed, Math.min(1, patch.growth / PLANTS[patch.seed].days), 41, GROUND, time, app.now());
    if (swinging) {
      const seat = swingSeat(GROUND, time);
      drawPet(s, app.pet, seat.x, seat.y + 2, { mood: 'happy', scale: 1 });
    } else {
      const at = playing ? Math.sin(time / 380) * 26 : Math.sin(time / 2600) * 9;
      const hop = playing ? Math.abs(Math.sin(time / 130)) * 7 : Math.floor(time / 500) % 2;
      // Next to the plant there's only room for a small one.
      drawPet(s, app.pet, patch ? 61 + at / 2 : 48 + at, GROUND - hop, { mood: playing ? 'happy' : undefined, look: Math.cos(time / (playing ? 380 : 2600)) > 0 ? 1 : -1, scale: patch ? 1 : 2 });
    }
    if (playing) for (let i = 0; i < 2; i++) s.sprite(HEART, 30 + i * 32, 40 - ((time / 40 + i * 13) % 22));
    s.centered(this.title, 3);
    if (this.found) {
      const sprite = BOOK_SPRITES[this.found.item];
      s.rect(38, 19, 21, 17, false);
      s.sprite(sprite, 48 - sprite[0]!.length / 2, 27 - sprite.length / 2);
    }
    s.rect(0, 86, WIDTH, 10, false);
    s.centered(t().home.keys.garden, 88);
  }

  /** Shown once the pet has run about for a while. */
  private get found() {
    return this.playing < 2600 ? this.find : null;
  }

  private get title(): string {
    const { found } = this;
    const words = t().book;
    return !found ? t().home.garden : found.fresh ? words.fresh(words.names[found.item]) : words.found(words.names[found.item]);
  }

  describe(): string {
    return `${this.title}. ${t().home.keys.garden}`;
  }
}
