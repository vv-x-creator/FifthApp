import type { App } from '../app/app';
import { ListScene, type Scene } from '../app/scenes';
import { drawBunting, drawCandleCake } from '../app/surprises';
import { noise, type Moment } from '../display/moments';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { WISH_COINS, WISH_HAPPY } from '../sim/config';
import { cheer, isAlive, type Pet } from '../sim/pet';
import type { FamilyClient } from './client';
import { drawFor } from './drawing';
import { BIRTHDAY_WISH } from './greetings';
import { guestPet } from './guest';
import { nextBirthday, type Member } from './protocol';

const FLOOR = 79;
const DAY = 86_400_000;
const SHOW_MS = 6000;
export const birthdayText = (birthday: string): string => { const [month, day] = birthday.split('-').map(Number); return `${day}.${month}.`; };
/** Local time as if it were UTC. */
const localTime = (now: number): number => now - new Date(now).getTimezoneOffset() * 60_000;
export const daysTo = (birthday: string, now: number): number => {
  const local = localTime(now);
  return Math.round((nextBirthday(birthday, local) - Math.floor(local / DAY) * DAY) / DAY);
};

/** What the player says to whoever has a birthday. */
function openWishes(app: App, family: FamilyClient, to: Member, back: () => void): void {
  app.beep('confirm');
  app.go(new ListScene(app, to.nick, back, [
    {
      label: t().feast.wish,
      run: () => {
        const why = !family.knowsCards ? t().family.offline : !family.canGreet(to) ? t().family.tomorrow : null;
        if (!why) { family.greet(to, BIRTHDAY_WISH); back(); }
        app.say(why ?? t().cards.sent);
        app.beep(why ? 'refuse' : 'good');
      },
    },
    { label: t().drawings.make, run: () => drawFor(app, family, to, back) },
  ]));
}

/** Everyone's, the next one first. */
export function openBirthdays(app: App, family: FamilyClient, back: () => void): void {
  const words = t().feast;
  const now = app.now();
  const known = family.relatives.filter((m) => m.birthday).sort((a, b) => daysTo(a.birthday!, now) - daysTo(b.birthday!, now));
  app.beep('confirm');
  app.go(new ListScene(app, words.title, back, [
    { label: words.mine, note: () => (app.save.birthday ? birthdayText(app.save.birthday) : ''), run: () => app.openBirthday() },
    ...known.map((member) => ({
      label: member.nick,
      note: () => (daysTo(member.birthday!, app.now()) ? birthdayText(member.birthday!) : words.today),
      run: () => {
        const days = daysTo(member.birthday!, app.now());
        if (!days) return openWishes(app, family, member, () => openBirthdays(app, family, back));
        app.say(words.days(days));
        app.beep('click');
      },
    })),
  ]));
}

/** A birthday to celebrate today: a relative, null for the player's own, or undefined for nobody's. */
export function nextFeast(app: App): Member | null | undefined {
  const { birthday, feasts } = app.save;
  const now = app.now();
  const due = (day: string | null | undefined, id: string) => Boolean(day) && feasts[id] !== new Date(now).getFullYear() && daysTo(day!, now) === 0;
  return due(birthday, 'me') ? null : app.family?.relatives.find((m) => due(m.birthday, m.id));
}

/** The player's own birthday, or a relative's, with everyone's pets around the cake. */
export class FeastScene implements Scene {
  private time = 0;
  private blown = -1;
  private readonly guests: Pet[];

  /** Without a member it's the player's own. */
  constructor(private readonly app: App, private readonly family: FamilyClient | null, private readonly member: Member | null) {
    const others = (family?.relatives ?? []).filter((m) => m !== member && !m.card.away).map(guestPet).filter((pet) => isAlive(pet) && pet.stage !== 'egg');
    this.guests = (member ? [app.pet, ...others] : others).slice(0, 2);
    // Noted at once: once a year, even if the day is changed.
    app.update({ feasts: { ...app.save.feasts, [member?.id ?? 'me']: new Date(app.now()).getFullYear() } });
    app.beep('fanfare');
  }

  get moment(): Moment | undefined {
    return !this.member && this.app.bigMoments && this.blown >= 0 && this.blown < SHOW_MS ? { kind: 'fireworks', time: this.blown } : undefined;
  }

  press(button: Button): void {
    const { app, member } = this;
    if (this.time < 1200) return;
    if (member) {
      if (button === 'B') return openWishes(app, this.family!, member, () => app.home());
      app.beep('click');
      return app.home();
    }
    if (this.blown < 0) {
      this.blown = 0;
      app.update({ coins: app.save.coins + WISH_COINS, pet: cheer(app.pet, WISH_HAPPY) });
      app.photograph('feast', this.guests);
      app.beep('good');
    } else if (this.blown > 1500) app.home();
  }

  tick(ms: number): void {
    this.time += ms;
    if (this.blown >= 0) this.blown += ms;
  }

  private get lines(): [string, string] {
    const words = t().feast;
    if (this.member) return [this.member.nick, words.theirs];
    return [words.happy, this.blown < 0 ? this.app.save.family?.nick ?? this.app.pet.name : t().life.coins(WISH_COINS)];
  }

  private get keys(): string {
    return this.member ? t().feast.keys : this.blown < 0 ? t().surprise.blow : t().keys.any;
  }

  draw(s: Screen): void {
    const { time, blown, guests, app, member } = this;
    this.lines.forEach((line, i) => s.centered(line, 4 + i * 9));
    drawBunting(s);
    s.rect(0, FLOOR, WIDTH, 1);
    const glad = blown >= 0 || member !== null;
    const hop = (i: number) => (glad ? Math.abs(Math.sin(time / 170 + i)) * 6 : 0);
    if (guests[0]) drawPet(s, guests[0], 11, FLOOR - hop(1), { mood: 'happy', look: 1 });
    if (guests[1]) drawPet(s, guests[1], 85, FLOOR - hop(2), { mood: 'happy', look: -1 });
    const hero = member ? guestPet(member) : app.pet;
    drawPet(s, isAlive(hero) ? hero : { ...hero, stage: 'egg' }, 37, FLOOR - hop(0), { mood: glad ? 'happy' : 'eating', look: 1, scale: 2 });
    drawCandleCake(s, 57, FLOOR, time, blown);
    if (glad) for (let i = 0; i < 12; i++) s.rect(noise(i + 5) * WIDTH, 28 + ((time / 25 + noise(i) * 50) % 50), 1 + (i % 2), 2);
    if (time >= 1200 && (blown < 0 || blown > 1500)) s.centered(this.keys, 87);
  }

  describe(): string {
    return `${this.lines.join(' ')} ${this.keys}`;
  }
}
