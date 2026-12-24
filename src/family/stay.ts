import type { App } from '../app/app';
import { CleanScene, EatScene, MedicineScene } from '../app/care';
import { formName } from '../app/forms';
import { drawLife } from '../app/antics';
import { HomecomingScene } from '../app/holiday';
import { Interlude } from '../app/interlude';
import { ListScene, openMore, type Scene } from '../app/scenes';
import { LEAVE, type Moment } from '../display/moments';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { HEART, HOUSE, ICONS, MEAL, SUITCASE } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { THANKS_HAPPY } from '../sim/config';
import { act, cheer, isAlive, needsAttention, rewardPlay, type Pet } from '../sim/pet';
import type { FamilyClient, GuestPet } from './client';
import { guestPet } from './guest';
import type { CareLog, Member, Stay } from './protocol';
import { drawTogether } from './scenes';

const FLOOR = 79;
const LEAVE_MS = 2200;
const SURE_MS = 4000;
export const careTotal = (log: CareLog) => log.meal + log.play + log.clean + log.medicine;

// --- The owner's side ----------------------------------------------------

/** Chooses who to ask. */
export function openSitters(app: App, family: FamilyClient, back: () => void): void {
  const refuse = (text: string) => {
    app.say(text);
    app.beep('refuse');
  };
  // Whatever is refused, never stay on a page that can't be left.
  back();
  if (app.onHoliday) return refuse(t().holiday.away);
  if (!isAlive(app.pet)) return refuse(t().refusals[app.pet.stage === 'egg' ? 'STILL AN EGG' : 'GONE']);
  if (!family.relatives.length) return refuse(family.offline ? t().family.offline : t().family.alone);
  if (!family.knowsStays) return refuse(t().family.offline);
  app.beep('confirm');
  app.go(new ListScene(app, t().stay.who, back, family.relatives.map((member) => ({
    label: member.nick,
    note: () => (member.card.away ? t().holiday.away : ''),
    run: () => {
      if (member.card.away) return refuse(t().holiday.away);
      app.beep('confirm');
      app.go(new StayHelpScene(app, family, member, () => openSitters(app, family, back)));
    },
  }))));
}

class StayHelpScene implements Scene {
  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly member: Member, private readonly back: () => void) {}

  press(button: Button): void {
    const { app, family } = this;
    if (button === 'A') return;
    app.beep(button === 'B' ? 'good' : 'click');
    if (button === 'C') return this.back();
    family.askToSit(this.member);
    app.go(new StayScene(app, true));
  }

  tick(): void {}

  draw(s: Screen): void {
    s.centered(this.member.nick, 8);
    s.rect(4, 17, WIDTH - 8, 1);
    t().stay.help.forEach((line, i) => s.centered(line, 26 + i * 11));
    s.centered(t().stay.keys.help, 87);
  }

  describe(): string {
    return `${this.member.nick}: ${t().stay.help.join(' ')} ${t().stay.keys.help}`;
  }
}

/** Takes the home screen's place while a relative has the pet. */
export class StayScene implements Scene {
  private time = 0;
  private sure = 0;
  private fetching = false;

  constructor(private readonly app: App, private readonly leaving = false) {}

  private get onTheWay(): boolean {
    return this.leaving && this.time < (this.app.bigMoments ? LEAVE.end : LEAVE_MS);
  }

  get moment(): Moment | undefined {
    if (!this.onTheWay || !this.app.bigMoments) return undefined;
    return { kind: 'leave', time: this.time, pet: this.app.pet, words: t().stay.leaving };
  }

  private get stay(): Stay | null {
    return this.app.family?.myStay ?? null;
  }

  press(button: Button): void {
    const { app } = this;
    if (this.onTheWay || this.fetching) return;
    if (button === 'B' && this.sure > 0) {
      app.beep('confirm');
      void this.fetchHome();
      return;
    }
    app.beep('click');
    if (button === 'B') this.sure = SURE_MS;
    else if (this.sure > 0) this.sure = 0;
    else if (button === 'A') openMore(app, () => app.home());
  }

  /** Works without a connection too: then the pet comes home just as it left. */
  private async fetchHome(): Promise<void> {
    const { app } = this;
    this.fetching = true;
    const { nick } = app.save.stay!;
    const stay = await app.family?.endStay() ?? null;
    if (app.scene !== this || !app.save.stay) return; // another pet was restored meanwhile
    app.endHoliday(stay);
    app.beep('good');
    const report = stay && careTotal(stay.log) > 0 ? () => app.go(new ReportScene(app, nick, stay.log)) : undefined;
    app.go(new HomecomingScene(app, report));
  }

  tick(ms: number): void {
    this.time += ms;
    this.sure = Math.max(0, this.sure - ms);
  }

  private get status(): string {
    const words = t().stay;
    const { stay } = this;
    if (stay?.status === 'caring') return words.caring(careTotal(stay.log));
    return stay?.status === 'declined' || stay?.status === 'returned' ? words[stay.status] : words.asked;
  }

  draw(s: Screen): void {
    const { app, time } = this;
    const words = t().stay;
    s.rect(0, FLOOR, WIDTH, 1);
    if (this.onTheWay) {
      if (app.bigMoments) return;
      s.centered(words.leaving, 8);
      const x = Math.round(WIDTH / 2 + (time / LEAVE_MS) * (WIDTH / 2 + 34));
      const step = Math.floor(time / 160) % 2;
      drawPet(s, app.pet, x, FLOOR - step * 2, { mood: 'happy', look: 1, scale: 2 });
      return s.sprite(SUITCASE, x - 32, FLOOR - 9 - step);
    }
    s.centered(words.title, 5);
    s.centered(app.save.stay?.nick ?? '', 15);
    if (this.stay?.status === 'caring') {
      const carer = app.family?.members.find((m) => m.id === this.stay!.carer);
      const hop = Math.max(0, Math.sin(time / 400)) * 3;
      if (carer && carer.card.stage !== 'egg' && carer.card.stage !== 'dead') drawPet(s, guestPet(carer), 24, FLOOR, { mood: 'happy', look: 1, scale: 2 });
      drawPet(s, app.pet, carer ? 70 : 48, FLOOR - hop, { mood: 'happy', look: carer ? -1 : 0, scale: 2 });
    } else {
      // Its time stands still at the door, so there's no hurry to answer.
      s.sprite(HOUSE, 4, FLOOR - HOUSE.length * 2, 2);
      drawPet(s, app.pet, 72, FLOOR - (Math.floor(time / 700) % 2), { mood: 'neutral', look: -1, scale: 2 });
      s.sprite(SUITCASE, 47, FLOOR - 9);
    }
    s.centered(this.status, 26);
    s.centered(this.fetching ? words.fetching : this.sure > 0 ? words.keys.sure : words.keys.away, 87);
  }

  describe(): string {
    if (this.fetching) return t().stay.fetching;
    const { pet, save } = this.app;
    return t().stay.say(pet.name, save.stay?.nick ?? '', this.status) + (this.sure > 0 ? ` ${t().say.holidaySure}` : '');
  }
}

/** What the relative did, once the pet is home again. */
class ReportScene implements Scene {
  private time = 0;
  constructor(private readonly app: App, private readonly nick: string, private readonly log: CareLog) {}

  press(): void {
    if (this.time > 500) this.app.home();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  private get rows(): [string, number][] {
    const { rows } = t().stay;
    return (Object.keys(rows) as (keyof CareLog)[]).filter((key) => this.log[key] > 0).map((key) => [rows[key], this.log[key]]);
  }

  draw(s: Screen): void {
    s.centered(t().stay.report(this.nick), 6);
    s.rect(4, 14, WIDTH - 8, 1);
    this.rows.forEach(([label, count], i) => {
      s.text(label, 42, 24 + i * 11);
      s.text(String(count), 90 - String(count).length * 4, 24 + i * 11);
    });
    drawPet(s, this.app.pet, 20, 78 - (Math.floor(this.time / 300) % 2) * 2, { mood: 'happy', scale: 2 });
    s.centered(t().keys.any, 87);
  }

  describe(): string {
    return `${t().stay.report(this.nick)} ${this.rows.map((row) => row.join(' ')).join(', ')}`;
  }
}

// --- The relative's side -------------------------------------------------

const petName = (pet: Pet) => pet.name || formName(pet);

/** A relative asks for a favour. */
export class AskScene implements Scene {
  private time = 0;

  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly guest: GuestPet) {
    app.beep('alert');
  }

  press(button: Button): void {
    const { app, family, guest } = this;
    if (this.time < 800 || button === 'A') return;
    family.answer(guest.id, button === 'B');
    if (button === 'C') {
      app.beep('click');
      return app.home();
    }
    app.beep('good');
    app.go(new CareScene(app, family, guest.id, () => app.home()));
  }

  tick(ms: number): void {
    this.time += ms;
    if (!this.family.asking.some(({ id }) => id === this.guest.id)) this.app.home(); // they changed their mind
  }

  draw(s: Screen): void {
    const words = t().stay;
    const { nick, pet } = this.guest;
    s.centered(words.asks(nick), 5);
    s.centered(words.question, 15);
    s.centered(petName(pet), 26);
    s.rect(0, FLOOR, WIDTH, 1);
    const along = Math.min(1, this.time / 1200);
    const x = Math.round(WIDTH + 30 - along * 78);
    const step = along < 1 ? Math.floor(this.time / 160) % 2 : 0;
    drawPet(s, pet, x, FLOOR - step * 2, { mood: 'happy', look: along < 1 ? -1 : 0, scale: 2 });
    s.sprite(SUITCASE, x + 21, FLOOR - 9 - step);
    if (this.time >= 800) s.centered(words.keys.answer, 87);
  }

  describe(): string {
    const { asks, question, keys } = t().stay;
    return `${asks(this.guest.nick)} ${question} ${petName(this.guest.pet)}. ${keys.answer}`;
  }
}

const TASKS = ['feed', 'play', 'clean', 'medicine', 'more'] as const;

/** A relative's pet, with what can be done for it. */
export class CareScene implements Scene {
  private selected = 0;
  private time = 0;
  private sure = 0;

  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly id: string, private readonly back: () => void) {}

  private get guest(): GuestPet | null {
    return this.family.guests.find(({ id }) => id === this.id) ?? null;
  }

  press(button: Button): void {
    const { app } = this;
    if (this.sure > 0) {
      this.sure = 0;
      if (button !== 'B') return app.beep('click');
      this.family.giveBack(this.id);
      app.beep('good');
      this.back();
      return app.say(t().stay.sentBack);
    }
    if (button === 'B') return this.choose(TASKS[this.selected]!);
    app.beep('click');
    if (button === 'C') return this.back();
    this.selected = (this.selected + 1) % TASKS.length;
  }

  private choose(task: (typeof TASKS)[number]): void {
    const { app, guest } = this;
    if (!guest) return;
    if (task === 'more') {
      app.beep('confirm');
      this.sure = SURE_MS;
      return;
    }
    const did = task === 'feed' ? 'meal' : task;
    const { pet, refused } = act(guest.pet, did);
    if (refused) {
      app.say(t().refusals[refused]);
      return app.beep('refuse');
    }
    const after = did === 'play' ? rewardPlay(pet, true) : pet;
    this.family.caredFor(this.id, after, did);
    app.beep('confirm');
    const show = { pet: after };
    const done = () => app.go(this);
    app.go(did === 'meal' ? new EatScene(show, MEAL, done)
      : did === 'clean' ? new CleanScene(show, guest.pet.poops, done)
        : did === 'medicine' ? new MedicineScene(show, done) : new PlayScene(app.pet, after, done));
  }

  tick(ms: number): void {
    this.time += ms;
    this.sure = Math.max(0, this.sure - ms);
    if (!this.guest) this.app.home(); // fetched home
  }

  draw(s: Screen): void {
    const { guest } = this;
    if (!guest) return;
    TASKS.forEach((task, i) => {
      const x = 5 + i * 19;
      s.sprite(ICONS[task], x, 2);
      if (i === this.selected) s.invert(x - 3, 0, 16, 14);
    });
    if (needsAttention(guest.pet)) s.sprite(ICONS.attention, 83, 17);
    s.rect(0, FLOOR, WIDTH, 1);
    drawLife(s, guest.pet, this.time, FLOOR, false);
    s.centered(this.sure > 0 ? t().stay.giveBack : `${petName(guest.pet)}, ${guest.nick}`, this.sure > 0 ? 83 : 86);
    if (this.sure > 0) s.centered(t().stay.keys.yesNo, 91);
  }

  describe(): string {
    const { guest } = this;
    if (!guest) return '';
    if (this.sure > 0) return `${t().stay.giveBack} ${t().stay.keys.yesNo}`;
    const { pet, nick } = guest;
    const words = t().say;
    const facts = [
      pet.sleep !== 'awake' && words.asleep, pet.sick && words.sick, pet.hunger < 25 && words.hungry, pet.happy < 25 && words.unhappy,
      pet.energy < 15 && words.tired, pet.poops > 0 && words.poops(pet.poops),
    ].filter(Boolean).join(', ');
    const task = TASKS[this.selected]!;
    return t().stay.sayGuest(petName(pet), nick, facts) + words.selected(task === 'more' ? t().stay.giveBack : t().menu[task]);
  }
}

/** The carer's own pet keeps the guest company. */
class PlayScene extends Interlude {
  constructor(private readonly own: Pet, private readonly guest: Pet, done: () => void) {
    super(2600, done);
  }
  draw(s: Screen): void {
    if (isAlive(this.own)) return drawTogether(s, this.own, this.guest, this.time + 1300, true);
    s.rect(0, FLOOR, WIDTH, 1);
    drawPet(s, this.guest, 48, FLOOR - Math.abs(Math.sin(this.time / 170)) * 9, { mood: 'happy', scale: 2 });
  }
  describe(): string {
    return t().stay.rows.play;
  }
}

/** The pet has been fetched home, and its owner says thank you. */
export class ThanksScene implements Scene {
  private time = 0;

  constructor(private readonly app: App, family: FamilyClient, private readonly guest: GuestPet) {
    family.thanked(guest.id);
    app.update({ pet: cheer(app.pet, THANKS_HAPPY), cared: app.save.cared || careTotal(guest.log) > 0 });
    app.beep('good');
  }

  press(): void {
    if (this.time > 800) this.app.home();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  draw(s: Screen): void {
    s.centered(this.guest.nick, 5);
    s.centered(t().stay.thanks, 15);
    drawTogether(s, this.app.pet, this.guest.pet, this.time + 1300, true);
    s.sprite(HEART, 46, 30 - (Math.floor(this.time / 400) % 2));
    if (this.time > 800) s.centered(t().keys.any, 87);
  }

  describe(): string {
    return `${this.guest.nick}: ${t().stay.thanks}`;
  }
}
