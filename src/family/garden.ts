import type { App } from '../app/app';
import { drawPlant } from '../app/patch';
import type { Scene } from '../app/scenes';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { STAR, SUN } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { CROP_COINS, GARDEN_HAPPY } from '../sim/config';
import { cheer, isAlive } from '../sim/pet';
import type { FamilyClient } from './client';
import { gardenAt } from './protocol';

const FLOOR = 62;
const WATER_MS = 1700;
const HARVEST_MS = 1500;
/** The pumpkin needs no glass over it. */
const SUMMER = Date.UTC(2026, 6, 1);
/** Waterings for each member that make the biggest crop. */
export const WATERINGS_EACH = 20;
/** 0 for a small crop, 1 for a good one and 2 for a great one. */
export const cropSize = (total: number, goal: number): number => (total >= goal ? 2 : total * 3 >= goal ? 1 : 0);

/** Vegetables seen from the side, roots and all. `part` is how far they have grown, from 0 to 1. */
export function drawGarden(s: Screen, part: number, time: number, bare = false): void {
  s.rect(0, FLOOR, WIDTH, 1);
  s.rect(0, 80, WIDTH, 1);
  for (let i = 0; i < 26; i++) s.set((i * 37) % WIDTH, FLOOR + 3 + ((i * 11) % 14));
  if (bare) return;
  const sway = Math.round(Math.sin(time / 700));
  // Carrots, with their feathery tops.
  for (const x of [6, 15]) {
    const long = Math.round(2 + part * 12);
    for (let j = 0; j < long; j++) { const w = Math.max(0, Math.round((1 - j / long) * (1 + part * 2))); s.rect(x - w, FLOOR + 1 + j, w * 2 + 1, 1, j === 0 || w === 0); s.set(x - w, FLOOR + 1 + j); s.set(x + w, FLOOR + 1 + j); }
    for (let i = 0; i < 2 + part * 8; i++) for (const side of [-1, 0, 1]) if (side === 0 || i % 2) s.set(x + side * Math.round(i * 0.5) + (i > 5 ? sway : 0), FLOOR - 1 - i);
  }
  // Peas climb up a stick.
  const tall = 4 + Math.round(part * 22);
  s.rect(27, FLOOR - 28, 1, 28);
  for (let i = 0; i < tall; i++) s.set(27 + Math.round(Math.sin(i / 2.2) * 3), FLOOR - 1 - i);
  for (let i = 5; i < tall - 2; i += 6) { const side = i % 12 === 5 ? 1 : -1; s.rect(side > 0 ? 29 : 22, FLOOR - 1 - i, 4, 2); if (part > 0.6) s.rect(side > 0 ? 30 : 21, FLOOR + 1 - i, 5, 1); }
  // Potatoes, a few more of them as time goes by.
  for (let i = 0; i < 3 + part * 7; i++) for (const side of [-1, 1]) s.set(41 + side * Math.round(i * 0.7), FLOOR - 1 - Math.round(i * 0.8));
  if (part > 0.7) for (const [dx, up] of [[-4, 9], [4, 9], [0, 7]] as const) { s.rect(41 + dx - 1, FLOOR - up, 3, 1); s.rect(41 + dx, FLOOR - up - 1, 1, 3); }
  const spuds = [[37, 5], [44, 8], [39, 12], [46, 3]] as const;
  spuds.slice(0, Math.round(part * 4)).forEach(([x, down]) => { s.rect(x - 2, FLOOR + down, 5, 4, false); s.rect(x - 1, FLOOR + down - 1, 3, 1); s.rect(x - 1, FLOOR + down + 4, 3, 1); s.rect(x - 2, FLOOR + down, 1, 4); s.rect(x + 2, FLOOR + down, 1, 4); });
  drawPlant(s, 'pumpkin', part, 84, FLOOR, time, SUMMER);
}

/** The vegetable garden the family shares: sown in April, watered by everyone, and harvested from July on. */
export class GardenBedScene implements Scene {
  private time = 0;
  private watering = 0;
  private picking = -1;
  private paid = 0;
  /** Who has watered it, instead of the garden itself. */
  private listing = false;
  private asking = false;

  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly back: () => void) {
    void family.askYard({});
  }

  private get season() {
    return gardenAt(this.app.now());
  }

  private get goal(): number {
    return Math.max(1, this.family.members.length) * WATERINGS_EACH;
  }

  private get total(): number {
    return this.family.waterings.reduce((sum, { count }) => sum + count, 0);
  }

  private get harvested(): boolean {
    return this.app.save.spring.harvested === this.season.year;
  }

  press(button: Button): void {
    const { app, family } = this;
    if (this.watering > 0 || (this.picking >= 0 && this.picking < HARVEST_MS)) return;
    if (button === 'C' || (button === 'A' && this.season.phase === 'rest')) {
      if (button === 'A') return;
      app.beep('click');
      return this.back();
    }
    if (button === 'A') {
      this.listing = !this.listing;
      return app.beep('click');
    }
    if (this.season.phase === 'rest') return;
    const refuse = (text: string) => { app.say(text); app.beep('refuse'); };
    if (!isAlive(app.pet)) return refuse(t().refusals[app.pet.stage === 'egg' ? 'STILL AN EGG' : 'GONE']);
    if (app.pet.sleep !== 'awake') return refuse(t().refusals.ASLEEP);
    if (app.onHoliday) return refuse(t().holiday.away);
    if (!family.yardKnown) return refuse(t().family.offline);
    this.listing = false;
    if (this.season.phase === 'ripe') {
      if (this.harvested) return refuse(t().garden.gone);
      this.picking = 0;
      this.paid = CROP_COINS[cropSize(this.total, this.goal)]!;
      app.update({ spring: { ...app.save.spring, harvested: this.season.year }, coins: app.save.coins + this.paid, pet: cheer(app.pet, GARDEN_HAPPY * 2) });
      return app.beep('fanfare');
    }
    if (family.wateredToday) return refuse(t().family.tomorrow);
    if (this.asking) return;
    this.asking = true;
    void family.askYard({ water: true }).then((trouble) => {
      this.asking = false;
      if (trouble) return refuse(t().family.offline);
      this.watering = WATER_MS;
      app.setPet(cheer(app.pet, GARDEN_HAPPY));
      app.did('water');
      app.beep('good');
    });
  }

  tick(ms: number): void {
    this.time += ms;
    this.watering = Math.max(0, this.watering - ms);
    if (this.picking >= 0) this.picking += ms;
  }

  private get note(): string {
    const words = t().garden;
    const { family } = this;
    if (this.season.phase === 'rest') return words.rest;
    if (this.picking >= 0) return t().life.coins(this.paid);
    if (!family.yardKnown) return family.offline ? t().family.offline : t().story.wait;
    if (this.season.phase === 'ripe') return this.harvested ? words.gone : words.sizes[cropSize(this.total, this.goal)]!;
    return family.wateredToday ? words.watered : words.thirsty;
  }

  private get keys(): string {
    const { keys } = t().garden;
    const { phase } = this.season;
    return phase === 'rest' ? t().keys.back : phase === 'grow' ? keys.grow : this.harvested ? keys.gone : keys.ripe;
  }

  draw(s: Screen): void {
    const words = t().garden;
    const { app, time, watering, family } = this;
    const { phase } = this.season;
    s.centered(words.title, 3);
    s.centered(this.keys, 88);
    if (this.listing && phase !== 'rest') {
      s.rect(4, 10, WIDTH - 8, 1);
      const rows = [...family.waterings].filter(({ count }) => count > 0).sort((a, b) => b.count - a.count).slice(0, 7);
      if (!rows.length) s.centered(words.nobody, 44);
      rows.forEach(({ member, count }, i) => { s.text(family.nameOf(member), 10, 17 + i * 9); s.text(String(count), 86 - String(count).length * 4, 17 + i * 9); });
      return;
    }
    s.centered(this.note, 11);
    const bare = phase === 'rest' || this.harvested;
    const { total, goal } = this;
    drawGarden(s, Math.min(1, 0.08 + (0.92 * total) / goal), time, bare);
    if (!bare && phase === 'grow') {
      s.frame(16, 18, 64, 5);
      s.rect(17, 19, Math.round(62 * Math.min(1, total / goal)), 3);
    }
    if (phase === 'rest') s.centered(words.when, 24);
    if (bare && phase === 'ripe') s.sprite(SUN, 76, 22);
    if (watering > 0) for (let i = 0; i < 26; i++) s.rect(4 + ((i * 29) % 88), 26 + ((time / 14 + i * 13) % 34), 1, 3);
    if (this.picking >= 0) for (let i = 0; i < 6; i++) s.sprite(STAR, 45 + Math.cos(time / 300 + i) * 30, 36 + Math.sin(time / 300 + i) * 10);
    // The gardener walks between the rows.
    if (isAlive(app.pet)) {
      const glad = watering > 0 || this.picking >= 0;
      const x = bare ? 48 : 61;
      drawPet(s, app.pet, x, FLOOR - (glad ? Math.abs(Math.sin(time / 150)) * 5 : Math.floor(time / 500) % 2), { ...(glad && { mood: 'happy' as const }), look: -1 });
    }
  }

  describe(): string {
    const words = t().garden;
    if (this.listing) return `${words.title}: ${this.family.waterings.map(({ member, count }) => `${this.family.nameOf(member)} ${count}`).join(', ') || words.nobody}. ${this.keys}`;
    return `${words.title}: ${this.note}${this.season.phase === 'rest' ? ` ${words.when}` : ` ${this.total}/${this.goal}`}. ${this.keys}`;
  }
}
