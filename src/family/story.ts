import { drawArt } from '../art';
import type { App } from '../app/app';
import { ListScene, type Scene } from '../app/scenes';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { LESSON_HAPPY } from '../sim/config';
import type { StoryBook } from './story-book';
import { cheer, isAlive, type Pet } from '../sim/pet';
import type { FamilyClient, Trouble } from './client';
import { guestPet } from './guest';
import { STORY_PAGES, type StoryPage } from './protocol';
import { wrap } from './wall-text';

const REFRESH_MS = 8000;

/** The words each story starts with, one after another. */
export const openingOf = (n: number): string => { const { openings } = t().story; return openings[(n - 1) % openings.length]!; };

/** A story as a book: the cover with its first words, a page from each writer, and the end or the place to go on from. */
export class StoryScene implements Scene {
  /** The page being read: 0 is the cover. Null until the player turns one. */
  private at: number | null = null;
  private time = 0;
  private since = 0;
  private readonly seen: number;

  /** Without a number, the one being written, or the one before it if its end hasn't been read. */
  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly back: () => void, private n?: number) {
    this.seen = app.save.storySeen;
    void family.readStory();
  }

  private get number(): number {
    const now = this.family.storyNow;
    return this.n ?? (this.unread(now - 1) >= 0 ? now - 1 : now);
  }

  /** The first page of a story that others have written since the player last looked. */
  private unread(n: number): number {
    return this.family.storyPages(n).findIndex((page) => page.at > this.seen && !this.family.isMe(page.from));
  }

  private get pages(): StoryPage[] {
    return this.family.storyPages(this.number);
  }

  private get done(): boolean {
    return this.number < this.family.storyNow;
  }

  /** Opens where the player left off. */
  private get place(): number {
    if (this.at !== null) return Math.min(this.at, this.pages.length + 1);
    // The first page of all comes after the cover.
    const fresh = this.unread(this.number);
    return fresh > 0 ? fresh + 1 : 0;
  }

  private get page(): StoryPage | undefined {
    return this.pages[this.place - 1];
  }

  private get atEnd(): boolean {
    return this.place > this.pages.length;
  }

  press(button: Button): void {
    const { app, family } = this;
    if (button === 'C') {
      app.beep('click');
      return this.back();
    }
    if (!family.storyKnown) return;
    // What's being read stays, even if somebody finishes it meanwhile.
    this.n = this.number;
    this.at = this.place;
    if (button === 'A') {
      app.beep('click');
      this.at = this.atEnd ? 0 : this.at + 1;
      this.time = 0;
      return;
    }
    if (this.at === 0) return this.openOld();
    if (this.atEnd) return this.goOn();
    this.openPage(this.page!);
  }

  private get old(): number[] {
    return this.family.oldStories.filter((n) => n !== this.number);
  }

  /** Finished ones, the newest first. */
  private openOld(): void {
    const { app, family, old } = this;
    if (!old.length) return;
    app.beep('confirm');
    const here = () => app.go(this);
    const open = (index = 0): void => app.go(new ListScene(app, t().story.old, here, old.map((n, i) => ({
      label: t().story.title(n),
      run: () => { app.beep('confirm'); app.go(new StoryScene(app, family, () => open(i), n)); },
    })), index));
    open();
  }

  private openPage(page: StoryPage): void {
    const { app, family } = this;
    const { wall, story } = t();
    const mine = family.isMe(page.from);
    const here = () => app.go(this);
    const look = () => { app.beep('confirm'); app.go(new PictureScene(app, family.nameOf(page.from), page.art!, here)); };
    if (!mine) return page.art ? look() : undefined;
    app.beep('confirm');
    app.go(new ListScene(app, story.mine, here, [
      ...(page.art ? [{ label: story.look, run: look }] : []),
      {
        label: wall.remove,
        run: () => {
          app.beep('confirm');
          app.go(new ListScene(app, wall.sure, here, [
            { label: wall.no, run: () => { app.beep('click'); here(); } },
            { label: wall.yes, run: () => { here(); void family.offStory(page).then((trouble) => this.tell(trouble, wall.removed)); } },
          ]));
        },
      },
    ]));
  }

  private tell(trouble: Trouble | null, done: string): void {
    this.app.say(!trouble ? done : trouble === 'late' ? t().story.others : trouble === 'slow-down' ? t().wall.tooMany : t().family.offline);
    this.app.beep(trouble ? 'refuse' : 'good');
  }

  /** A finished one can be kept as a picture, and then there's the next to write. */
  private openDone(): void {
    const { app, family } = this;
    const words = t().story;
    app.beep('confirm');
    app.go(new ListScene(app, words.title(this.number), () => app.go(this), [
      { label: words.book, run: () => app.openShare(this.book) },
      { label: words.fresh2, run: () => { app.beep('confirm'); app.go(new StoryScene(app, family, this.back, family.storyNow)); } },
    ]));
  }

  private petOf(from: string): Pet | null {
    const writer = this.family.memberOf(from);
    const guest = writer && guestPet(writer);
    return guest ? (isAlive(guest) ? guest : { ...guest, stage: 'egg' }) : null;
  }

  private get book(): StoryBook {
    const pets = new Map(this.pages.map(({ from }) => [from, this.petOf(from)]));
    return {
      story: this.number, opening: openingOf(this.number), writers: [...pets.keys()].map((id) => this.family.nameOf(id)),
      pages: this.pages.map(({ text, art, from }) => ({ text, art, pet: pets.get(from)! })),
    };
  }

  /** The sentence comes first, and then a picture for it, if the writer likes. */
  private goOn(): void {
    const { app, family } = this;
    const words = t().story;
    if (this.done) return this.openDone();
    if (!family.myTurn) {
      app.say(words.others);
      return app.beep('refuse');
    }
    const story = this.number;
    const here = () => app.go(this);
    const send = async (art: string | null): Promise<Trouble | null> => {
      const trouble = await family.toStory(story, family.storyDraft, art);
      if (trouble) return trouble;
      family.storyDraft = '';
      app.setPet(cheer(app.pet, LESSON_HAPPY));
      this.at = this.pages.length;
      this.time = 0;
      here();
      this.tell(null, this.done ? words.finished : words.added);
      if (this.done) app.beep('fanfare');
      return null;
    };
    const write = () => app.openWrite((text) => { family.storyDraft = text; illustrate(); return Promise.resolve(null); }, 'story');
    const illustrate = (): void => {
      let sending = false;
      app.go(new ListScene(app, words.picture, here, [
        { label: words.draw, run: () => app.openDraw('story', send) },
        {
          label: words.plain,
          run: () => {
            if (sending) return;
            sending = true;
            void send(null).then((trouble) => { sending = false; if (trouble) this.tell(trouble, ''); });
          },
        },
        { label: words.rewrite, run: write },
      ]));
    };
    if (!family.storyDraft) return write();
    app.beep('confirm');
    illustrate();
  }

  tick(ms: number): void {
    this.time += ms;
    this.family.storySeen();
    if ((this.since += ms) > REFRESH_MS) {
      this.since = 0;
      void this.family.readStory();
    }
  }

  private get keys(): string {
    const { keys } = t().story;
    const { page } = this;
    if (page) return this.family.isMe(page.from) ? keys.mine : page.art ? keys.picture : keys.next;
    if (this.atEnd && this.place > 0) return this.done ? keys.done : this.family.myTurn ? keys.write : keys.others;
    return this.old.length ? keys.cover : keys.read;
  }

  /** What's written on the cover, or after the last page. */
  private get lines(): string[] {
    const words = t().story;
    if (this.place === 0) return wrap(openingOf(this.number), 21);
    if (this.done) return [words.end, '', ...wrap([...new Set(this.pages.map(({ from }) => this.family.nameOf(from)))].join(', '), 21).slice(0, 4)];
    return [words.then, '', words.left(STORY_PAGES - this.pages.length), ...(this.family.myTurn ? [] : [words.others])];
  }

  draw(s: Screen): void {
    const words = t().story;
    const { page, place, time, family } = this;
    if (!family.storyKnown) {
      s.centered(words.menu, 3);
      s.centered(family.offline ? t().family.offline : words.wait, 44);
      return s.centered(t().keys.back, 89);
    }
    if (page) {
      const from = family.nameOf(page.from);
      const count = `${place}/${this.pages.length}`;
      s.text(from, 3, 3);
      s.text(count, WIDTH - 2 - count.length * 4, 3);
      const pet = this.petOf(page.from);
      const hop = time < 1200 ? Math.abs(Math.sin(time / 150)) * 3 : Math.floor(time / 500) % 2;
      if (page.art) {
        s.frame(45, 11, 34, 34);
        drawArt(s, page.art, 46, 12, 1);
        if (pet) drawPet(s, pet, 24, 45 - hop, { mood: 'happy', look: 1 });
      } else if (pet) drawPet(s, pet, 48, 45 - hop, { mood: 'happy', scale: 2 });
      s.rect(0, 47, WIDTH, 1);
      // Appears a letter at a time, as if told aloud.
      let left = Math.floor(time / 35);
      wrap(page.text, 22).forEach((line, i) => {
        s.text(line.slice(0, Math.max(0, left)), 4, 53 + i * 8);
        left -= line.length;
      });
    } else {
      // The covers of a book, and its spine.
      s.frame(0, 1, WIDTH, 82);
      s.rect(3, 1, 1, 82);
      s.centered(words.title(this.number), 7);
      s.rect(20, 15, 56, 1);
      const { lines } = this;
      const top = place === 0 ? 24 : 30;
      lines.forEach((line, i) => s.centered(line, top + i * 8));
      if (place === 0) {
        const { pet } = this.app;
        if (isAlive(pet)) drawPet(s, pet, 48, 80 - (Math.floor(time / 500) % 2), { mood: 'happy' });
      }
    }
    s.centered(this.keys, 89);
  }

  describe(): string {
    const words = t().story;
    const { page, family } = this;
    if (!family.storyKnown) return `${words.menu}. ${family.offline ? t().family.offline : words.wait}`;
    const text = page ? `${family.nameOf(page.from)} ${this.place}/${this.pages.length}: ${page.text}${page.art ? ` (${t().wall.drawing})` : ''}` : this.lines.filter(Boolean).join(' ');
    return `${words.title(this.number)}. ${text} ${this.keys}`;
  }
}

/** A page's picture in full size. */
class PictureScene implements Scene {
  constructor(private readonly app: App, private readonly nick: string, private readonly art: string, private readonly back: () => void) {}

  press(): void {
    this.app.beep('click');
    this.back();
  }

  tick(): void {}

  draw(s: Screen): void {
    s.centered(this.nick, 4);
    s.frame(14, 15, 68, 68);
    s.frame(15, 16, 66, 66);
    drawArt(s, this.art, 16, 17, 2);
    s.centered(t().keys.any, 88);
  }

  describe(): string {
    return `${t().wall.drawing}, ${this.nick}. ${t().keys.any}`;
  }
}
