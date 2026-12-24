import { drawArt } from '../art';
import type { App } from '../app/app';
import type { TuneName } from '../app/music';
import { drawPlant, PLANTS } from '../app/patch';
import { SEEDS } from '../app/save';
import { ListScene, type Scene } from '../app/scenes';
import { onSale, seasonAt } from '../app/seasons';
import { isChristmas } from '../app/wardrobe';
import { drawBuild } from '../display/builds';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { HEART, TROPHY } from '../display/sprites';
import { drawFamilyTree, drawYard, drawYardFeast, drawYardItem } from '../display/yard-view';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { GARDEN_HAPPY } from '../sim/config';
import { cheer, isAlive, type Pet } from '../sim/pet';
import { tidyYard, toggleYard, YARD_ITEMS, yardPrice, yardSeason, type YardItem } from '../yard';
import type { FamilyClient } from './client';
import { guestPet } from './guest';
import { huntYear, weekendOf, yardDay, type Member } from './protocol';
import { openCircus } from './circus';
import { EggHuntScene } from './egg-hunt';
import { GardenBedScene } from './garden';
import { HideScene, isSnowy } from './yard-game';

const FLOOR = 74;
/** Everyone has this much of the yard. */
const PLOT = 72;
/** Where the three things stand, in the order they were brought. */
const PLACES = [15, 57, 36];
const GREET_MS = 3200;
const WATER_MS = 1800;
/** No glass over the plants here, even in winter: it would hide too much. */
const SUMMER = Date.UTC(2026, 6, 1);
/** How long the latest thing built together stays by the tree. */
const BUILT_WEEKS = 3;

/** What stands in a plot, back to front. */
function drawThings(s: Screen, items: readonly YardItem[], left: number, time: number, now: number): void {
  [...items].map((item, i) => [item, PLACES[i]!] as const).reverse().forEach(([item, at]) => drawYardItem(s, item, left + at, FLOOR, time, now));
}

/** A long yard with a tree in common, and then a corner for everyone in the family. */
export class YardScene implements Scene {
  readonly tune: TuneName = 'yard';
  private time = 0;
  /** How far along the view has got, on its way to the chosen plot. */
  private from = -(WIDTH - PLOT) / 2;
  private greeting = 0;
  private shaking = 0;
  private watering = 0;

  /** `at` counts from the common tree, which is 0. */
  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly back: () => void, private at = 0) {
    this.from = this.target;
  }

  private get members(): Member[] {
    return this.family.members;
  }

  private get member(): Member | null {
    return this.at === 0 ? null : this.members[this.at - 1] ?? null;
  }

  private isMine(member: Member): boolean {
    return member.id === this.app.save.family?.id;
  }

  private get target(): number {
    return this.at * PLOT - (WIDTH - PLOT) / 2;
  }

  /** One's own pet as it is, not as it was when the family last heard of it. */
  private petOf(member: Member): Pet {
    return this.isMine(member) ? this.app.pet : guestPet(member);
  }

  private isAway(member: Member): boolean {
    return this.isMine(member) ? this.app.onHoliday : member.card.away === true;
  }

  press(button: Button): void {
    const { app, member } = this;
    if (button === 'C') {
      app.beep('click');
      return this.back();
    }
    if (button === 'A') {
      this.greeting = 0;
      this.at = (this.at + 1) % (this.members.length + 1);
      return app.beep('click');
    }
    if (!member) return this.openCommon();
    if (this.isMine(member)) {
      app.beep('confirm');
      const { at } = this;
      return app.go(new YardShopScene(app, () => app.go(new YardScene(app, this.family, this.back, at))));
    }
    if (this.greeting <= 0) this.choose(member);
  }

  /** What the family does together under its tree. */
  private openCommon(): void {
    const { app, family } = this;
    const words = t().yard;
    app.beep('confirm');
    const here = () => app.go(new YardScene(app, family, this.back));
    const open = (index = 0): void => {
      const hunting = huntYear(yardDay(app.now())) !== null;
      app.go(new ListScene(app, words.common, here, [
        ...(hunting ? [{
          label: t().hunt.title,
          run: () => {
            const { pet } = app;
            const { refusals } = t();
            const why = app.onHoliday ? t().holiday.away : pet.stage === 'egg' ? refusals['STILL AN EGG'] : !isAlive(pet) ? refusals.GONE : pet.sleep !== 'awake' ? refusals.ASLEEP : null;
            if (why) { app.say(why); return app.beep('refuse'); }
            app.beep('confirm');
            app.go(new EggHuntScene(app, family, open));
          },
        }] : []),
        { label: t().circus.title, run: () => { app.beep('confirm'); openCircus(app, family, () => open(hunting ? 1 : 0)); } },
        { label: t().garden.title, run: () => { app.beep('confirm'); app.go(new GardenBedScene(app, family, () => open(hunting ? 2 : 1))); } },
        { label: words.shake, run: () => { app.go(this); this.shaking = 1500; app.beep('good'); } },
      ], index));
    };
    open();
  }

  /** What to do in a neighbour's corner. */
  private choose(member: Member): void {
    const { app, family } = this;
    const why = this.whyNot(member);
    if (why) {
      app.say(why);
      return app.beep('refuse');
    }
    app.beep('confirm');
    const again = () => app.go(new YardScene(app, family, this.back, this.at));
    app.go(new ListScene(app, member.nick, again, [
      { label: t().yard.greet, run: () => { app.go(this); this.greet(); } },
      { label: isSnowy(app.now()) ? t().hide.snow : t().hide.title, run: () => { app.beep('confirm'); app.go(new HideScene(app, family, member, again)); } },
      ...(family.thirsty(member) ? [{
        label: t().favours.water,
        run: () => {
          family.water(member);
          app.go(this);
          this.watering = WATER_MS;
          app.beep('good');
        },
      }] : []),
    ]));
  }

  /** What keeps the two pets from meeting just now. */
  private whyNot(member: Member): string | null {
    const { app } = this;
    const { pet } = app;
    const { refusals } = t();
    return app.onHoliday || member.card.away ? t().holiday.away
      : pet.stage === 'egg' || member.card.stage === 'egg' ? refusals['STILL AN EGG']
        : !isAlive(pet) || member.card.stage === 'dead' ? refusals.GONE
          : pet.sleep !== 'awake' ? refusals.ASLEEP : null;
  }

  private greet(): void {
    const { app } = this;
    const { pet } = app;
    this.greeting = GREET_MS;
    app.beep('good');
    const { yard } = app.save;
    if (yard.day === app.today) return;
    app.update({ yard: { ...yard, day: app.today }, pet: cheer(pet, GARDEN_HAPPY) });
  }

  tick(ms: number): void {
    this.time += ms;
    this.greeting = Math.max(0, this.greeting - ms);
    this.shaking = Math.max(0, this.shaking - ms);
    this.watering = Math.max(0, this.watering - ms);
    // Someone may have left the family meanwhile.
    if (this.at > this.members.length) this.at = 0;
    this.from += (this.target - this.from) * Math.min(1, ms / 170);
    if (Math.abs(this.target - this.from) < 0.5) this.from = this.target;
  }

  /** Goals reached together, by which the tree has grown. */
  private get goals(): number {
    const { wonWeeks, weekends } = this.app.save;
    return wonWeeks.length + weekends.won.length;
  }

  private drawCommon(s: Screen, left: number): void {
    const { app, time } = this;
    const latest = Math.max(...app.save.weekends.won, -1);
    const built = latest >= 0 && (this.family.view?.week ?? 0) - latest <= BUILT_WEEKS ? weekendOf(latest) : null;
    // Last week's best drawing, on a post of its own.
    const { frame } = this.family;
    drawFamilyTree(s, left + (frame ? 19 : built ? 24 : 36), FLOOR, Math.min(6, this.goals), this.members.length, time, this.shaking > 0);
    if (built) drawBuild(s, built, 1, time, left + 56, FLOOR, 0.45);
    if (!frame) return;
    s.rect(left + 57, FLOOR - 40, 1, 40);
    s.frame(left + 40, FLOOR - 58, 34, 34);
    drawArt(s, frame.art, left + 41, FLOOR - 57, 1);
  }

  /** Whatever grows in the member's garden can be seen, and watered, here. */
  private drawPlant(s: Screen, member: Member, x: number): void {
    const { patch } = this.app.save;
    const plant = this.isMine(member) ? patch && { ...patch } : member.card.plant;
    const seed = SEEDS.find((known) => known === plant?.seed);
    if (!seed) return;
    drawPlant(s, seed, Math.min(1, plant!.growth / PLANTS[seed].days), x, FLOOR, this.time, SUMMER);
    if (this.watering > 0 && member === this.member) for (let i = 0; i < 8; i++) s.rect(x - 7 + (i % 4) * 4, FLOOR - 38 + ((this.time / 16 + i * 9) % 34), 1, 3);
  }

  private drawPlot(s: Screen, member: Member, left: number, i: number): void {
    const { time, app } = this;
    const mine = this.isMine(member);
    drawThings(s, mine ? app.save.yard.placed : tidyYard(member.card.yard), left, time, app.now());
    this.drawPlant(s, member, left + 25);
    // The latest tournament's trophy stays with its winner until the next one.
    const { cup } = this.family;
    if (cup && !cup.running && cup.winners.includes(member.id)) s.sprite(TROPHY, left + 60, FLOOR - 10 - TROPHY.length);
    if (this.isAway(member)) {
      // A sign to say where it is.
      const { away } = t().holiday;
      const w = away.length * 4 + 3;
      s.rect(left + 36, FLOOR - 12, 1, 12);
      s.rect(left + 36 - w / 2, FLOOR - 20, w, 9, false);
      s.frame(Math.round(left + 36 - w / 2), FLOOR - 20, w, 9);
      s.text(away, Math.round(left + 36 - w / 2) + 2, FLOOR - 18);
      return;
    }
    const pet = this.petOf(member);
    const greeted = this.greeting > 0 && member === this.member;
    // On a visit to someone else, it isn't at home.
    if (mine && this.greeting > 0) return;
    const still = pet.stage === 'egg' || pet.stage === 'dead' || pet.sleep !== 'awake';
    const phase = time / 2300 + i * 1.7;
    const x = left + 36 + (still ? 0 : greeted ? 8 : Math.sin(phase) * 13);
    const hop = still ? 0 : greeted && this.greeting < GREET_MS - 900 ? Math.abs(Math.sin(time / 140)) * 6 : Math.floor(time / 400 + i) % 2;
    drawPet(s, pet, x, FLOOR - hop, { ...(greeted && { mood: 'happy' as const }), look: greeted ? -1 : Math.cos(phase) > 0 ? 1 : -1 });
    if (!greeted) return;
    const arrived = Math.min(1, (GREET_MS - this.greeting) / 900);
    drawPet(s, app.pet, left - 14 + arrived * 31, FLOOR - (arrived < 1 ? Math.floor(time / 130) % 2 * 2 : Math.abs(Math.sin(time / 140 + 1)) * 6), { mood: 'happy', look: 1 });
    if (arrived === 1) for (let k = 0; k < 3; k++) s.sprite(HEART, left + 24 + k * 9, FLOOR - 28 - ((time / 45 + k * 8) % 20));
  }

  private get title(): string {
    const { member } = this;
    return member ? member.nick : t().yard.tree(this.goals);
  }

  private get keys(): string {
    const { keys } = t().yard;
    return !this.member ? keys.tree : this.isMine(this.member) ? keys.mine : keys.other;
  }

  draw(s: Screen): void {
    const { app, time, from, members } = this;
    drawYard(s, from, FLOOR, time, app.now(), members.length + 1, PLOT, app.sky);
    const season = seasonAt(app.now()) ?? (isChristmas(app.now()) ? 'christmas' : null);
    if (season) drawYardFeast(s, season, from, FLOOR, time);
    const left = (i: number) => Math.round(i * PLOT - from);
    if (left(0) > -PLOT) this.drawCommon(s, left(0));
    members.forEach((member, i) => { const x = left(i + 1); if (x > -PLOT && x < WIDTH) this.drawPlot(s, member, x, i); });
    s.rect(0, 0, WIDTH, 10, false);
    s.centered(t().yard.title, 3);
    s.rect(0, FLOOR + 1, WIDTH, WIDTH, false);
    s.centered(this.title, 78);
    s.centered(this.keys, 88);
  }

  describe(): string {
    const { member } = this;
    const things = !member ? '' : (this.isMine(member) ? this.app.save.yard.placed : tidyYard(member.card.yard)).map((item) => t().yard.names[item]).join(', ');
    return `${t().yard.title}: ${this.title}${things && ` (${things})`}. ${this.keys}`;
  }
}

/** Things to bring to the yard, tried out in one's own corner. */
class YardShopScene implements Scene {
  private page = 0;
  private time = 0;

  constructor(private readonly app: App, private readonly back: () => void) {}

  private get item(): YardItem {
    return YARD_ITEMS[this.page]!;
  }

  press(button: Button): void {
    const { app, item } = this;
    if (button !== 'B') {
      app.beep('click');
      if (button === 'C') return this.back();
      this.page = (this.page + 1) % YARD_ITEMS.length;
      return;
    }
    const { yard, coins } = app.save;
    const refuse = (text: string) => { app.say(text); app.beep('refuse'); };
    if (yard.owned.includes(item)) {
      app.update({ yard: { ...yard, placed: toggleYard(yard.placed, item) } });
      app.beep('confirm');
    } else {
      if (!onSale(yardSeason(item), app.now())) return refuse(t().home.notNow);
      if (coins < yardPrice(item)) return refuse(t().home.broke);
      app.update({ coins: coins - yardPrice(item), yard: { ...yard, owned: [...yard.owned, item], placed: toggleYard(yard.placed, item) } });
      app.beep('good');
    }
    app.tellFamily();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  private get note(): string {
    const words = t().home;
    const { yard, coins } = this.app.save;
    const season = yardSeason(this.item);
    if (yard.owned.includes(this.item)) return yard.placed.includes(this.item) ? words.on : words.off;
    return onSale(season, this.app.now()) ? words.price(yardPrice(this.item), coins) : words.seasons[season!];
  }

  private get title(): string {
    return `${t().yard.names[this.item]} ${this.page + 1}/${YARD_ITEMS.length}`;
  }

  private get keys(): string {
    const { yard } = this.app.save;
    const { keys } = t().home;
    return !yard.owned.includes(this.item) ? keys.buy : yard.placed.includes(this.item) ? keys.away : keys.put;
  }

  draw(s: Screen): void {
    const { app, item, time } = this;
    const { placed } = app.save.yard;
    const left = (WIDTH - PLOT) / 2;
    drawYard(s, PLOT - left, FLOOR, time, app.now(), 2, PLOT, app.sky);
    drawThings(s, placed.includes(item) ? placed : toggleYard(placed, item), left, time, app.now());
    s.rect(0, 0, WIDTH, 17, false);
    s.centered(this.title, 3);
    s.centered(this.note, 11);
    s.rect(0, FLOOR + 1, WIDTH, WIDTH, false);
    s.centered(this.keys, 88);
  }

  describe(): string {
    return `${this.title}: ${this.note}. ${this.keys}`;
  }
}
