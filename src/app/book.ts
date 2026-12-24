import { BOOK, collected, isRare, pageOf, PLACES, PLANT_KINDS, SOUVENIRS, type BookItem, type BookPage } from '../book';
import { BOOK_SPRITES } from '../display/finds';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { HEART } from '../display/sprites';
import type { FamilyClient } from '../family/client';
import { guestPet } from '../family/guest';
import type { Member } from '../family/protocol';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { VISIT_HAPPY } from '../sim/config';
import { cheer } from '../sim/pet';
import type { App } from './app';
import { ListScene, type Scene } from './scenes';

const COLUMNS = 4;
const CELL_W = 23;
const CELL_H = 21;
const PAGES = Object.keys(BOOK) as BookPage[];

/** The collection: a page of fish and a page of what the garden gives. */
export function openBook(app: App, back: () => void, index = 0): void {
  const words = t().book;
  app.go(new ListScene(app, words.title, back, PAGES.map((page, i) => ({
    label: words.pages[page],
    note: () => `${collected(app.save.book, page)}/${BOOK[page].length}`,
    run: () => { app.beep('confirm'); app.go(new PageScene(app, page, () => openBook(app, back, i))); },
  })), index));
}

/** Whatever hasn't been found yet is only a question mark. */
class PageScene implements Scene {
  constructor(private readonly app: App, private readonly page: BookPage, private readonly back: () => void, private at = 0) {}

  private get item(): BookItem {
    return BOOK[this.page][this.at]!;
  }

  press(button: Button): void {
    const { app, page, back, at } = this;
    app.beep(button === 'B' ? 'confirm' : 'click');
    if (button === 'C') return back();
    if (button === 'B') return app.go(new ItemScene(app, this.item, () => app.go(new PageScene(app, page, back, at))));
    this.at = (at + 1) % BOOK[page].length;
  }

  tick(): void {}

  private get caption(): string {
    const { book } = this.app.save;
    return book[this.item] ? `${t().book.names[this.item]} ${book[this.item]}` : t().book.unknown;
  }

  draw(s: Screen): void {
    const { book } = this.app.save;
    s.centered(`${t().book.pages[this.page]} ${collected(book, this.page)}/${BOOK[this.page].length}`, 3);
    BOOK[this.page].forEach((item, i) => {
      const [x, y] = [2 + (i % COLUMNS) * CELL_W, 11 + Math.floor(i / COLUMNS) * CELL_H];
      if (book[item]) {
        const sprite = BOOK_SPRITES[item];
        s.sprite(sprite, x + Math.round((CELL_W - sprite[0]!.length) / 2), y + Math.round((CELL_H - sprite.length) / 2));
      } else s.text('?', x + 10, y + 8);
      if (i === this.at) for (const [dx, w] of [[0, 5], [CELL_W - 5, 5]] as const) for (const dy of [0, CELL_H - 1]) {
        s.rect(x + dx, y + dy, w, 1);
        s.rect(x + (dx ? CELL_W - 1 : 0), y + (dy ? CELL_H - 5 : 0), 1, 5);
      }
    });
    s.centered(this.caption, 78);
    s.centered(t().book.keys.page, 88);
  }

  describe(): string {
    return `${t().book.pages[this.page]}: ${this.caption}. ${t().book.keys.page}`;
  }
}

/** One thing up close, which can be given to a relative if there's more than one. */
class ItemScene implements Scene {
  private time = 0;
  constructor(private readonly app: App, private readonly item: BookItem, private readonly back: () => void) {}

  private get many(): number {
    return this.app.save.book[this.item] ?? 0;
  }

  press(button: Button): void {
    const { app } = this;
    if (button === 'A') return;
    if (button === 'C' || !this.many) {
      app.beep('click');
      return this.back();
    }
    chooseReceiver(app, this.item, () => app.go(this));
  }

  tick(ms: number): void {
    this.time += ms;
  }

  private get lines(): string[] {
    const words = t().book;
    const { item, many } = this;
    const page = pageOf(item);
    const how = page === 'fish' ? words.how.fish : (PLANT_KINDS as readonly string[]).includes(item) ? words.how.plant : page === 'trips' ? words.how[PLACES.find((place) => (SOUVENIRS[place] as readonly string[]).includes(item))!] : words.how.find;
    if (!many) return [words.unknown, isRare(item) ? words.rare : '', how];
    return [words.names[item], isRare(item) ? words.rare : '', words.count(many)];
  }

  private get keys(): string {
    return this.many ? t().book.keys.item : t().keys.back;
  }

  draw(s: Screen): void {
    if (this.many) {
      const sprite = BOOK_SPRITES[this.item];
      const w = Math.max(...sprite.map((row) => row.length));
      const swim = pageOf(this.item) === 'fish' && this.item !== 'boot' ? Math.sin(this.time / 500) * 5 : 0;
      s.sprite(sprite, Math.round(48 - (w * 3) / 2 + swim), Math.round(28 - (sprite.length * 3) / 2) + 1, 3);
    } else s.text('?', 40, 13, 6);
    this.lines.forEach((line, i) => s.centered(line, 54 + i * 10));
    s.centered(this.keys, 88);
  }

  describe(): string {
    return `${this.lines.filter(Boolean).join('. ')}. ${this.keys}`;
  }
}

/** Relatives who could do with one. */
function chooseReceiver(app: App, item: BookItem, back: () => void): void {
  const words = t().book;
  const { family } = app;
  const refuse = (text: string) => {
    app.say(text);
    app.beep('refuse');
  };
  if (!family?.company.length) return refuse(family?.offline && app.save.family ? t().family.offline : t().family.alone);
  if (!family.knowsCards) return refuse(t().family.offline);
  if ((app.save.book[item] ?? 0) < 2) return refuse(words.only);
  app.beep('confirm');
  app.go(new ListScene(app, t().cards.who, back, family.company.map((member) => ({
    label: member.nick,
    run: () => {
      // The last spare one may have gone to somebody else.
      if (!family.canGive(member)) return refuse(t().family.tomorrow);
      if (!family.give(member, item)) return refuse(words.only);
      back();
      app.say(t().family.sent);
      app.beep('good');
    },
  }))));
}

/** A relative has given something for the collection. */
export class TreasureScene implements Scene {
  private time = 0;
  private readonly fresh: boolean;

  constructor(private readonly app: App, family: FamilyClient, id: string, private readonly from: Member, private readonly item: BookItem) {
    // Taken at once, so that closing the app can't deliver it twice.
    family.takeTreasure(id);
    this.fresh = app.collect(item);
    app.setPet(cheer(app.pet, VISIT_HAPPY));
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

  private get line(): string {
    const name = t().book.names[this.item];
    return this.fresh ? t().book.fresh(name) : name;
  }

  draw(s: Screen): void {
    const { time, item, from, app } = this;
    s.centered(from.nick, 4);
    s.centered(t().book.gave, 13);
    const guest = guestPet(from);
    s.rect(0, 66, WIDTH, 1);
    // It's handed over from one to the other.
    const across = Math.min(1, time / 900);
    drawPet(s, guest.stage === 'dead' ? { ...guest, stage: 'egg' } : guest, 80, 66, { mood: 'happy', look: -1 });
    drawPet(s, app.pet, 16, 66 - Math.abs(Math.sin(time / 200)) * 4, { mood: 'happy', look: 1 });
    const sprite = BOOK_SPRITES[item];
    s.sprite(sprite, Math.round(68 - across * 20 - sprite[0]!.length / 2), Math.round(56 - Math.sin(across * Math.PI) * 14 - sprite.length));
    if (across === 1) for (let i = 0; i < 3; i++) s.sprite(HEART, 36 + i * 9, 38 - ((time / 50 + i * 7) % 14));
    s.centered(this.line, 75);
    if (time > 600) s.centered(t().keys.any, 88);
  }

  describe(): string {
    return `${this.from.nick}: ${t().book.gave} ${this.line}`;
  }
}
