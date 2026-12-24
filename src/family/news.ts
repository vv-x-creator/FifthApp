import type { App } from '../app/app';
import { drawPlant, PLANTS } from '../app/patch';
import type { Seed } from '../app/save';
import type { Scene } from '../app/scenes';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { EGG, HEART } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { FRIEND_HAPPY, VISIT_HAPPY } from '../sim/config';
import { cheer, type Pet } from '../sim/pet';
import type { FamilyClient } from './client';
import type { Favour } from './favours';
import { guestPet } from './guest';
import type { Member } from './protocol';

const FLOOR = 74;

/** What to show about something that has come by post, which is taken care of at once. Null if there's nothing to tell. */
export function favourScene(app: App, family: FamilyClient, id: string, favour: Favour, from: Member): Scene | null {
  // A question waits for its answer, even if the app is closed meanwhile.
  if (favour.kind === 'ask' && app.pet.stage === 'adult' && !app.save.egg.nest && from.card.form) return new EggQuestionScene(app, family, id, from);
  // The rest is taken first, so that closing the app can't deliver it twice.
  family.takeTreasure(id);
  switch (favour.kind) {
    case 'water': return new WateredScene(app, from, favour.seed);
    case 'ask':
      // Too late, if one of the pets has gone or found somebody else. The other one may ask again some day.
      family.answerEgg(from, false);
      return null;
    case 'yes': case 'no': {
      const { egg } = app.save;
      if (!egg.asked.includes(from.id)) return null;
      app.update({ egg: { ...egg, asked: egg.asked.filter((other) => other !== from.id) } });
      if (favour.kind === 'no') return new EggNewsScene(app, from, false);
      return family.promiseEgg(from) ? new EggNewsScene(app, from, true) : null;
    }
  }
}

const present = (pet: Pet): Pet => (pet.stage === 'dead' ? { ...pet, stage: 'egg' } : pet);

/** A relative has watered the plant. It counts for a day on which it had no water, so it never grows twice for one day. */
class WateredScene implements Scene {
  private time = 0;
  private readonly before: number;
  private readonly after: number;

  constructor(private readonly app: App, private readonly from: Member, private readonly seed: Seed) {
    const { patch } = app.save;
    const { days } = PLANTS[seed];
    this.before = patch?.seed === seed ? patch.growth : days;
    if (patch?.seed === seed && patch.growth < days && patch.day < app.today) {
      app.update({ patch: { ...patch, growth: patch.growth + 1, day: Math.max(patch.day + 1, app.today - 1) } });
    }
    this.after = app.save.patch?.seed === seed ? app.save.patch.growth : days;
    app.setPet(cheer(app.pet, VISIT_HAPPY));
    app.tellFamily();
    app.beep('good');
  }

  press(): void {
    if (this.time < 600) return;
    this.app.beep('click');
    this.app.home();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  draw(s: Screen): void {
    const { app, time, seed, from } = this;
    s.centered(from.nick, 4);
    s.centered(t().favours.watered, 13);
    s.rect(0, FLOOR, WIDTH, 1);
    const grown = this.before + (this.after - this.before) * Math.min(1, Math.max(0, time - 1200) / 800);
    drawPlant(s, seed, Math.min(1, grown / PLANTS[seed].days), 47, FLOOR, time, app.now());
    drawPet(s, app.pet, 17, FLOOR - Math.abs(Math.sin(time / 190)) * 4, { mood: 'happy', look: 1 });
    drawPet(s, present(guestPet(from)), 79, FLOOR, { mood: 'happy', look: -1 });
    if (time < 1600) for (let i = 0; i < 9; i++) s.rect(38 + (i % 5) * 4, 30 + ((time / 16 + i * 11) % 40), 1, 3);
    if (time > 600) s.centered(t().keys.any, 88);
  }

  describe(): string {
    return `${this.from.nick}: ${t().favours.watered} ${t().patch.names[this.seed]}`;
  }
}

/** Two pets with an egg between them. */
function drawPair(s: Screen, app: App, from: Member, time: number, egg: boolean): void {
  s.rect(0, FLOOR, WIDTH, 1);
  const hop = (n: number) => (egg ? Math.abs(Math.sin(time / 190 + n)) * 4 : 0);
  drawPet(s, app.pet, 18, FLOOR - hop(0), { mood: 'happy', look: 1 });
  drawPet(s, present(guestPet(from)), 78, FLOOR - hop(1), { mood: 'happy', look: -1 });
  if (!egg) return;
  s.sprite(EGG, 48 - EGG[0]!.length / 2 + [0, 1, 0, -1][Math.floor(time / 250) % 4]!, FLOOR - EGG.length);
  for (let i = 0; i < 4; i++) s.sprite(HEART, 32 + i * 8, FLOOR - 24 - ((time / 45 + i * 9) % 18));
}

/** A best friend asks whether the two pets could have an egg together. */
class EggQuestionScene implements Scene {
  private time = 0;
  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly id: string, private readonly from: Member) {
    app.beep('good');
  }

  press(button: Button): void {
    const { app, family, from } = this;
    if (this.time < 600 || button === 'A') return;
    family.takeTreasure(this.id);
    const yes = button === 'B' && family.promiseEgg(from);
    family.answerEgg(from, yes);
    if (yes) return app.go(new EggNewsScene(app, from, true));
    app.beep('click');
    app.home();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  draw(s: Screen): void {
    const { from, time } = this;
    const words = t().egg;
    s.centered(t().stay.asks(from.nick), 4);
    words.question.forEach((line, i) => s.centered(line, 14 + i * 9));
    drawPair(s, this.app, from, time, false);
    s.sprite(EGG, 48 - EGG[0]!.length / 2, FLOOR - EGG.length);
    s.centered(t().stay.keys.yesNo, 88);
  }

  describe(): string {
    return `${t().stay.asks(this.from.nick)} ${t().egg.question.join(' ')} ${t().stay.keys.yesNo}`;
  }
}

/** The answer. The egg itself comes when it's time for the next pet. */
class EggNewsScene implements Scene {
  private time = 0;
  constructor(private readonly app: App, private readonly from: Member, private readonly yes: boolean) {
    if (yes) app.setPet(cheer(app.pet, FRIEND_HAPPY));
    app.beep(yes ? 'fanfare' : 'click');
  }

  press(): void {
    if (this.time < 800) return;
    this.app.beep('click');
    this.app.home();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  private get lines(): string[] {
    return this.yes ? t().egg.yes : [this.from.nick, ...t().egg.no];
  }

  draw(s: Screen): void {
    this.lines.forEach((line, i) => s.centered(line, 4 + i * 9));
    drawPair(s, this.app, this.from, this.time, this.yes);
    if (this.time > 800) s.centered(t().keys.any, 88);
  }

  describe(): string {
    return this.lines.join(' ');
  }
}
