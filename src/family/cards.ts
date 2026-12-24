import type { App } from '../app/app';
import { formName } from '../app/forms';
import { ListScene, type Scene } from '../app/scenes';
import { drawBuild } from '../display/builds';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { BALLOON, BAT, BUTTERFLY, CANDLE, CLOVER, CREAM_BUN, EASTER_EGG, BLUE_CROSS, GIFT_SPRITES, HEART, HOUSE, LANTERN_PUMPKIN, MOON, NOTE, SLEDGE, SPRUCE, STAR, SUN, TREE, ZED } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { VISIT_HAPPY } from '../sim/config';
import { cheer, type Pet } from '../sim/pet';
import type { FamilyClient } from './client';
import { greetingsAt, type Greeting } from './greetings';
import { guestPet } from './guest';
import type { Member } from './protocol';

const FLOOR = 60;

/** Who to send a postcard to. */
export function openCards(app: App, family: FamilyClient, back: () => void): void {
  const words = t().family;
  const refuse = (text: string) => {
    app.say(text);
    app.beep('refuse');
  };
  if (!family.knowsCards) return refuse(words.offline);
  if (!family.company.length) return refuse(words.alone);
  // The picture needs somebody in it.
  if (app.pet.stage === 'egg') return refuse(t().refusals['STILL AN EGG']);
  if (app.pet.stage === 'dead') return refuse(t().refusals.GONE);
  app.beep('confirm');
  app.go(new ListScene(app, t().cards.who, back, family.company.map((member) => ({
    label: member.nick,
    run: () => chooseGreeting(app, family, member, () => openCards(app, family, back), back),
  }))));
}

/** `done` is where to go once it's been sent. */
export function chooseGreeting(app: App, family: FamilyClient, to: Member, back: () => void, done: () => void, index = 0): void {
  if (!family.canGreet(to)) {
    app.say(t().family.tomorrow);
    return app.beep('refuse');
  }
  app.beep('confirm');
  app.go(new ListScene(app, t().cards.which, back, greetingsAt(app.now()).map((text, i) => ({
    label: t().cards.texts[text],
    run: () => {
      app.beep('confirm');
      app.go(new WriteScene(app, family, to, text, () => chooseGreeting(app, family, to, back, done, i), done));
    },
  })), index));
}

/** The picture side of a postcard: the sender's pet, and something that goes with the words. */
function drawCard(s: Screen, pet: Pet, text: Greeting, time: number): void {
  s.frame(3, 9, WIDTH - 6, 55);
  s.rect(4, FLOOR, WIDTH - 8, 1);
  const beat = Math.floor(time / 500) % 2;
  const pose = { mood: 'happy' as const, look: 1, scale: 2 };
  const stars = (spots: [number, number][]) => spots.forEach(([x, y], i) => { if ((beat + i) % 2) s.sprite(STAR, x, y); });
  const hearts = (n: number) => { for (let i = 0; i < n; i++) s.sprite(HEART, 54 + (i % 3) * 12, 46 - ((time / 70 + i * 13) % 32)); };
  switch (text) {
    case 'morning':
      s.sprite(SUN, 70, 14);
      for (let i = 0; i < 24; i++) s.set(48 + i * 2, FLOOR - 4 - Math.abs(Math.sin(i / 4)) * 5);
      s.sprite(BUTTERFLY[beat]!, 60, 36);
      break;
    case 'night':
      s.sprite(MOON, 74, 14);
      stars([[52, 15], [62, 27], [80, 34]]);
      s.sprite(ZED, 48, 24);
      drawPet(s, pet, 27, FLOOR, { mood: 'asleep', scale: 2 });
      return;
    case 'miss':
      s.sprite(HEART, 58, 22, 5);
      break;
    case 'hug':
    case 'friends':
      hearts(6);
      break;
    case 'congrats':
    case 'birthday':
      s.sprite(GIFT_SPRITES.cake, 58, FLOOR - GIFT_SPRITES.cake.length * 2, 2);
      s.sprite(BALLOON, 52, 16 + beat);
      s.sprite(BALLOON, 82, 18 - beat);
      break;
    case 'thanks':
      for (const [x, up] of [[52, 0], [64, 1], [76, 0]] as const) s.sprite(GIFT_SPRITES.flower, x, FLOOR - GIFT_SPRITES.flower.length - (up && beat ? 1 : 0));
      s.sprite(HEART, 66, 26);
      break;
    case 'luck':
      s.sprite(CLOVER, 56, FLOOR - CLOVER.length * 2, 2);
      stars([[52, 14], [80, 18]]);
      break;
    case 'visit':
      s.sprite(HOUSE, 50, FLOOR - HOUSE.length * 2, 2);
      break;
    case 'christmas':
      s.sprite(TREE, 66, FLOOR - TREE.length);
      stars([[52, 14], [84, 20]]);
      s.frame(52, FLOOR - 9, 11, 9);
      s.rect(57, FLOOR - 9, 1, 9);
      break;
    case 'newyear':
      for (const [x, y, wait] of [[62, 24, 0], [80, 34, 700]] as const) {
        const r = ((time + wait) % 1400) / 100;
        for (let i = 0; i < 10; i++) s.rect(x + Math.cos((i / 10) * Math.PI * 2) * Math.min(r, 10), y + Math.sin((i / 10) * Math.PI * 2) * Math.min(r, 10), r < 10 ? 2 : 1, r < 10 ? 2 : 1);
      }
      s.sprite(NOTE, 52, 40 + beat);
      break;
    case 'valentine':
      for (const [x, y, scale] of [[52, 34, 4], [74, 20, 3], [58, 16, 2]] as const) s.sprite(HEART, x, y + (scale + beat) % 2, scale);
      break;
    case 'shrove':
      // A hill, with a sledge on its way down.
      for (let i = 0; i < 46; i++) s.set(46 + i, FLOOR - Math.round(i * 0.55));
      s.sprite(SPRUCE, 76, FLOOR - 20 - SPRUCE.length);
      s.sprite(SLEDGE, 52, FLOOR - 10);
      s.sprite(CREAM_BUN, 55, 14 + beat);
      break;
    case 'mothers':
      for (let i = 0; i < 4; i++) s.sprite(GIFT_SPRITES.flower, 50 + i * 10, FLOOR - GIFT_SPRITES.flower.length - (i % 2 === beat ? 1 : 0));
      s.sprite(HEART, 62, 20, 3);
      break;
    case 'halloween':
      s.sprite(LANTERN_PUMPKIN, 52, FLOOR - LANTERN_PUMPKIN.length * 2, 2);
      s.sprite(BAT[beat]!, 56, 18);
      s.sprite(BAT[1 - beat]!, 78, 25);
      break;
    case 'fathers':
      s.sprite(GIFT_SPRITES.cake, 58, FLOOR - GIFT_SPRITES.cake.length * 2, 2);
      stars([[52, 15], [66, 20], [82, 14]]);
      break;
    case 'independence':
      s.rect(56, 14, 1, FLOOR - 14);
      s.sprite(BLUE_CROSS, 57, 15 + beat);
      for (const x of [74, 84]) { s.sprite(CANDLE, x, FLOOR - CANDLE.length); if (beat) s.set(x + 2, FLOOR - CANDLE.length - 2); }
      break;
    case 'easter':
      for (const [x, scale] of [[50, 1], [60, 2], [80, 1]] as const) s.sprite(EASTER_EGG, x, FLOOR - EASTER_EGG.length * scale, scale);
      break;
    case 'vappu':
      for (const [x, y] of [[52, 18], [64, 13], [77, 19]] as const) { s.sprite(BALLOON, x, y + beat); for (let i = 0; i < 24; i += 2) s.set(x + 2 + (66 - x) * (i / 24) * 0.8, y + 7 + i); }
      break;
    case 'midsummer':
      drawBuild(s, 'bonfire', 1, time, 68, FLOOR, 0.8);
      break;
  }
  drawPet(s, pet, 27, FLOOR - (text === 'hug' || text === 'congrats' || text === 'birthday' ? beat * 2 : 0), pose);
}

/** Nothing sticks out of the picture, and the words go below it. */
function drawWhole(s: Screen, pet: Pet, text: Greeting, time: number, title: string): void {
  drawCard(s, pet, text, time);
  s.rect(0, 0, WIDTH, 9, false);
  for (const x of [0, WIDTH - 3]) s.rect(x, 0, 3, 65, false);
  for (const x of [3, WIDTH - 4]) s.rect(x, 9, 1, 55);
  s.centered(title, 2);
  s.centered(t().cards.texts[text], 69);
}

/** A look at the card before it goes. */
class WriteScene implements Scene {
  private time = 0;
  constructor(
    private readonly app: App, private readonly family: FamilyClient, private readonly to: Member, private readonly text: Greeting,
    private readonly back: () => void, private readonly done: () => void,
  ) {}

  press(button: Button): void {
    const { app } = this;
    if (button === 'A') return;
    if (button === 'C') {
      // Back to the list, which says for itself that it opened.
      return this.back();
    }
    this.family.greet(this.to, this.text);
    this.done();
    app.say(t().cards.sent);
    app.beep('good');
  }

  tick(ms: number): void {
    this.time += ms;
  }

  draw(s: Screen): void {
    drawWhole(s, this.app.pet, this.text, this.time, t().cards.to(this.to.nick));
    s.centered(t().cards.keys.write, 88);
  }

  describe(): string {
    return `${t().cards.to(this.to.nick)}: ${t().cards.texts[this.text]}. ${t().cards.keys.write}`;
  }
}

/** A postcard has come. */
export class ReadScene implements Scene {
  private time = 0;
  private readonly sender: Pet;

  constructor(private readonly app: App, private readonly family: FamilyClient, id: string, private readonly from: Member, private readonly text: Greeting) {
    // Taken at once, so that closing the app can't deliver it twice.
    family.takeCard(id, from);
    const pet = guestPet(from);
    // By now the sender may be an egg again.
    this.sender = pet.stage === 'dead' ? { ...pet, stage: 'egg' } : pet;
    app.setPet(cheer(app.pet, VISIT_HAPPY));
    app.beep('good');
  }

  press(button: Button): void {
    const { app, family, from } = this;
    if (this.time < 600 || button === 'A') return;
    if (button === 'C') {
      app.beep('click');
      return app.home();
    }
    if (!family.company.some((m) => m.id === from.id)) return app.home();
    chooseGreeting(app, family, from, () => app.home(), () => app.home());
  }

  tick(ms: number): void {
    this.time += ms;
  }

  draw(s: Screen): void {
    drawWhole(s, this.sender, this.text, this.time, this.from.nick);
    s.centered(this.sender.name || (this.sender.stage === 'egg' ? '' : formName(this.sender)), 77);
    if (this.time > 600) s.centered(t().cards.keys.read, 88);
  }

  describe(): string {
    return `${this.from.nick}: ${t().cards.texts[this.text]}. ${t().cards.keys.read}`;
  }
}
