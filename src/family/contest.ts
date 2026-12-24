import { drawArt } from '../art';
import type { App } from '../app/app';
import type { Scene } from '../app/scenes';
import { drawPet } from '../display/pet-view';
import { noise } from '../display/moments';
import { WIDTH, type Screen } from '../display/screen';
import { CROWN, HEART } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { CONTEST_COINS } from '../sim/config';
import { isAlive, type Pet } from '../sim/pet';
import type { FamilyClient, Frame, Trouble } from './client';
import { guestPet } from './guest';
import { themeOf, weekEnd, weekOf, type WallPost } from './protocol';

const DAY = 86_400_000;
export const themeName = (week: number): string => t().contest.themes[themeOf(week)]!;
/** A guest that has died since is an egg again. */
const lively = (pet: Pet): Pet => (isAlive(pet) ? pet : { ...pet, stage: 'egg' });

/** Says how sending something to the wall went. */
export function tellHow(app: App, trouble: Trouble | null, done: string): void {
  const words = t().wall;
  app.say(!trouble ? done : trouble === 'slow-down' ? words.tooMany : t().family.offline);
  app.beep(trouble ? 'refuse' : 'good');
}

/** An easel, with a drawing or an empty sheet. */
function drawEasel(s: Screen, x: number, floor: number, time: number): void {
  for (const side of [-1, 1]) for (let i = 0; i < 28; i++) s.set(x + side * (4 + i * 0.36), floor - 28 + i);
  s.frame(x - 13, floor - 29, 27, 21);
  // Something is being sketched, over and over.
  const steps = Math.floor(time / 60) % 60;
  for (let i = 0; i < Math.min(steps, 40); i++) s.set(x - 9 + i * 0.45, floor - 19 + Math.sin(i / 4) * 5);
}

/** This week's subject, the drawings of it, and who won the last time. */
export class ContestScene implements Scene {
  /** 0 is the subject, and after the drawings comes last week's winner. */
  private page = 0;
  private time = 0;
  private since = 0;

  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly back: () => void) {
    void family.readWall();
  }

  private get week(): number {
    return weekOf(this.app.now());
  }

  private get entries(): WallPost[] {
    return this.family.wall.filter((post) => post.contest === this.week && post.kind === 'art');
  }

  private get pages(): number {
    return 1 + this.entries.length + (this.family.frame ? 1 : 0);
  }

  private get at(): number {
    return Math.min(this.page, this.pages - 1);
  }

  private get entry(): WallPost | undefined {
    return this.at > 0 ? this.entries[this.at - 1] : undefined;
  }

  press(button: Button): void {
    const { app, family, entry } = this;
    if (button === 'C') {
      app.beep('click');
      return this.back();
    }
    if (button === 'A') {
      app.beep('click');
      this.page = (this.at + 1) % this.pages;
      this.time = 0;
      return;
    }
    if (this.at === 0) {
      const { week } = this;
      return app.openDraw('contest', (art) => family.toWall('art', art, week).then((trouble) => {
        if (!trouble) { app.go(this); tellHow(app, null, t().contest.entered); }
        return trouble;
      }));
    }
    if (!entry || family.isMe(entry.from)) return;
    const on = !family.hasHeart(entry);
    void family.heart(entry, on).then((trouble) => tellHow(app, trouble, on ? t().wall.hearted : t().wall.unhearted));
  }

  tick(ms: number): void {
    this.time += ms;
    if ((this.since += ms) > 5000) {
      this.since = 0;
      void this.family.readWall();
    }
  }

  private get keys(): string {
    const { keys } = t().contest;
    const { entry } = this;
    return this.at === 0 ? keys.draw : entry && !this.family.isMe(entry.from) ? keys.heart : keys.look;
  }

  private get left(): string {
    const now = this.app.now();
    return t().contest.left(Math.ceil((weekEnd(weekOf(now)) - now) / DAY));
  }

  draw(s: Screen): void {
    const words = t().contest;
    const { entry, time } = this;
    if (entry) {
      this.sheet(s, entry.body, this.family.nameOf(entry.from), `${this.at}/${this.entries.length}`);
      const from = this.family.memberOf(entry.from);
      if (from) drawPet(s, lively(this.family.isMe(entry.from) ? this.app.pet : guestPet(from)), 82, 80 - Math.floor(time / 500) % 2, { mood: 'happy', look: -1 });
      if (entry.hearts.length) { s.sprite(HEART, 73, 24); s.text(String(entry.hearts.length), 83, 24); }
    } else if (this.at > 0) {
      const { art, member } = this.family.frame!;
      this.sheet(s, art, words.winner, '');
      s.sprite(CROWN, 82 - Math.floor(CROWN[0]!.length / 2), 50);
      drawPet(s, lively(this.family.isMe(member.id) ? this.app.pet : guestPet(member)), 82, 80 - Math.abs(Math.sin(time / 200)) * 4, { mood: 'happy', look: -1 });
    } else {
      const theme = themeName(this.week);
      s.centered(words.title, 4);
      s.rect(4, 11, WIDTH - 8, 1);
      s.centered(words.subject, 16);
      s.centered(theme, 26, 2);
      drawEasel(s, 64, 69, time);
      drawPet(s, lively(this.app.pet), 28, 69 - Math.floor(time / 400) % 2, { mood: 'happy', look: 1 });
      s.rect(4, 69, WIDTH - 8, 1);
      s.centered(words.many(this.entries.length), 72);
      s.centered(this.left, 81);
    }
    s.centered(this.keys, 89);
  }

  private sheet(s: Screen, art: string, title: string, note: string): void {
    s.text(title, 3, 5);
    s.text(note, WIDTH - 2 - note.length * 4, 5);
    s.frame(2, 14, 66, 66);
    drawArt(s, art, 3, 15, 2);
  }

  describe(): string {
    const words = t().contest;
    const { entry } = this;
    const what = entry ? `${this.family.nameOf(entry.from)}, ${this.at}/${this.entries.length}${entry.hearts.length ? `, <3 ${entry.hearts.length}` : ''}`
      : this.at > 0 ? `${words.winner}: ${this.family.frame!.member.nick}` : `${words.subject} ${themeName(this.week)}. ${words.many(this.entries.length)}, ${this.left}`;
    return `${words.title}: ${what}. ${this.keys}`;
  }
}

/** Last week's best drawing is framed. */
export class FrameScene implements Scene {
  private time = 0;
  private readonly mine: boolean;

  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly frame: Frame) {
    this.mine = family.isMe(frame.member.id);
    // Noted at once, so that it's paid only once.
    app.update({ contests: { ...app.save.contests, seen: frame.week }, coins: app.save.coins + (this.mine ? CONTEST_COINS : 0) });
    app.beep('fanfare');
  }

  press(button: Button): void {
    const { app } = this;
    if (this.time < 1000) return;
    app.beep('click');
    if (button === 'B') return app.go(new ContestScene(app, this.family, () => app.home()));
    app.home();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  private get lines(): [string, string] {
    const words = t().contest;
    return this.mine ? [words.youWon, t().life.coins(CONTEST_COINS)] : [this.frame.member.nick, words.won];
  }

  draw(s: Screen): void {
    const { time } = this;
    this.lines.forEach((line, i) => s.centered(line, 2 + i * 7));
    // The picture is hung, swinging a little at first.
    const swing = Math.sin(time / 120) * 5 * Math.exp(-time / 500);
    const x = 14 + swing;
    for (let i = 0; i < 12; i++) s.rect(noise(i + 5) * WIDTH, 17 + ((time / (28 + (i % 3) * 9) + noise(i) * 70) % 66), 1 + (i % 2), 2);
    s.frame(x, 17, 68, 68);
    s.frame(x + 1, 18, 66, 66);
    drawArt(s, this.frame.art, x + 2, 19, 2);
    if (time > 1000) s.centered(t().contest.keys.won, 89);
  }

  describe(): string {
    return `${t().contest.title}: ${this.lines.join(' ')} ${t().contest.keys.won}`;
  }
}
