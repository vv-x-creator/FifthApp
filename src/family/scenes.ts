import type { App } from '../app/app';
import { MAX_GIFTS } from '../gifts';
import { formName } from '../app/forms';
import { Cues } from '../app/interlude';
import { ListScene, type Scene } from '../app/scenes';
import { unwrapCues } from '../app/unwrap';
import { drawPet } from '../display/pet-view';
import { drawGarden, drawRoom } from '../display/room';
import { WIDTH, type Screen, type Sprite } from '../display/screen';
import { PRESENT, type Moment } from '../display/moments';
import { BUBBLE, FISH, GIFT_SPRITES, HEART, NOTE, SNACK_BALL, STAR } from '../display/sprites';
import { boardTitle } from '../games';
import type { Button } from '../games/types';
import type { Hobby } from '../hobby';
import { isIndoors } from '../home';
import { t } from '../i18n';
import { GIFT_HAPPY, VISIT_HAPPY } from '../sim/config';
import { cheer, isAlive, type Pet } from '../sim/pet';
import { ChallengeScene } from './challenge';
import { CupScene } from './cup';
import type { Bond, FamilyClient } from './client';
import { openBalls } from './ball';
import { ContestScene } from './contest';
import { openBirthdays } from './feast';
import { openCards } from './cards';
import { openDuels } from './duel';
import { guestPet, homeOf } from './guest';
import { PartyScene, raiseGlasses } from './party';
import { WeekendScene } from './weekend';
import { YardScene } from './yard';
import { ACT_MS, actLine, chooseTrick, drawAct, greetTogether } from './acts';
import { NewsScene } from './family-news';
import { openPresents } from './present';
import { drawFor } from './drawing';
import { StoryScene } from './story';
import { WallScene } from './wall';
import { BOARDS, GIFTS, type ActKind, type Gift, type Mail, type Member } from './protocol';

const FLOOR = 79;
const HOST_X = 24;
const GUEST_X = 71;
const WALK_MS = 1300;
const PLAY_MS = 2600;
const UNWRAPPED_MS = WALK_MS + PRESENT.end;

/** Stands for each hobby in a thought. */
const HOBBY_THOUGHTS: Record<Hobby, Sprite> = { music: NOTE, football: SNACK_BALL, painting: STAR, gardening: GIFT_SPRITES.flower, fishing: FISH };

const petTitle = (member: Member) => member.card.name || formName(member.card);

export function openFamily(app: App, family: FamilyClient, back: () => void, index = 0): void {
  if (!app.save.family) {
    back(); // this may be the way back from a page of a family that is no more
    return app.openFamily();
  }
  void family.sync();
  const words = t().family;
  const again = (at: number) => () => openFamily(app, family, back, at);
  void family.readNews();
  const waiting = () => String(family.throwers.length + family.duels.length || '');
  app.go(new ListScene(app, words.title, back, [
    { label: words.visit, run: () => openRelatives(app, family, again(0)) },
    { label: t().wall.title, note: () => (family.wallUnread ? '!' : ''), run: () => { app.beep('confirm'); app.go(new WallScene(app, family, again(1))); } },
    { label: t().story.menu, note: () => (family.storyUnread ? '!' : ''), run: () => { app.beep('confirm'); app.go(new StoryScene(app, family, again(2))); } },
    { label: t().news.title, note: () => (family.unread ? '!' : ''), run: () => { app.beep('confirm'); app.go(new NewsScene(app, family, again(3))); } },
    { label: words.send, note: waiting, run: () => { app.beep('confirm'); openSending(app, family, again(4)); } },
    {
      label: t().yard.menu,
      run: () => {
        app.beep('confirm');
        app.did('yard');
        app.go(new YardScene(app, family, again(5)));
      },
    },
    { label: words.together, run: () => { app.beep('confirm'); openTogether(app, family, again(6)); } },
    { label: words.invite, run: () => app.openFamily() },
  ], index));
}

/** What goes from one phone to another: cards, the ball and contests. */
function openSending(app: App, family: FamilyClient, back: () => void, index = 0): void {
  if (!app.save.family) return back();
  const again = (at: number) => () => openSending(app, family, back, at);
  app.go(new ListScene(app, t().family.send, back, [
    { label: t().cards.menu, run: () => openCards(app, family, again(0)) },
    { label: t().ball.menu, note: () => (family.throwers.length ? String(family.throwers.length) : ''), run: () => openBalls(app, family, again(1)) },
    { label: t().duel.menu, note: () => (family.duels.length ? String(family.duels.length) : ''), run: () => openDuels(app, family, again(2)) },
  ], index));
}

/** How the family is doing: its goals, and who is best at what. */
function openTogether(app: App, family: FamilyClient, back: () => void, index = 0): void {
  if (!app.save.family) return back();
  const words = t().family;
  const again = (at: number) => () => openTogether(app, family, back, at);
  app.go(new ListScene(app, words.together, back, [
    { label: words.scores, run: () => { app.beep('confirm'); app.go(new RankingScene(app, family, again(0))); } },
    {
      label: t().challenge.menu,
      note: () => (family.challenge ? `${family.challenge.total}/${family.challenge.goal}` : ''),
      run: () => {
        if (!family.challenge) {
          app.say(words.offline);
          return app.beep('refuse');
        }
        app.beep('confirm');
        app.go(new ChallengeScene(app, family, again(1)));
      },
    },
    {
      label: t().weekend.menu,
      note: () => (family.weekend ? `${family.weekend.total}/${family.weekend.goal}` : ''),
      run: () => { app.beep('confirm'); app.go(new WeekendScene(app, family, again(2))); },
    },
    {
      label: t().cup.title,
      note: () => (family.cup?.running ? t().cup.on : ''),
      run: () => {
        if (!family.cup) {
          app.say(words.offline);
          return app.beep('refuse');
        }
        app.beep('confirm');
        app.go(new CupScene(app, family, again(3)));
      },
    },
    { label: t().contest.title, run: () => { app.beep('confirm'); app.go(new ContestScene(app, family, again(4))); } },
    { label: t().feast.title, run: () => openBirthdays(app, family, again(5)) },
  ], index));
}

export function openRelatives(app: App, family: FamilyClient, back: () => void): void {
  const { company } = family;
  const words = t().family;
  const refuse = (text: string) => {
    app.say(text);
    app.beep('refuse');
  };
  if (app.onHoliday) return refuse(t().holiday.away);
  if (!company.length) {
    back(); // the last one may have left during a visit
    return refuse(family.offline ? words.offline : words.alone);
  }
  app.beep('confirm');
  app.go(new ListScene(app, words.visit, back, company.map((member) => ({
    label: member.nick,
    note: () => (member.card.away ? t().holiday.away : t().friends.notes[family.bondWith(member)]),
    run: () => {
      if (!isAlive(app.pet)) return refuse(t().refusals['STILL AN EGG']);
      if (app.pet.sleep !== 'awake') return refuse(t().refusals.ASLEEP);
      if (member.card.stage === 'egg') return refuse(t().refusals['STILL AN EGG']);
      if (member.card.stage === 'dead') return refuse(t().refusals.GONE);
      if (member.card.away) return refuse(t().holiday.away);
      app.beep('confirm');
      app.go(new VisitScene(app, family, member, () => openRelatives(app, family, back)));
    },
  }))));
}

/** One page per game, with this week's best or everyone's best ever. */
class RankingScene implements Scene {
  private page = 0;
  private weekly = true;

  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly back: () => void) {}

  press(button: Button): void {
    this.app.beep('click');
    if (button === 'C') return this.back();
    if (button === 'A') this.page = (this.page + 1) % BOARDS.length;
    else this.weekly = !this.weekly;
  }

  tick(): void {}

  /** The best five, always with one's own row among them. */
  private rows() {
    const all = this.family.ranking(BOARDS[this.page]!, this.weekly)
      .map((row, _i, rows) => ({ ...row, place: 1 + rows.filter((r) => r.score > row.score).length }));
    const mine = all.findIndex((row) => row.mine);
    return mine >= 5 ? [...all.slice(0, 4), all[mine]!] : all.slice(0, 5);
  }

  draw(s: Screen): void {
    const words = t().family;
    s.centered(boardTitle(BOARDS[this.page]!), 5);
    s.centered(this.weekly ? words.week : words.ever, 15);
    s.rect(4, 22, WIDTH - 8, 1);
    const rows = this.rows();
    rows.forEach(({ nick, score, mine, place }, i) => {
      const y = 28 + i * 11;
      const points = String(score);
      s.text(`${place}.`, 8, y);
      s.text(nick, 22, y);
      s.text(points, 88 - points.length * 4, y);
      if (mine) s.invert(5, y - 3, WIDTH - 10, 10);
    });
    if (!rows.length) s.centered(this.family.offline ? words.offline : words.empty, 46);
    s.centered(words.keys, 87);
  }

  describe(): string {
    const rows = this.rows().map((r) => `${r.place}. ${r.nick} ${r.score}`);
    const words = t().family;
    return `${boardTitle(BOARDS[this.page]!)}, ${this.weekly ? words.week : words.ever}: ${rows.join(', ') || words.empty}`;
  }
}

/** Two pets side by side, the guest having walked in from the right. */
export function drawTogether(s: Screen, host: Pet, guest: Pet, time: number, playing: boolean, bond: Bond = 0): void {
  if (playing && bond) return playAsFriends(s, host, guest, time, bond);
  s.rect(0, FLOOR, WIDTH, 1);
  const arrived = Math.min(1, time / WALK_MS);
  const x = WIDTH + 18 - (WIDTH + 18 - GUEST_X) * arrived;
  const step = Math.floor(time / 180) % 2;
  const hop = (beat: number) => (playing ? Math.abs(Math.sin(time / 170 + beat)) * 9 : 0);
  drawPet(s, host, HOST_X, FLOOR - hop(0), { mood: 'happy', look: 1, scale: 2 });
  drawPet(s, guest, x, FLOOR - (arrived < 1 ? step * 2 : hop(1.5)), { mood: 'happy', look: -1, scale: 2 });
  if (playing) {
    for (let i = 0; i < 3; i++) s.sprite(HEART, 40 + i * 6 + Math.sin(time / 200 + i) * 3, 44 - ((time / 40 + i * 9) % 26));
  }
}

/** Friends have games of their own: they throw a ball. Best friends jump up to clap their hands together, too. */
export function playAsFriends(s: Screen, host: Pet, guest: Pet, time: number, bond: Bond): void {
  s.rect(0, FLOOR, WIDTH, 1);
  const pose = { mood: 'happy' as const, scale: 2 };
  if (bond === 2 && time % 5200 < 2600) {
    const beat = (time % 1300) / 1300;
    const jump = Math.sin(beat * Math.PI) * 14;
    drawPet(s, host, HOST_X + jump * 0.35, FLOOR - jump, { ...pose, look: 1 });
    drawPet(s, guest, GUEST_X - jump * 0.35, FLOOR - jump, { ...pose, look: -1 });
    if (beat > 0.4 && beat < 0.75) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const r = 3 + (beat - 0.4) * 26; s.rect(47 + Math.cos(a) * r, 34 + Math.sin(a) * r, 2, 2); }
    return;
  }
  const flight = (time % 1000) / 1000;
  const toGuest = Math.floor(time / 1000) % 2 === 0;
  const at = toGuest ? flight : 1 - flight;
  const caught = flight < 0.2 ? Math.sin((flight / 0.2) * Math.PI) * 4 : 0;
  drawPet(s, host, HOST_X, FLOOR - (toGuest ? caught : 0), { ...pose, look: 1 });
  drawPet(s, guest, GUEST_X, FLOOR - (toGuest ? 0 : caught), { ...pose, look: -1 });
  const ball = GIFT_SPRITES.ball;
  s.sprite(ball, 34 + at * 27 - ball[0]!.length / 2, 48 - Math.sin(flight * Math.PI) * 20);
}

class VisitScene implements Scene {
  private time = 0;
  private playedFor = -1;
  private act: { kind: ActKind; mine: boolean; time: number } | null = null;

  constructor(
    private readonly app: App,
    private readonly family: FamilyClient,
    private readonly member: Member,
    private readonly back: () => void,
  ) {
    family.arrive(member);
  }

  press(button: Button): void {
    const { app, family, member } = this;
    if (this.playedFor >= 0 || (this.act && button !== 'C')) return;
    if (button === 'C') {
      app.beep('click');
      return this.back();
    }
    const tomorrow = () => {
      app.say(t().family.tomorrow);
      app.beep('refuse');
    };
    if (button === 'A') {
      // Playing counts as a visit once a day, and is just fun after that.
      if (!family.canVisit(member, 'play')) return this.start('play', true);
      family.visit(member, 'play');
      app.setPet(cheer(app.pet, VISIT_HAPPY));
      app.beep('good');
      this.playedFor = 0;
      return;
    }
    app.beep('confirm');
    const here = () => app.go(this);
    const doing = (kind: 'wave' | 'coffee') => ({ label: t().acts.names[kind], run: () => { here(); this.start(kind, true); } });
    const open = (index = 0): void => app.go(new ListScene(app, t().acts.title, here, [
      doing('wave'),
      doing('coffee'),
      { label: t().tricks.show1, run: () => chooseTrick(app, () => open(2), (trick) => { here(); this.start(trick, true); }) },
      {
        label: t().family.gift,
        run: () => {
          app.beep('confirm');
          app.go(new ListScene(app, t().family.gift, () => open(3), GIFTS.map((gift) => ({
            label: t().family.gifts[gift],
            run: () => {
              if (!family.canVisit(member, gift)) return tomorrow();
              family.visit(member, gift);
              here();
              app.say(t().family.sent);
              app.beep('good');
            },
          }))));
        },
      },
      { label: t().presents.buy, run: () => openPresents(app, family, member, () => open(4), here) },
      { label: t().drawings.make, run: () => drawFor(app, family, member, here) },
      {
        label: t().party.title,
        run: () => {
          if (!family.canVisit(member, 'party')) return tomorrow();
          app.beep('confirm');
          raiseGlasses(app, here, (strong) => {
            family.visit(member, 'party');
            app.go(new PartyScene(app, guestPet(member), strong, here));
          });
        },
      },
      ...(family.canShareEgg(member) ? [{
        label: t().egg.title,
        run: () => {
          if (app.save.egg.asked.includes(member.id)) {
            app.say(t().egg.waiting);
            return app.beep('refuse');
          }
          family.askForEgg(member);
          here();
          app.say(t().egg.sent);
          app.beep('good');
        },
      }] : []),
    ], index));
    open();
  }

  /** Something done together, by either player. The other one sees it, too, if they're there. */
  private start(kind: ActKind, mine: boolean): void {
    const { app, family, member } = this;
    if (mine) family.act(member, kind);
    greetTogether(app, member);
    app.beep('good');
    this.act = { kind, mine, time: 0 };
  }

  tick(ms: number): void {
    this.time += ms;
    this.family.remain(this.member);
    if (this.playedFor >= 0 && (this.playedFor += ms) > PLAY_MS) this.playedFor = -1;
    if (this.act && (this.act.time += ms) > ACT_MS) this.act = null;
    if (this.act || this.playedFor >= 0 || this.time < WALK_MS) return;
    const theirs = this.family.nextAct(this.member);
    if (theirs) this.start(theirs.kind, false);
  }

  draw(s: Screen): void {
    const home = homeOf(this.member);
    // Off to play in the garden, if they have made one.
    if (this.playedFor >= 0 && home.some((item) => !isIndoors(item))) drawGarden(s, home, FLOOR, this.time, this.app.now(), false, this.app.sky);
    else drawRoom(s, home, FLOOR, this.time, this.app.now(), true, this.app.sky);
    if (this.act) {
      const { kind, mine, time } = this.act;
      s.centered(actLine(kind, mine ? null : this.member), 5);
      return drawAct(s, this.app.pet, guestPet(this.member), kind, mine, time);
    }
    s.centered(petTitle(this.member), 2);
    s.centered(this.member.nick, 9);
    const bond = this.family.bondWith(this.member);
    const playing = this.playedFor >= 0;
    drawTogether(s, this.app.pet, guestPet(this.member), playing && bond ? this.playedFor : this.time, playing, bond);
    // What the host likes to do comes to its mind every now and then.
    const { hobby } = guestPet(this.member);
    if (hobby && !playing && this.time > WALK_MS + 500 && this.time % 6000 < 3500) {
      s.sprite(BUBBLE, 40, 24);
      s.sprite(HOBBY_THOUGHTS[hobby], 44, 27);
    }
    if (this.playedFor < 0) s.centered(t().family.visitKeys, 87);
  }

  describe(): string {
    if (this.act) return actLine(this.act.kind, this.act.mine ? null : this.member);
    return t().say.visit(petTitle(this.member), this.member.nick);
  }
}

/** Shows who came by while the player was away, and lets the pet enjoy it. */
export class MailScene implements Scene {
  private time = 0;
  private readonly cues = new Cues(unwrapCues(WALK_MS));

  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly mail: Mail, private readonly from: Member) {
    // Taken at once, so that closing the app can't deliver it twice.
    family.take(mail);
    app.setPet(cheer(app.pet, GIFT_HAPPY));
    if (this.gift) app.update({ gotGift: true, gifts: [{ kind: this.gift, nick: from.nick, day: app.today }, ...app.save.gifts].slice(0, MAX_GIFTS) });
    app.beep('good');
  }

  private get gift(): Gift | null {
    const { kind } = this.mail;
    return kind === 'play' || kind === 'party' ? null : kind;
  }

  /** A gift is unwrapped over the whole page once the guest has arrived. */
  private get wrapped(): boolean {
    return this.app.bigMoments && this.gift !== null && this.time < UNWRAPPED_MS;
  }

  get moment(): Moment | undefined {
    if (!this.wrapped || this.time < WALK_MS) return undefined;
    const kind = this.mail.kind as Gift;
    return { kind: 'present', time: this.time - WALK_MS, item: GIFT_SPRITES[kind], to: { x: 47.5, y: FLOOR, scale: 1 }, title: this.from.nick, words: t().family.mail[kind] };
  }

  press(): void {
    if (this.time <= 800) return;
    if (this.wrapped) this.time = UNWRAPPED_MS;
    else if (this.mail.kind === 'party') {
      const { app, from } = this;
      raiseGlasses(app, () => app.home(), (strong) => app.go(new PartyScene(app, guestPet(from), strong, () => app.home())));
    } else this.app.home();
  }

  tick(ms: number): void {
    this.time += ms;
    if (this.wrapped) this.cues.reach(this.time, this.app.beep);
  }

  draw(s: Screen): void {
    const { kind } = this.mail;
    s.centered(this.from.nick, 5);
    s.centered(t().family.mail[kind], 15);
    drawTogether(s, this.app.pet, guestPet(this.from), this.time, kind === 'play' && this.time > WALK_MS, this.family.bondWith(this.from));
    if (this.wrapped) return;
    if (this.gift) {
      const drop = Math.min(1, Math.max(0, (this.time - WALK_MS) / 300));
      const x = WIDTH + 1 - (WIDTH + 1 - 43) * Math.min(1, this.time / WALK_MS);
      s.sprite(GIFT_SPRITES[kind as Gift], x, FLOOR - 24 + drop * 15);
      if (drop === 1) s.centered(t().shelf.kept, 25);
    }
    if (this.time > 800) s.centered(t().keys.any, 87);
  }

  describe(): string {
    return `${this.from.nick}: ${t().family.mail[this.mail.kind]}`;
  }
}
