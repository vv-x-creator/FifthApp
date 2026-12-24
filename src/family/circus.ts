import type { App } from '../app/app';
import { ListScene, type Scene } from '../app/scenes';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { HEART, NOTE, STAR } from '../display/sprites';
import { drawTrick, TRICK_MS } from '../display/tricks';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { CIRCUS_COINS, VISIT_HAPPY } from '../sim/config';
import { cheer, isAlive, type Pet } from '../sim/pet';
import { knownTricks, isTrick, LESSONS } from '../tricks';
import type { FamilyClient } from './client';
import { guestPet } from './guest';
import type { Member, Trick } from './protocol';

const FLOOR = 74;
const INTRO_MS = 2400;
const CURTAIN_MS = 450;
const ACT_LENGTH = CURTAIN_MS + TRICK_MS + 500;
const FINALE_MS = 1500;
/** Nobody sits still for longer. */
const MOST = 8;

interface Turn { nick: string; pet: Pet; /** Null for a pet that knows none yet, and gives it a try. */ trick: Trick | null }

/** What the player's pet performs: what has been chosen, or the trick it learned last on the list. */
export const ownAct = ({ pet, act }: { pet: Pet; act: Trick | null }): Trick | null => {
  const known = knownTricks(pet);
  return act && known.includes(act) ? act : known.at(-1) ?? null;
};

const performs = ({ card }: Member): boolean => card.stage !== 'egg' && card.stage !== 'dead' && !card.away;

/** Starts the show, or lets the player choose what their own pet does in it. */
export function openCircus(app: App, family: FamilyClient, back: () => void, index = 0): void {
  const words = t().circus;
  const again = (at: number) => () => openCircus(app, family, back, at);
  const refuse = (text: string) => { app.say(text); app.beep('refuse'); };
  const own = ownAct({ pet: app.pet, act: app.save.act });
  app.go(new ListScene(app, words.title, back, [
    {
      label: words.start,
      run: () => {
        const { pet } = app;
        const { refusals } = t();
        const why = pet.stage === 'egg' ? refusals['STILL AN EGG'] : !isAlive(pet) ? refusals.GONE : app.onHoliday ? t().holiday.away : pet.sleep !== 'awake' ? refusals.ASLEEP : pet.sick ? refusals['TOO SICK'] : null;
        if (why) return refuse(why);
        app.beep('confirm');
        app.go(new CircusScene(app, family, again(0)));
      },
    },
    {
      label: words.mine,
      run: () => {
        const tricks = knownTricks(app.pet);
        if (!tricks.length) return refuse(t().tricks.none);
        app.beep('confirm');
        app.go(new ListScene(app, words.mine, again(1), tricks.map((trick) => ({
          label: t().tricks.names[trick],
          note: () => (trick === own ? '*' : ''),
          run: () => { app.update({ act: trick }); app.tellFamily(); app.beep('good'); again(1)(); },
        })), Math.max(0, own ? tricks.indexOf(own) : 0)));
      },
    },
  ], index));
}

/** Every pet of the family in the ring, one after another, and the player's own last. */
export class CircusScene implements Scene {
  private time = 0;
  /** -1 is the welcome, and after everyone comes the finale. */
  private at = -1;
  private claps = 0;
  private clapped = -Infinity;
  private clock = 0;
  private readonly turns: Turn[];

  constructor(private readonly app: App, family: FamilyClient, private readonly back: () => void) {
    const guests = family.relatives.filter(performs).slice(0, MOST - 1);
    this.turns = [
      ...guests.map((member) => ({ nick: member.nick, pet: guestPet(member), trick: member.card.act && isTrick(member.card.act as Trick) ? member.card.act as Trick : null })),
      { nick: app.save.family?.nick.toUpperCase() ?? '', pet: { ...app.pet, happy: 80 }, trick: ownAct({ pet: app.pet, act: app.save.act }) },
    ];
    app.beep('fanfare');
  }

  private get finale(): boolean {
    return this.at >= this.turns.length;
  }

  press(button: Button): void {
    const { app } = this;
    if (button === 'C' || (this.finale && button === 'A')) {
      app.beep('click');
      return this.back();
    }
    if (button === 'B') {
      this.claps++;
      this.clapped = this.clock;
      return app.beep('click');
    }
    if (this.time > 300) this.next();
  }

  private next(): void {
    this.at++;
    this.time = 0;
    const { app } = this;
    if (!this.finale) return app.beep('confirm');
    app.beep('fanfare');
    // The day's first show is a joy. The rest are for fun.
    if (app.save.circus === app.today) return;
    app.update({ circus: app.today, coins: app.save.coins + CIRCUS_COINS, pet: cheer(app.pet, VISIT_HAPPY) });
  }

  tick(ms: number): void {
    this.time += ms;
    this.clock += ms;
    if (this.finale) return;
    if (this.time > (this.at < 0 ? INTRO_MS : ACT_LENGTH)) this.next();
  }

  private drawTent(s: Screen): void {
    // The roof's hem, and a string of flags that sways.
    for (let x = 0; x < WIDTH; x += 12) {
      for (let j = 0; j < 6; j++) { const w = 6 - j; s.rect(x + 6 - w, 18 + j, w * 2, 1, (x / 12) % 2 === 0); s.set(x + 6 - w, 18 + j); s.set(x + 5 + w, 18 + j); }
    }
    s.rect(0, 17, WIDTH, 1);
    // The ring.
    s.rect(0, FLOOR, WIDTH, 1);
    s.rect(0, FLOOR + 5, WIDTH, 1);
    for (let x = 4; x < WIDTH; x += 12) s.rect(x, FLOOR + 1, 5, 4);
  }

  private get line(): string {
    const words = t().circus;
    if (this.at < 0) return words.welcome;
    if (this.finale) return words.thanks;
    const { trick } = this.turns[this.at]!;
    return trick ? t().tricks.names[trick] : words.clumsy;
  }

  private get top(): string {
    return this.at < 0 || this.finale ? t().circus.title : this.turns[this.at]!.nick;
  }

  draw(s: Screen): void {
    const { time, turns, at } = this;
    const words = t().circus;
    this.drawTent(s);
    s.centered(this.top, 3);
    s.centered(this.line, 10);
    if (at < 0) {
      // The curtain, which parts for the first one.
      const open = Math.max(0, (time - INTRO_MS + 600) / 600) * 48;
      for (let x = 0; x < WIDTH; x++) if (Math.abs(x - 47.5) >= open && x % 4 < 2) s.rect(x, 26, 1, FLOOR - 26);
      if (time < INTRO_MS - 600) { s.rect(34, 40, 28, 15, false); s.frame(34, 40, 28, 15); s.sprite(STAR, 46, 45); }
    } else if (this.finale) {
      const many = turns.length;
      turns.forEach(({ pet }, i) => {
        // In two rows, if there are many of them.
        const back = many > 5 && i >= 4;
        const row = back ? many - 4 : Math.min(many, many > 5 ? 4 : 5);
        const x = ((back ? i - 4 : i) + 0.5) * (WIDTH / row);
        drawPet(s, pet, x, FLOOR - (back ? 24 : 0) - Math.abs(Math.sin(time / 170 + i)) * 5, { mood: 'happy' });
      });
      for (let i = 0; i < 5; i++) s.sprite(STAR, 6 + i * 20, 26 + ((time / 40 + i * 13) % 18));
    } else {
      const { pet, trick } = turns[at]!;
      const from = Math.min(1, time / CURTAIN_MS);
      if (from < 1) drawPet(s, pet, -20 + from * 68, FLOOR - (Math.floor(time / 90) % 2) * 2, { mood: 'happy', look: 1, scale: 2 });
      else drawTrick(s, pet, trick ?? 'spin', 48, FLOOR, time - CURTAIN_MS, 1, trick ? LESSONS : 1);
    }
    // Applause rises from the seats.
    const since = this.clock - this.clapped;
    if (since < 900) for (let i = 0; i < 4; i++) s.sprite(i % 2 ? NOTE : HEART, 8 + i * 24 + (this.claps % 3) * 4, FLOOR - 12 - since / 22 - (i % 2) * 5);
    if (this.finale && time > FINALE_MS) s.centered(words.applause(this.claps), 81);
    s.centered(this.finale ? words.keys.end : words.keys.show, 89);
  }

  describe(): string {
    const { keys } = t().circus;
    return `${this.top}: ${this.line}. ${this.finale ? keys.end : keys.show}`;
  }
}
