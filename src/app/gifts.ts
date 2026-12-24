import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { GIFT_SPRITES } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import type { App } from './app';
import { photoDate } from './photos';
import type { KeptGift } from './save';
import type { Scene } from './scenes';

const PER_SHELF = 5;
const SHELVES = [31, 48, 65];
const PER_PAGE = PER_SHELF * SHELVES.length;

/** Everything visitors have brought, the newest first, and who it's from. */
export class GiftsScene implements Scene {
  private at = 0;
  constructor(private readonly app: App, private readonly back: () => void) {}

  private get gifts(): KeptGift[] {
    return this.app.save.gifts;
  }

  press(button: Button): void {
    this.app.beep('click');
    if (button === 'C' || !this.gifts.length) return this.back();
    const step = button === 'A' ? 1 : this.gifts.length - 1;
    this.at = (this.at + step) % this.gifts.length;
  }

  tick(): void {}

  draw(s: Screen): void {
    const { gifts, at } = this;
    const words = t().shelf;
    s.centered(gifts.length ? `${words.title} ${at + 1}/${gifts.length}` : words.title, 5);
    s.rect(4, 13, WIDTH - 8, 1);
    if (!gifts.length) {
      words.empty.forEach((line, i) => s.centered(line, 26 + i * 9));
      drawPet(s, this.app.pet, 48, 80);
      return s.centered(t().keys.back, 88);
    }
    for (const y of SHELVES) s.rect(4, y, WIDTH - 8, 1);
    const first = Math.floor(at / PER_PAGE) * PER_PAGE;
    gifts.slice(first, first + PER_PAGE).forEach(({ kind }, i) => {
      const x = 6 + (i % PER_SHELF) * 18;
      const y = SHELVES[Math.floor(i / PER_SHELF)]!;
      if (first + i === at) s.frame(x - 1, y - 12, 13, 13);
      s.sprite(GIFT_SPRITES[kind], x + 1, y - 10);
    });
    s.centered(`${t().family.gifts[gifts[at]!.kind]} ${photoDate(gifts[at]!)}`, 70);
    s.centered(gifts[at]!.nick, 78);
    s.centered(words.keys, 88);
  }

  describe(): string {
    const { gifts, at } = this;
    const words = t().shelf;
    const gift = gifts[at];
    return gift ? `${words.title} ${at + 1}/${gifts.length}: ${t().family.gifts[gift.kind]}, ${gift.nick}, ${photoDate(gift)}. ${words.keys}` : `${words.title}: ${words.empty.join(' ')}`;
  }
}
