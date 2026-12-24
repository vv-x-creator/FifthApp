import type { App } from '../app/app';
import { ListScene, type Scene } from '../app/scenes';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { GIFT_SPRITES, HEART } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { LOSS_COINS, VISIT_HAPPY } from '../sim/config';
import { cheer, type Pet } from '../sim/pet';
import type { FamilyClient } from './client';
import { guestPet } from './guest';
import type { Member } from './protocol';

const FLOOR = 79;
const HOST_X = 20;
const GUEST_X = 76;
/** Where the ball is caught, and thrown from. */
const HAND = { x: 32, y: 56 };
const THEIRS = { x: 64, y: 56 };
const THROW_MS = 1100;
/** While waiting for the relative to throw, for those who play at the same time. */
const ASK_MS = 15_000;

/** The longer the rally, the faster the ball, and the less time there is to catch it. */
export const flightTime = (count: number) => Math.max(750, 1700 - count * 45);
export const catchTime = (count: number) => Math.max(95, 210 - count * 5);

/** Who to throw to. Relatives whose ball is in the air for the player come with a mark. */
export function openBalls(app: App, family: FamilyClient, back: () => void): void {
  const words = t().ball;
  const refuse = (text: string) => {
    app.say(text);
    app.beep('refuse');
  };
  back(); // whatever is refused, never stay on a page that can't be left
  if (app.onHoliday) return refuse(t().holiday.away);
  if (!family.knowsBalls) return refuse(t().family.offline);
  if (!family.relatives.length) return refuse(t().family.alone);
  if (app.pet.stage === 'egg') return refuse(t().refusals['STILL AN EGG']);
  if (app.pet.stage === 'dead') return refuse(t().refusals.GONE);
  void family.sync();
  app.beep('confirm');
  app.go(new ListScene(app, words.who, back, family.relatives.map((member) => ({
    label: member.nick,
    note: () => { const { mine, count, moves } = family.ballWith(member); return moves && mine ? words.yours : count ? String(count) : ''; },
    run: () => {
      const { stage, away } = member.card;
      if (away) return refuse(t().holiday.away);
      if (stage === 'egg') return refuse(t().refusals['STILL AN EGG']);
      if (stage === 'dead') return refuse(t().refusals.GONE);
      if (app.pet.sleep !== 'awake') return refuse(t().refusals.ASLEEP);
      app.beep('confirm');
      app.go(new BallScene(app, family, member, () => openBalls(app, family, back)));
    },
  }))));
}

type Phase = 'ready' | 'coming' | 'dropped' | 'going' | 'waiting';

/** One catch and one throw at a time. Then it's the relative's turn, whenever they have a moment. */
export class BallScene implements Scene {
  private phase: Phase;
  private time = 0;
  /** Since the phase began. */
  private spent = 0;
  private asked = 0;
  /** What to say about the last throw. */
  private news = '';

  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly member: Member, private readonly back: () => void) {
    this.phase = family.ballWith(member).mine ? 'ready' : 'waiting';
  }

  /** A ball in the air is never left hanging. */
  get busy(): boolean {
    return this.phase === 'coming' || this.phase === 'dropped' || this.phase === 'going';
  }

  private get ball() {
    return this.family.ballWith(this.member);
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.spent = 0;
  }

  press(button: Button): void {
    const { app, family, member } = this;
    if (this.phase === 'coming') return this.reach();
    if (this.busy || button === 'A') return;
    if (button === 'C') {
      app.beep('click');
      family.leaveBall(member);
      return this.back();
    }
    if (this.phase === 'waiting') return;
    this.news = '';
    // The very first throw has nothing to catch.
    if (!this.ball.moves) return this.throwBack(true);
    app.beep('click');
    this.enter('coming');
  }

  /** The player reaches for the ball: just in time, or not. */
  private reach(): void {
    const { count } = this.ball;
    if (Math.abs(this.spent - flightTime(count)) <= catchTime(count)) this.throwBack(true);
    else this.drop();
  }

  private drop(): void {
    this.app.beep('bad');
    this.news = t().ball.missed;
    this.enter('dropped');
  }

  private throwBack(hit: boolean): void {
    const { app, family, member } = this;
    // The last relative may have left while the ball was in the air.
    if (!family.relatives.some((m) => m.id === member.id)) return app.home();
    const { best } = this.ball;
    family.throwTo(member, hit);
    const { count } = this.ball;
    if (hit) {
      const record = count > best && best >= 5;
      this.news = count > 1 ? (record ? t().result.best : t().ball.inRow(count)) : '';
      app.setPet(cheer(app.pet, VISIT_HAPPY / 2));
      app.update({ coins: app.save.coins + LOSS_COINS });
      app.beep(record ? 'fanfare' : 'good');
    } else app.beep('confirm');
    this.enter('going');
  }

  tick(ms: number): void {
    this.time += ms;
    this.spent += ms;
    const { count, mine } = this.ball;
    if (this.phase === 'coming' && this.spent > flightTime(count) + catchTime(count)) this.drop();
    else if (this.phase === 'dropped' && this.spent > 1300) this.throwBack(false);
    else if (this.phase === 'going' && this.spent > THROW_MS) this.enter('waiting');
    else if (this.phase === 'waiting') {
      if (mine) {
        this.news = '';
        this.app.beep('good');
        return this.enter('ready');
      }
      if ((this.asked += ms) > ASK_MS) {
        this.asked = 0;
        void this.family.sync();
      }
    }
  }

  draw(s: Screen): void {
    const { phase, spent, time, member } = this;
    const words = t().ball;
    const { count, best, moves } = this.ball;
    s.centered(member.nick, 2);
    s.centered(this.news || (best ? words.score(count, best) : words.first), 10);
    s.rect(0, FLOOR, WIDTH, 1);
    const ball = GIFT_SPRITES.ball;
    const at = (x: number, y: number) => s.sprite(ball, x - ball[0]!.length / 2, y - ball.length / 2);
    const arc = (from: { x: number; y: number }, to: { x: number; y: number }, part: number) =>
      at(from.x + (to.x - from.x) * part, from.y + (to.y - from.y) * part - Math.sin(Math.min(1, part) * Math.PI) * 28);
    const flight = flightTime(count);
    const near = phase === 'coming' && Math.abs(spent - flight) < 220;
    const host: Pet = this.app.pet;
    drawPet(s, host, HOST_X, FLOOR - (near ? 3 : 0), { mood: phase === 'dropped' ? 'sad' : phase === 'coming' ? 'eating' : 'happy', look: 1, scale: 2 });
    drawPet(s, guestPet(member), GUEST_X, FLOOR - (phase === 'going' && spent > THROW_MS - 200 ? 3 : 0), { mood: 'happy', look: -1, scale: 2 });
    switch (phase) {
      case 'ready':
        if (moves) at(THEIRS.x + 2, THEIRS.y - 14 + Math.sin(time / 200) * 2);
        else at(HAND.x, HAND.y - 4 - Math.abs(Math.sin(time / 250)) * 8);
        break;
      case 'coming': {
        // The ring closes in on the ball's landing place.
        const left = Math.max(0, flight - spent);
        const r = 6 + (left / flight) * 14;
        for (let i = 0; i < 28; i++) if (i % 2) s.set(HAND.x + Math.cos((i / 28) * Math.PI * 2) * r, HAND.y + Math.sin((i / 28) * Math.PI * 2) * r);
        arc(THEIRS, HAND, spent / flight);
        break;
      }
      case 'dropped': at(HAND.x + spent / 90, Math.min(FLOOR - 4, HAND.y + (spent / 28) - 4)); break;
      case 'going':
        arc(HAND, THEIRS, Math.min(1, spent / THROW_MS));
        break;
      case 'waiting':
        at(THEIRS.x, THEIRS.y);
        if (count > 1) for (let i = 0; i < Math.min(3, Math.ceil(count / 10)); i++) s.sprite(HEART, 42 + i * 7, 44 - ((time / 60 + i * 9) % 18));
    }
    s.rect(0, FLOOR + 1, WIDTH, 16, false);
    if (phase === 'coming') s.centered(words.now, 87);
    else if (!this.busy) s.centered(phase === 'waiting' ? words.keys.waiting : moves ? words.keys.catch : words.keys.first, 87);
  }

  describe(): string {
    const { count, best } = this.ball;
    const words = t().ball;
    const state = this.phase === 'waiting' ? words.keys.waiting : this.phase === 'ready' ? (this.ball.moves ? words.keys.catch : words.keys.first) : words.now;
    return `${this.member.nick}. ${this.news || (best ? words.score(count, best) : words.first)}. ${state}`;
  }
}

