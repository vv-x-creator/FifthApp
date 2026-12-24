import type { App } from '../app/app';
import type { Scene } from '../app/scenes';
import { WIDTH, type Screen, type Sprite } from '../display/screen';
import { COTTAGE, CROWN, GIFT_SPRITES, HEART, SHELF_SPRITES, STAR } from '../display/sprites';
import { boardTitle } from '../games';
import type { Button } from '../games/types';
import { presentIn } from '../gifts';
import { t } from '../i18n';
import type { FamilyClient } from './client';
import { giftName } from './present';
import { BOARDS, GIFTS, type BoardId, type Gift, type NewsItem } from './protocol';

const PER_PAGE = 4;
const SIGNS: Partial<Record<NewsItem['kind'], Sprite>> = { record: CROWN, visit: COTTAGE, gift: GIFT_SPRITES.flower, present: GIFT_SPRITES.flower, drawing: SHELF_SPRITES.drawing, born: HEART, joined: HEART };

/** One piece of news in words, or null if this version doesn't know it. */
export function newsLine(item: NewsItem, nameOf: (id: string) => string): string | null {
  const words = t().news;
  const to = item.to ? nameOf(item.to) : '';
  switch (item.kind) {
    case 'joined': return words.joined;
    case 'born': return item.what ? words.born(item.what) : words.newPet;
    case 'adult': return words.adult(item.what);
    case 'record': {
      const [board, score] = item.what.split(':');
      return BOARDS.includes(board as BoardId) ? `${boardTitle(board as BoardId)} ${score}` : null;
    }
    case 'visit': return words.visit(to);
    case 'gift': return GIFTS.includes(item.what as Gift) ? words.gave(giftName(item.what as Gift), to) : null;
    case 'present': {
      const found = presentIn(item.what);
      return found && words.gave(giftName(found.present), to);
    }
    case 'drawing': return words.gave(giftName('drawing'), to);
    case 'challenge': return words.challenge;
    case 'weekend': return words.weekend;
    default: return null;
  }
}

/** What has happened in the family during the last two weeks. */
export class NewsScene implements Scene {
  private page = 0;

  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly back: () => void) {
    void family.readNews();
  }

  private get rows(): { item: NewsItem; line: string }[] {
    return this.family.news.flatMap((item) => {
      const line = newsLine(item, (id) => this.family.nameOf(id));
      return line ? [{ item, line }] : [];
    });
  }

  private get pages(): number {
    return Math.max(1, Math.ceil(this.rows.length / PER_PAGE));
  }

  press(button: Button): void {
    this.app.beep('click');
    if (button === 'C') return this.back();
    this.page = (this.page + (button === 'A' ? 1 : this.pages - 1)) % this.pages;
  }

  tick(): void {
    const latest = this.family.news[0]?.at ?? 0;
    if (latest > this.app.save.newsSeen) this.app.update({ newsSeen: latest });
  }

  private head({ who, at }: NewsItem): string {
    const date = new Date(at);
    return `${date.getDate()}.${date.getMonth() + 1}. ${who ? this.family.nameOf(who) : t().news.all}`;
  }

  draw(s: Screen): void {
    const words = t().news;
    const { rows, pages } = this;
    this.page = Math.min(this.page, pages - 1);
    s.centered(pages > 1 ? `${words.title} ${this.page + 1}/${pages}` : words.title, 5);
    s.rect(4, 13, WIDTH - 8, 1);
    rows.slice(this.page * PER_PAGE, (this.page + 1) * PER_PAGE).forEach(({ item, line }, i) => {
      const y = 18 + i * 17;
      s.text(this.head(item), 3, y);
      s.text(line, 3, y + 7);
      const sign = SIGNS[item.kind] ?? STAR;
      s.sprite(sign, WIDTH - 3 - sign[0]!.length, y - 3 + Math.max(0, Math.floor((9 - sign.length) / 2)));
    });
    if (!rows.length) s.centered(this.family.offline ? t().family.offline : words.none, 46);
    s.centered(pages > 1 ? words.keys : t().keys.back, 88);
  }

  describe(): string {
    const words = t().news;
    const lines = this.rows.slice(this.page * PER_PAGE, (this.page + 1) * PER_PAGE).map(({ item, line }) => `${this.head(item)}: ${line}`);
    return `${words.title}: ${lines.join('. ') || (this.family.offline ? t().family.offline : words.none)}`;
  }
}
