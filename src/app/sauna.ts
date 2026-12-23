import { sway } from '../display/dizzy';
import { noise } from '../display/moments';
import { drawPet, petPixels } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { HEART, LADLE, BEER, STAR } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { afterSauna, drunkenness } from '../sim/pet';
import type { App } from './app';
import { Interlude } from './interlude';
import type { Scene } from './scenes';

const FLOOR = 79;
const BENCH = 62;
/** The heat, 0-100, settles here if nobody throws water. */
const IDLE = 40;
const COOLING = 3.2; // a second
const LOYLY = 17;
export const COSY = { from: 50, to: 82 };
export const TOO_HOT = 94;
/** Time in a cosy heat that makes a perfect sauna. */
const PERFECT_MS = 15_000;
/** Leaves by itself if the phone is put down. */
const ALONE_MS = 60_000;
const THROW_MS = 500;
const SIP_MS = 1800;

/** Throw water on the stones to keep it cosy. Too much, and it's all over at once. */
export class SaunaScene implements Scene {
  readonly busy = true;
  heat = 30;
  private time = 0;
  private cosyFor = 0;
  private quietFor = 0;
  /** When water was last thrown, and beer last sipped. */
  private thrown = -Infinity;
  private sipped = -Infinity;

  constructor(private readonly app: App) {}

  /** Beer is for adults with a grown-up pet. Nobody else is told about it. */
  private get beer(): boolean {
    return this.app.save.adult === true && this.app.pet.stage === 'adult';
  }

  press(button: Button): void {
    const { app } = this;
    this.quietFor = 0;
    if (button === 'C') return this.leave(false);
    if (button === 'A') {
      if (this.time - this.thrown < THROW_MS) return;
      this.thrown = this.time;
      // Alcohol and heat don't mix.
      this.heat += LOYLY * (drunkenness(app.pet) === 'sober' ? 1 : 1.35);
      app.beep('hiss');
      return;
    }
    if (!this.beer || this.time - this.sipped < SIP_MS || !app.do('drink')) return;
    this.sipped = this.time;
  }

  tick(ms: number): void {
    const { app } = this;
    this.time += ms;
    this.quietFor += ms;
    const change = (COOLING * ms) / 1000;
    this.heat = this.heat > IDLE ? Math.max(IDLE, this.heat - change) : Math.min(IDLE, this.heat + change);
    if (this.heat >= COSY.from && this.heat <= COSY.to) this.cosyFor += ms;
    if (this.heat >= TOO_HOT) return this.leave(true);
    if (app.pet.sleep !== 'awake' && this.time - this.sipped > SIP_MS) {
      app.home();
      if (drunkenness(app.pet) === 'out') app.say(t().notices.out);
      return;
    }
    if (this.quietFor > ALONE_MS) this.leave(false);
  }

  private leave(tooHot: boolean): void {
    const { app } = this;
    const comfort = Math.min(1, this.cosyFor / PERFECT_MS);
    app.setPet(afterSauna(app.pet, tooHot ? comfort / 4 : comfort));
    app.beep(tooHot ? 'bad' : 'good');
    app.go(tooHot ? new TooHotScene(app) : new DipScene(app, comfort));
  }

  draw(s: Screen): void {
    const { time, heat } = this;
    const { pet } = this.app;
    // Boards on the wall.
    for (let y = 8; y < BENCH; y += 9) for (let x = 0; x < WIDTH; x += 3) s.set(x + (y % 2), y);
    s.rect(0, BENCH, 58, 3);
    s.rect(6, BENCH + 3, 2, FLOOR - BENCH - 3);
    s.rect(49, BENCH + 3, 2, FLOOR - BENCH - 3);
    s.rect(0, FLOOR, WIDTH, 1);

    const hot = heat > COSY.to;
    const pant = hot && Math.floor(time / 200) % 2 === 0;
    const sipping = time - this.sipped < SIP_MS;
    drawPet(s, { ...pet, sleep: 'awake' }, 28, BENCH, {
      mood: pant || sipping ? 'eating' : hot ? 'sad' : heat >= COSY.from ? 'happy' : 'neutral', look: 1, scale: 2,
    });
    if (heat > COSY.from) {
      // Drops of sweat run down faster the hotter it gets.
      for (let i = 0; i < (hot ? 4 : 2); i++) s.rect(i % 2 ? 48 : 7, 36 + ((time / (hot ? 40 : 90) + i * 11) % 22), 1, 2);
    }
    if (sipping) {
      const y = 45 - (Math.floor(time / 250) % 2) * 2;
      s.sprite(BEER, 46, y);
      s.rect(47, y + 1 + Math.min(4, Math.floor((time - this.sipped) / 400)), 5, 1);
      for (let i = 0; i < 6; i++) s.set(47 + (i * 2) % 5, y + 5 - (i % 3)); // bubbles
    }

    // The stove and its stones.
    s.frame(67, 60, 24, FLOOR - 60);
    s.rect(72, 67, 14, 6);
    for (let i = 0; i < 6; i++) if ((Math.floor(time / 130) + i * 5) % 3) s.rect(73 + i * 2, 70 - ((Math.floor(time / 130) + i) % 2), 1, 2, false);
    for (const [x, y] of [[67, 56], [73, 55], [79, 56], [85, 55], [70, 52], [76, 51], [82, 52]] as const) {
      s.rect(x + 1, y, 4, 5);
      s.rect(x, y + 1, 6, 3);
      s.set(x + 2, y + 1, false);
    }

    const since = time - this.thrown;
    if (since < THROW_MS) {
      const across = since / THROW_MS;
      s.sprite(LADLE, 50, 34);
      for (let i = 0; i < 5; i++) s.rect(58 + across * 18 + i * 2, 36 - Math.sin(across * Math.PI) * 6 + across * 14 + (i % 3) * 2, 1, 2);
    }
    // Steam gathers under the ceiling with the heat.
    const puffs = Math.round((heat - 25) / 5) + (since < 2500 ? 8 : 0);
    for (let i = 0; i < puffs; i++) {
      const life = (time / 1000 + i * 0.37) % 2.6;
      const x = 79 - life * (10 + (i % 5) * 9) + Math.sin(time / 300 + i) * 2;
      const y = 50 - life * 19;
      // Each puff is a little curl that widens as it rises.
      const wide = 2 + Math.floor(life * 1.5);
      s.rect(x + 1, y - 1, wide, 1);
      s.set(x, y);
      s.set(x + wide + 1, y);
      if (i % 2) s.rect(x + 1, y + 1, wide - 1, 1);
    }
    if (since > 350 && since < 1900) {
      s.rect(61, 17, 27, 10, false);
      s.text(t().sauna.hiss, 63, 20);
    }

    this.drawHeat(s);
    s.centered(this.beer ? t().sauna.keysBeer : t().sauna.keys, 87);
  }

  /** A bar along the top, with the cosy part marked. */
  private drawHeat(s: Screen): void {
    const at = (heat: number) => 5 + Math.round((Math.min(100, heat) / 100) * 84);
    s.rect(0, 0, WIDTH, 8, false);
    s.frame(3, 1, 90, 6);
    s.rect(5, 3, at(this.heat) - 5, 2);
    for (const edge of [COSY.from, COSY.to]) s.rect(at(edge), 0, 1, 8);
    if (this.heat >= COSY.from && this.heat <= COSY.to && Math.floor(this.time / 400) % 2) s.sprite(HEART, 26 + 18, 14);
  }

  describe(): string {
    const { state, keys, keysBeer } = t().sauna;
    const feel = this.heat < COSY.from ? state.cool : this.heat <= COSY.to ? state.cosy : state.hot;
    return `${t().sauna.title}: ${feel}. ${this.beer ? keysBeer : keys}`;
  }
}

/** Straight into the lake, or through a hole in the ice. */
class DipScene extends Interlude {
  private readonly winter: boolean;
  constructor(private readonly app: App, private readonly comfort: number) {
    super(4600, () => {
      app.home();
      if (comfort >= 0.99) app.say(t().sauna.perfect);
    });
    const month = new Date(app.now()).getMonth();
    this.winter = month >= 10 || month <= 2;
  }

  draw(s: Screen): void {
    const { time, winter } = this;
    const { pet } = this.app;
    const shore = 38;
    const jump = Math.min(1, Math.max(0, (time - 1000) / 700));
    const under = time > 1700 && time < 2300;
    if (time < 1700) {
      const x = -16 + Math.min(1, time / 1000) * 44 + jump * 40;
      const step = jump ? 0 : (Math.floor(time / 110) % 2) * 2;
      drawPet(s, pet, x, 66 - step - Math.sin(jump * Math.PI) * 24 + jump * 6, { mood: 'happy', look: 1, scale: 2 });
    } else if (!under) {
      // Bobbing with only its head above water.
      drawPet(s, pet, 68, 80 - Math.min(1, (time - 2300) / 250) * 6 + Math.sin(time / 260) * 1.5, { mood: this.comfort > 0.3 ? 'happy' : 'neutral', look: -1, scale: 2 });
    }
    // The water hides everything below its surface.
    s.rect(shore, 68, WIDTH - shore, 28, false);
    for (let y = 68; y < 82; y += 4) for (let x = shore + 2; x < WIDTH; x += 9) s.rect(x + ((y + Math.floor(time / 350)) % 5), y, 4, 1);
    s.rect(0, 67, shore, 1);
    s.rect(shore, 67, 1, 15);
    if (winter) {
      s.rect(84, 65, 12, 4);
      s.rect(shore - 6, 65, 8, 3);
      for (let i = 0; i < 14; i++) s.set((i * 37) % WIDTH, 12 + ((time / 50 + i * 17) % 50));
    }
    const splash = time - 1700;
    if (splash > 0 && splash < 800) {
      for (let i = 0; i < 14; i++) {
        const out = (i - 6.5) * (splash / 170);
        s.rect(68 + out, 66 - Math.sin((splash / 800) * Math.PI) * (8 + noise(i) * 24 - Math.abs(i - 6.5) * 1.2), 2, 2);
      }
    }
    s.rect(0, 84, WIDTH, 12, false);
    s.centered(time > 2500 ? t().sauna.after : winter ? t().sauna.ice : t().sauna.lake, 87);
  }

  describe(): string {
    return this.winter ? t().sauna.ice : t().sauna.lake;
  }
}

/** Out on the steps with its head spinning. */
class TooHotScene extends Interlude {
  constructor(private readonly app: App) {
    super(4200, () => app.home());
  }

  draw(s: Screen): void {
    const { time } = this;
    s.rect(0, FLOOR, WIDTH, 1);
    drawPet(s, this.app.pet, 48 + Math.sin(time / 380) * 4, FLOOR, { mood: 'woozy', look: Math.sign(Math.sin(time / 380)), scale: 2 });
    const top = FLOOR + 2 * Math.min(...petPixels(this.app.pet).map((p) => p.y));
    for (let i = 0; i < 4; i++) {
      const angle = time / 330 + (i / 4) * Math.PI * 2;
      s.sprite(STAR, 45 + Math.cos(angle) * 27, top - 3 + Math.sin(angle) * 6);
    }
    s.centered(this.describe(), 87);
    if (this.app.bigMoments) sway(s, time, 2.4 * (1 - time / 4200));
  }

  describe(): string {
    return t().sauna.tooHot;
  }
}
