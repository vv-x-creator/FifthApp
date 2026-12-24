import type { App } from '../app/app';
import { Interlude } from '../app/interlude';
import { ListScene } from '../app/scenes';
import { isNewYear, seasonalDrink, SPARKLING } from '../app/seasons';
import { noise, type Moment } from '../display/moments';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { FLUTE, NOTE } from '../display/sprites';
import { t } from '../i18n';
import { VISIT_HAPPY } from '../sim/config';
import { act, cheer, drunkenness, type Pet } from '../sim/pet';

const FLOOR = 79;
const [HOST_X, GUEST_X] = [24, 71];
const CLINK = 1500;
const DANCE = 3300;
const COUNT_MS = 800;
const MIDNIGHT = DANCE + 3 * COUNT_MS;

/**
 * Each phone decides about its own pet's glass, and nobody is told: relatives mustn't learn who is an adult
 * from a party. An adult gets to choose, everyone else has juice.
 */
export function raiseGlasses(app: App, back: () => void, start: (strong: boolean) => void): void {
  const { save, pet } = app;
  if (!save.adult || pet.stage !== 'adult' || pet.sick || pet.sleep !== 'awake') return start(false);
  const words = t().list;
  const drink = isNewYear(app.now()) ? SPARKLING : seasonalDrink(app.now());
  app.go(new ListScene(app, t().party.which, back, [
    { label: words[drink.word], run: () => start(true) },
    { label: words.juice, run: () => start(false) },
  ]));
}

/** Clinking glasses, then dancing. At New Year there's a countdown, and fireworks all over the page. */
export class PartyScene extends Interlude {
  private readonly newYear: boolean;
  private drunk = false;
  private burst = 0;

  constructor(private readonly app: App, private readonly guest: Pet, private readonly strong: boolean, back: () => void) {
    super(isNewYear(app.now()) ? MIDNIGHT + 5200 : DANCE + 5200, () => {
      this.drink();
      back();
      const level = drunkenness(app.pet);
      if (strong && level !== 'sober') app.say(t().notices[level]);
    });
    this.newYear = isNewYear(app.now());
    app.beep('good');
  }

  get moment(): Moment | undefined {
    if (!this.newYear || !this.app.bigMoments || this.time < MIDNIGHT) return undefined;
    return { kind: 'fireworks', time: this.time - MIDNIGHT };
  }

  override press(): void {
    if (this.time > 800) super.press();
  }

  /** Only once, whether the party is watched to its end or not. Two glasses make a party. */
  private drink(): void {
    if (this.drunk) return;
    this.drunk = true;
    const { app } = this;
    let pet = cheer(app.pet, VISIT_HAPPY);
    if (this.strong) pet = act(act(pet, 'drink').pet, 'drink').pet;
    app.setPet(pet);
    app.photograph('party', [this.guest]);
  }

  override tick(ms: number): void {
    const before = this.time;
    const passes = (at: number) => before < at && before + ms >= at;
    if (passes(CLINK + 500)) this.app.beep('confirm');
    if (passes(DANCE)) {
      this.drink();
      if (!this.newYear) this.app.beep('fanfare');
    }
    if (this.newYear) {
      for (let i = 0; i < 3; i++) if (passes(DANCE + i * COUNT_MS)) this.app.beep('click');
      if (passes(MIDNIGHT)) this.app.beep('fanfare');
      if (this.time > MIDNIGHT + 1800 + this.burst * 900 && this.burst < 3) {
        this.burst++;
        this.app.beep('burst');
      }
    }
    super.tick(ms);
  }

  draw(s: Screen): void {
    const { time, guest, newYear } = this;
    s.rect(0, FLOOR, WIDTH, 1);
    const dancing = time > (newYear ? MIDNIGHT : DANCE);
    const beat = Math.floor(time / 230);
    const arrived = Math.min(1, time / 1300);
    const hop = (n: number) => (dancing ? Math.abs(Math.sin(time / 230 + n)) * 8 : 0);
    const side = (n: number) => (dancing ? Math.sin(time / 460 + n) * 4 : 0);
    const clink = time > CLINK && time < DANCE ? Math.sin(((time - CLINK) / (DANCE - CLINK)) * Math.PI) : 0;
    const sipping = time > DANCE - 700 && time < DANCE;
    const pose = (look: number) => ({ mood: sipping ? 'eating' as const : 'happy' as const, look: dancing && beat % 4 > 1 ? 0 : look, scale: 2 });
    drawPet(s, { ...this.app.pet, sleep: 'awake' }, HOST_X + side(0), FLOOR - hop(0), pose(1));
    drawPet(s, guest, WIDTH + 18 - (WIDTH + 18 - GUEST_X) * arrived + side(2), FLOOR - (arrived < 1 ? (Math.floor(time / 180) % 2) * 2 : hop(1.5)), pose(-1));
    if (clink > 0) {
      // Raised high, and brought together.
      const near = Math.min(1, clink * 1.6);
      s.sprite(FLUTE, 27 + near * 9, 34 - near * 8, 2);
      s.sprite(FLUTE, 59 - near * 9, 34 - near * 8, 2);
      if (near === 1) for (let i = 0; i < 5; i++) s.rect(46 + (i - 2) * 4, 22 - (i % 2) * 3 - (Math.floor(time / 90) % 2), 1, 2);
    }
    this.drawRoom(s, dancing, beat);
    const words = t().party;
    const left = 3 - Math.floor((time - DANCE) / COUNT_MS);
    if (time < CLINK) s.centered(words.title, 6);
    else if (time < DANCE) s.centered(words.cheers, 6, 2);
    else if (newYear && left > 0) s.centered(String(left), 6, 3);
    else if (newYear) s.centered(words.newYear, 87);
    else s.centered(words.dancing, 87);
  }

  private drawRoom(s: Screen, dancing: boolean, beat: number): void {
    const { time, newYear } = this;
    if (!dancing) return;
    if (newYear) {
      for (let i = 0; i < 5; i++) {
        const since = (time - MIDNIGHT - i * 420) / 1000;
        if (since < 0) continue;
        const round = Math.floor(since / 2.1);
        const age = since % 2.1;
        const [x, y] = [12 + noise(i * 7 + round) * 72, 10 + noise(i * 5 + round + 3) * 16];
        if (age < 0.4) s.rect(x, 46 - (46 - y) * (age / 0.4), 1, 3);
        else if (age < 1.5) for (let d = 0; d < 12; d++) {
          const reach = 13 * (1 - Math.exp(-4 * (age - 0.4))) * (d % 2 ? 1 : 0.55);
          if (age < 1.1 || (d + beat) % 2) s.set(x + Math.cos((d / 12) * Math.PI * 2) * reach, y + Math.sin((d / 12) * Math.PI * 2) * reach + (age - 0.4) ** 2 * 5);
        }
      }
      return;
    }
    // A mirror ball, its specks of light, and streamers.
    s.rect(47, 0, 1, 6);
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (Math.hypot(x, y) < 6.4 && (Math.hypot(x, y) > 5.4 || (Math.floor(x + time / 160) + y) % 3 === 0)) s.set(47 + x, 12 + y);
    for (let i = 0; i < 12; i++) {
      const angle = time / 900 + (i / 12) * Math.PI * 2;
      s.set(47 + Math.cos(angle) * (24 + (i % 3) * 9), 24 + Math.sin(angle) * 16);
    }
    for (let i = 0; i < 9; i++) s.rect(noise(i + 5) * WIDTH, (time / (28 + (i % 3) * 9) + noise(i) * 78) % 78, 1 + (i % 2), 2);
    s.sprite(NOTE, 45 + Math.sin(time / 200) * 3, 50 - ((time / 50) % 18));
  }

  describe(): string {
    const words = t().party;
    return this.time < DANCE ? words.cheers : this.newYear && this.time >= MIDNIGHT ? words.newYear : words.dancing;
  }
}
