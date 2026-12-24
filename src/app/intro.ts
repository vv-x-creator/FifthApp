import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { FLAG, HEART, ICONS } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { newEgg, type Pet } from '../sim/pet';
import type { App } from './app';
import { LATEST_NEWS } from './releases';
import type { Scene } from './scenes';

const FLOOR = 46;
const PAGES = 5;
const model = (looks: Partial<Pet>): Pet => ({ ...newEgg(0, 0), happy: 80, ...looks });
const EGG_PET = model({});
const BABY = model({ stage: 'baby' });
const CHILD = model({ stage: 'child' });
const TEEN = model({ stage: 'teen', teenForm: 'tidy' });
const GROWN = model({ stage: 'adult', form: 'good' });
const FRIEND = model({ stage: 'adult', form: 'round' });

/** What the game is about, in a few pages. The same for everyone, whatever their age. */
export class IntroScene implements Scene {
  /** A hatching egg waits until this has been read. */
  readonly busy = true;
  private page = 0;
  private time = 0;

  constructor(private readonly app: App, private readonly done: () => void) {}

  press(button: Button): void {
    const { app } = this;
    app.beep('click');
    if (button === 'A') {
      if (this.page > 0) this.turn(-1);
    } else if (button === 'C' || this.page === PAGES - 1) {
      app.update({ introduced: true, caughtUp: LATEST_NEWS });
      this.done();
    } else this.turn(1);
  }

  private turn(by: number): void {
    this.page += by;
    this.time = 0;
  }

  tick(ms: number): void {
    this.time += ms;
  }

  private get keys(): string {
    const { keys } = t().intro;
    return this.page === 0 ? keys.first : this.page === PAGES - 1 ? keys.last : keys.middle;
  }

  draw(s: Screen): void {
    const { title, lines } = t().intro.pages[this.page]!;
    s.centered(title, 4);
    this.picture(s);
    lines.forEach((line, i) => s.centered(line, 52 + i * 8));
    for (let i = 0; i < PAGES; i++) s.rect(36 + i * 5, 84, i === this.page ? 4 : 2, 1);
    s.centered(this.keys, 88);
  }

  private picture(s: Screen): void {
    const { time } = this;
    const beat = Math.floor(time / 400);
    const happy = { mood: 'happy' as const };
    const hop = (n: number) => Math.abs(Math.sin(time / 200 + n)) * 4;
    switch (this.page) {
      case 0:
        drawPet(s, EGG_PET, 48 + [0, 1, 0, -1][beat % 4]!, FLOOR, { scale: 2 });
        break;
      case 1:
        // The three buttons, pressed in turn.
        for (let i = 0; i < 3; i++) {
          const down = beat % 6 === i * 2 ? 1 : 0;
          const [x, y] = [20 + i * 28, (i === 1 ? 33 : 28) + down];
          for (let j = -8; j <= 8; j++) { const w = Math.round(Math.sqrt(72 - j * j)); s.rect(x - w, y + j, w * 2 + 1, 1, true); if (!down && Math.abs(j) < 8) s.rect(x - w + 1, y + j, w * 2 - 1, 1, false); }
          s.text('ABC'[i]!, x - 1, y - 2);
          if (down) { s.rect(x - 1, y - 2, 3, 5, false); s.set(x, y); }
        }
        break;
      case 2:
        ['feed', 'play', 'clean', 'sleep'].forEach((id, i) => s.sprite(ICONS[id as 'feed'], 7 + i * 24, 13));
        s.invert(4 + (Math.floor(time / 900) % 4) * 24, 11, 16, 14);
        drawPet(s, CHILD, 48, FLOOR - hop(0) / 2, happy);
        if (beat % 2) s.sprite(ICONS.attention, 62, 28);
        break;
      case 3:
        [BABY, CHILD, TEEN, GROWN].forEach((pet, i) => {
          if (time > i * 500) drawPet(s, pet, 13 + i * 23, FLOOR - (time < i * 500 + 400 ? hop(0) : 0), happy);
        });
        break;
      case 4:
        drawPet(s, GROWN, 32, FLOOR - hop(0), { ...happy, look: 1 });
        drawPet(s, FRIEND, 62, FLOOR - hop(1.5), { ...happy, look: -1 });
        s.sprite(HEART, 45, 20 - (time / 90) % 8);
        s.sprite(FLAG, 82, FLOOR - FLAG.length);
    }
    s.rect(6, FLOOR, WIDTH - 12, 1);
  }

  describe(): string {
    const { title, lines } = t().intro.pages[this.page]!;
    return `${title}. ${lines.join(' ')} ${this.keys}`;
  }
}
