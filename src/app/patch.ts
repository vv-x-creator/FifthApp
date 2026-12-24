import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { cheer } from '../sim/pet';
import type { App } from './app';
import { SEEDS, type Seed } from './save';
import type { Scene } from './scenes';

const FLOOR = 74;
const SEED_PRICE = 3;
/** How many days each needs watering, and what it's worth in the end. */
export const PLANTS: Record<Seed, { days: number; pays: number }> = {
  strawberry: { days: 3, pays: 10 }, sunflower: { days: 4, pays: 15 }, pumpkin: { days: 6, pays: 25 },
};
const HARVEST_HAPPY = 12;
const WATERING_MS = 1600;

const isWinter = (now: number) => { const month = new Date(now).getMonth(); return month === 11 || month <= 2; };

/** A plant from sprout to ripe. In winter it lives under glass. */
export function drawPlant(s: Screen, seed: Seed, part: number, x: number, floor: number, time: number, now: number, scale = 1): void {
  const sway = Math.sin(time / 900) * part;
  const rect = (dx: number, up: number, w: number, h: number, on = true) => s.rect(x + dx * scale, floor - up * scale, w * scale, h * scale, on);
  const leaf = (dx: number, up: number, side: number) => { rect(dx + (side > 0 ? 1 : -3), up, 3, 1); rect(dx + (side > 0 ? 2 : -3), up + 1, 2, 1); };
  rect(-6, 1, 13, 1);
  rect(-4, 2, 9, 1);
  if (part <= 0) { rect(0, 3, 1, 1); }
  else switch (seed) {
    case 'sunflower': {
      const tall = 4 + part * 15;
      for (let i = 0; i < tall; i++) rect(Math.round((sway * i) / tall), 2 + i, 1, 1);
      if (part > 0.2) leaf(0, 6, 1);
      if (part > 0.45) leaf(0, 10, -1);
      const top = Math.round(tall) + 2;
      const lean = Math.round(sway);
      if (part >= 1) { rect(lean - 2, top + 5, 5, 7); rect(lean - 3, top + 4, 7, 5); rect(lean - 1, top + 3, 3, 3, false); rect(lean, top + 2, 1, 1); rect(lean - 4, top + 2, 1, 1); rect(lean + 4, top + 2, 1, 1); }
      else if (part > 0.6) rect(lean - 1, top + 2, 3, 3);
      else leaf(lean, top, 1);
      break;
    }
    case 'strawberry': {
      const wide = 2 + part * 6;
      for (const side of [-1, 1]) for (let i = 0; i < wide; i++) rect(side * i, 3 + Math.round(Math.sin((i / wide) * Math.PI) * (2 + part * 4)), 1, 2);
      rect(-1, 5 + part * 3, 3, 1); rect(0, 7 + part * 3, 1, 3);
      if (part > 0.6) for (const dx of [-7, -2, 4]) { if (part >= 1) { rect(dx, 5, 4, 2); rect(dx + 1, 3, 2, 1); } else rect(dx + 1, 5, 2, 2); }
      break;
    }
    case 'pumpkin': {
      for (let i = 0; i < 4 + part * 6; i++) rect(-4 - i, 2 + Math.round(Math.abs(Math.sin(i / 2)) * 2), 1, 1);
      leaf(-6, 4, -1);
      const r = Math.round(1 + part * 7);
      const high = r * 0.75;
      const inside = (i: number, j: number) => (i / (r + 0.5)) ** 2 + ((j - high) / (high + 0.5)) ** 2 <= 1;
      for (let j = 0; j <= high * 2; j++) {
        for (let i = -r; i <= r; i++) {
          if (!inside(i, j)) continue;
          const edge = !inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1);
          // Ribs, once there's room for them.
          rect(1 + i, 2 + j, 1, 1, edge || (r > 4 && (i === 0 || Math.abs(i) === r - 3)));
        }
      }
      rect(1, 4 + Math.round(high * 2), 1, 2);
    }
  }
  if (isWinter(now)) {
    const h = 23;
    for (const side of [-11, 11]) rect(side, h, 1, h);
    for (let i = 0; i <= 11; i++) for (const side of [-1, 1]) rect(side * (11 - i), h + Math.round(i / 2), 1, 1);
    if (scale > 1) { rect(8, 20, 1, 5); rect(7, 17, 1, 3); }
  }
}

/** A corner of the garden where something grows, a little on every day it's watered. A day missed costs only time. */
export class PatchScene implements Scene {
  private chosen = 0;
  private time = 0;
  private watering = 0;
  private picked: number | null = null;

  constructor(private readonly app: App, private readonly back: () => void) {}

  private get patch() {
    return this.app.save.patch;
  }
  private get ripe(): boolean {
    const { patch } = this;
    return patch !== null && patch.growth >= PLANTS[patch.seed].days;
  }

  press(button: Button): void {
    const { app, patch } = this;
    if (this.watering > 0) return;
    if (button === 'C') {
      app.beep('click');
      return this.back();
    }
    if (!patch) {
      this.picked = null;
      if (button === 'A') {
        this.chosen = (this.chosen + 1) % SEEDS.length;
        return app.beep('click');
      }
      if (app.save.coins < SEED_PRICE) {
        app.say(t().home.broke);
        return app.beep('refuse');
      }
      app.update({ coins: app.save.coins - SEED_PRICE, patch: { seed: SEEDS[this.chosen]!, growth: 0, day: 0 } });
      return app.beep('confirm');
    }
    if (button === 'A') return;
    if (this.ripe) {
      this.picked = PLANTS[patch.seed].pays;
      app.update({ patch: null, coins: app.save.coins + this.picked, pet: cheer(app.pet, HARVEST_HAPPY) });
      app.beep('fanfare');
      app.collect(patch.seed);
      return;
    }
    if (patch.day === app.today) {
      app.say(t().family.tomorrow);
      return app.beep('refuse');
    }
    this.watering = WATERING_MS;
    app.update({ patch: { ...patch, growth: patch.growth + 1, day: app.today } });
    app.beep('good');
    app.did('water');
    app.tellFamily();
  }

  tick(ms: number): void {
    this.time += ms;
    this.watering = Math.max(0, this.watering - ms);
    if (this.app.pet.sleep !== 'awake') this.app.home();
  }

  private get title(): string {
    const words = t().patch;
    return this.picked !== null ? words.harvested : words.names[this.patch?.seed ?? SEEDS[this.chosen]!];
  }

  private get note(): string {
    const words = t().patch;
    const { patch, app } = this;
    if (this.picked !== null) return t().life.coins(this.picked);
    if (!patch) return t().home.price(SEED_PRICE, app.save.coins);
    if (this.ripe) return words.ripe;
    return patch.day === app.today ? words.watered : words.grows(PLANTS[patch.seed].days - patch.growth);
  }

  private get keys(): string {
    const { keys } = t().patch;
    return !this.patch ? keys.sow : this.ripe ? keys.harvest : keys.water;
  }

  draw(s: Screen): void {
    const { app, time, patch, watering } = this;
    const now = app.now();
    s.centered(this.title, 3);
    s.centered(this.note, 11);
    s.rect(0, FLOOR, WIDTH, 1);
    // While it's being watered it still has its old size, and then it stretches.
    const grown = patch ? Math.max(0, patch.growth - Math.min(1, watering / (WATERING_MS / 2))) / PLANTS[patch.seed].days : 1;
    if (this.picked === null) drawPlant(s, patch?.seed ?? SEEDS[this.chosen]!, Math.min(1, grown), 64, FLOOR, time, now, 2);
    if (watering > WATERING_MS / 2) {
      // A watering can, tipped over.
      s.frame(30, 32, 13, 10);
      for (let i = 0; i < 8; i++) s.rect(43 + i, 36 - i / 2, 2, 2);
      s.frame(25, 34, 6, 6);
      for (let i = 0; i < 9; i++) s.rect(50 + (i % 4) * 4, 34 + ((time / 18 + i * 9) % 34), 1, 3);
    }
    const glad = this.picked !== null || this.ripe || watering > 0;
    drawPet(s, app.pet, 19, FLOOR - (glad ? Math.abs(Math.sin(time / 180)) * 5 : 0), { ...(glad && { mood: 'happy' }), look: 1, scale: 1 });
    s.centered(this.keys, 88);
  }

  describe(): string {
    return `${this.title}: ${this.note}. ${this.keys}`;
  }
}
