import type { App } from '../app/app';
import { Cues } from '../app/interlude';
import { ListScene, type Scene } from '../app/scenes';
import { unwrapCues } from '../app/unwrap';
import { PRESENT, type Moment } from '../display/moments';
import { WIDTH, type Screen } from '../display/screen';
import { SHELF_SPRITES } from '../display/sprites';
import { MAX_GIFTS, PRESENTS, PRESENT_KINDS, type KeptGift, type Present } from '../gifts';
import { t } from '../i18n';
import { GIFT_HAPPY } from '../sim/config';
import { cheer } from '../sim/pet';
import type { FamilyClient } from './client';
import { greetingsAt, type Greeting } from './greetings';
import { guestPet } from './guest';
import { GIFTS, type Gift, type Member } from './protocol';
import { drawTogether } from './scenes';

const FLOOR = 79;
const WALK_MS = 1300;
const UNWRAPPED_MS = WALK_MS + PRESENT.end;

export const giftName = (kind: KeptGift['kind']): string => (kind === 'drawing' ? t().drawings.name : GIFTS.includes(kind as Gift) ? t().family.gifts[kind as Gift] : t().presents.names[kind as Present]);

/** The gift shop, on the way to somebody. `done` goes back to the visit. */
export function openPresents(app: App, family: FamilyClient, to: Member, back: () => void, done: () => void, index = 0): void {
  const words = t().presents;
  const refuse = (text: string) => {
    app.say(text);
    app.beep('refuse');
  };
  app.beep('confirm');
  app.go(new ListScene(app, words.coins(app.save.coins), back, PRESENT_KINDS.map((present, i) => ({
    label: words.names[present],
    note: () => String(PRESENTS[present].price),
    run: () => {
      if (!family.knowsCards) return refuse(t().family.offline);
      if (!family.canPresent(to)) return refuse(t().family.tomorrow);
      if (app.save.coins < PRESENTS[present].price) return refuse(t().home.broke);
      const send = (note: Greeting | null) => () => {
        if (!family.present(to, present, note)) return refuse(t().family.tomorrow);
        done();
        app.say(t().family.sent);
        app.beep('good');
      };
      app.beep('confirm');
      app.go(new ListScene(app, words.write, () => openPresents(app, family, to, back, done, i), [
        { label: words.silent, run: send(null) },
        ...greetingsAt(app.now()).map((note) => ({ label: t().cards.texts[note], run: send(note) })),
      ]));
    },
  })), index));
}

/** Someone has brought something they bought. */
export class PresentScene implements Scene {
  private time = 0;
  private readonly cues = new Cues(unwrapCues(WALK_MS));

  constructor(private readonly app: App, family: FamilyClient, id: string, private readonly from: Member, private readonly present: Present, private readonly note: Greeting | null) {
    // Taken at once, so that closing the app can't deliver it twice.
    family.takeTreasure(id);
    app.setPet(cheer(app.pet, GIFT_HAPPY));
    app.update({ gotGift: true, gifts: [{ kind: present, nick: from.nick, day: app.today, ...(note && { note }) }, ...app.save.gifts].slice(0, MAX_GIFTS) });
    app.beep('good');
  }

  private get wrapped(): boolean {
    return this.app.bigMoments && this.time < UNWRAPPED_MS;
  }

  get moment(): Moment | undefined {
    if (!this.wrapped || this.time < WALK_MS) return undefined;
    return { kind: 'present', time: this.time - WALK_MS, item: SHELF_SPRITES[this.present], to: { x: 47.5, y: FLOOR, scale: 1 }, title: this.from.nick, words: this.line };
  }

  press(): void {
    if (this.time <= 800) return;
    if (this.wrapped) this.time = UNWRAPPED_MS;
    else this.app.home();
  }

  tick(ms: number): void {
    this.time += ms;
    if (this.wrapped) this.cues.reach(this.time, this.app.beep);
  }

  private get line(): string {
    return t().presents.brought(giftName(this.present));
  }

  draw(s: Screen): void {
    s.centered(this.from.nick, 5);
    s.centered(this.line, 14);
    drawTogether(s, this.app.pet, guestPet(this.from), this.time, false);
    if (this.wrapped) return;
    const drop = Math.min(1, Math.max(0, (this.time - WALK_MS) / 300));
    const x = WIDTH + 1 - (WIDTH + 1 - 43) * Math.min(1, this.time / WALK_MS);
    s.sprite(SHELF_SPRITES[this.present], x, FLOOR - 24 + drop * 15);
    if (drop === 1) s.centered(this.note ? `"${t().cards.texts[this.note]}"`.replaceAll('"', "'") : t().shelf.kept, 24);
    if (this.time > 800) s.centered(t().keys.any, 87);
  }

  describe(): string {
    return `${this.from.nick}: ${this.line}${this.note ? ` ${t().cards.texts[this.note]}` : ''}`;
  }
}
