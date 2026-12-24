import type { App } from '../app/app';
import { Interlude } from '../app/interlude';
import { ListScene } from '../app/scenes';
import { drawRoom } from '../display/room';
import { WIDTH, type Screen } from '../display/screen';
import { HEART, MUG } from '../display/sprites';
import { drawPet } from '../display/pet-view';
import { t } from '../i18n';
import { VISIT_HAPPY } from '../sim/config';
import { cheer, type Pet } from '../sim/pet';
import type { FamilyClient } from './client';
import { guestPet } from './guest';
import { drawTrick } from '../display/tricks';
import { isTrick, knownTricks } from '../tricks';
import { GREETINGS_IN_PERSON, type ActKind, type Member, type Trick } from './protocol';

const FLOOR = 79;
const LEFT = 24;
const RIGHT = 71;
export const ACT_MS = 3600;

/** The player's own pet is on the left. `mine` tells who started it. */
export function drawAct(s: Screen, own: Pet, other: Pet, kind: ActKind, mine: boolean, time: number): void {
  s.rect(0, FLOOR, WIDTH, 1);
  const hop = (speed: number, beat = 0) => Math.abs(Math.sin(time / speed + beat));
  const pose = { mood: 'happy' as const, scale: 2 };
  if (kind === 'play') {
    drawPet(s, own, LEFT, FLOOR - hop(170) * 9, { ...pose, look: 1 });
    drawPet(s, other, RIGHT, FLOOR - hop(170, 1.5) * 9, { ...pose, look: -1 });
    for (let i = 0; i < 3; i++) s.sprite(HEART, 40 + i * 6 + Math.sin(time / 200 + i) * 3, 44 - ((time / 40 + i * 9) % 26));
    return;
  }
  if (kind === 'coffee') {
    const sip = time % 1400 > 800;
    drawPet(s, own, LEFT - 6, FLOOR, { ...pose, mood: sip ? 'eating' : 'happy', look: 1 });
    drawPet(s, other, RIGHT + 7, FLOOR, { ...pose, mood: sip ? 'happy' : 'eating', look: -1 });
    s.rect(37, 69, 21, 2);
    s.rect(47, 71, 2, 8);
    for (const x of [38, 49]) {
      s.sprite(MUG, x, 62);
      for (let i = 0; i < 3; i++) s.set(x + 3 + Math.sin(time / 220 + i + x), 60 - ((time / 90 + i * 5) % 14));
    }
    return;
  }
  if (isTrick(kind)) {
    // One performs, and the other can hardly stand still.
    const joy = time > 1000 ? hop(140) * 5 : 0;
    drawPet(s, mine ? other : own, mine ? RIGHT : LEFT, FLOOR - joy, { ...pose, look: mine ? -1 : 1 });
    drawTrick(s, mine ? own : other, kind, mine ? LEFT : RIGHT, FLOOR, time - 300, mine ? 1 : -1);
    if (time > 1800) for (let i = 0; i < 2; i++) s.sprite(HEART, (mine ? RIGHT : LEFT) - 6 + i * 7, 42 - ((time / 45 + i * 8) % 20));
    return;
  }
  // Whoever started waves first, and the other waves back.
  const back = time > 1500;
  const waving = [mine || back, !mine || back] as const;
  drawPet(s, own, LEFT, FLOOR - (waving[0] ? hop(150) * 5 : 0), { ...pose, look: 1 });
  drawPet(s, other, RIGHT, FLOOR - (waving[1] ? hop(150) * 5 : 0), { ...pose, look: -1 });
  const hello = t().acts.hello;
  waving.forEach((on, i) => {
    if (!on) return;
    const width = hello.length * 4 + 5;
    const x = i ? WIDTH - width - 3 : 3;
    s.frame(x, 24, width, 11);
    s.text(hello, x + 3, 27);
    s.rect(i ? x + 5 : x + width - 7, 35, 2, 2);
  });
}

/** At home, with whoever is on a visit. */
export class ActScene extends Interlude {
  constructor(private readonly app: App, private readonly member: Member, private readonly kind: ActKind, private readonly mine: boolean) {
    super(ACT_MS, () => app.home());
    greetTogether(app, member);
    app.beep('good');
  }

  draw(s: Screen): void {
    const { app } = this;
    drawRoom(s, app.save.home.placed, FLOOR, this.time, app.now(), false, app.sky);
    drawAct(s, app.pet, guestPet(this.member), this.kind, this.mine, this.time);
    s.centered(this.line, 5);
  }

  private get line(): string {
    return actLine(this.kind, this.mine ? null : this.member);
  }

  describe(): string {
    return this.line;
  }
}

export const actLine = (kind: ActKind, from: Member | null): string =>
  (from ? `${from.nick}: ` : '') + (!isTrick(kind) ? t().acts.said[kind] : from ? t().tricks.shown : t().tricks.names[kind]);

/** What the pet knows, to be shown to somebody. */
export function chooseTrick(app: App, back: () => void, show: (trick: Trick) => void): void {
  const tricks = knownTricks(app.pet);
  if (!tricks.length) {
    app.say(t().tricks.none);
    return app.beep('refuse');
  }
  app.beep('confirm');
  app.go(new ListScene(app, t().tricks.title, back, tricks.map((trick) => ({ label: t().tricks.names[trick], run: () => show(trick) }))));
}

/** The day's first moment together is a joy. The rest are for fun. */
export function greetTogether(app: App, member: Member): void {
  if (app.family?.firstToday(member)) app.setPet(cheer(app.pet, VISIT_HAPPY));
}

/** What there is to do with somebody who has come to visit. */
export function openGuest(app: App, family: FamilyClient, member: Member, back: () => void): void {
  app.beep('confirm');
  const start = (kind: ActKind) => {
    const why = !family.visitors.some((v) => v.member.id === member.id) ? t().acts.left : app.pet.sleep !== 'awake' ? t().refusals.ASLEEP : null;
    if (why) {
      app.say(why);
      return app.beep('refuse');
    }
    family.act(member, kind);
    app.go(new ActScene(app, member, kind, true));
  };
  app.go(new ListScene(app, member.nick, back, [
    ...GREETINGS_IN_PERSON.map((kind) => ({ label: t().acts.names[kind], run: () => start(kind) })),
    { label: t().tricks.show1, run: () => chooseTrick(app, () => openGuest(app, family, member, back), start) },
  ]));
}
