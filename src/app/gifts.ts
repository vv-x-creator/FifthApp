import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { SHELF_SPRITES } from '../display/sprites';
import { ArtScene } from '../family/drawing';
import { giftName } from '../family/present';
import type { Button } from '../games/types';
import { t } from '../i18n';
import type { App } from './app';
import { photoDate } from './photos';
import type { KeptGift } from '../gifts';
import type { Scene } from './scenes';

const PER_SHELF = 5;
const SHELVES = [28, 44, 60];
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
    if (button === 'A') this.at = (this.at + 1) % this.gifts.length;
    else if (this.gifts[this.at]!.kind === 'drawing') this.app.go(new ArtScene(this.app, this.gifts[this.at]!, () => this.isShown, () => this.toggle(), () => this.app.go(this)));
    else this.toggle();
  }

  private toggle(): void {
    this.app.update({ shown: this.isShown ? null : this.gifts[this.at]! });
  }

  /** Whether the chosen one is on display at home. */
  private get isShown(): boolean {
    const { shown } = this.app.save;
    const gift = this.gifts[this.at];
    return Boolean(shown && gift && shown.kind === gift.kind && shown.nick === gift.nick && shown.day === gift.day);
  }

  private get keys(): string {
    if (this.gifts[this.at]?.kind === 'drawing') return t().drawings.keys.look;
    return this.isShown ? t().shelf.keys.away : t().shelf.keys.show;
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
      s.sprite(SHELF_SPRITES[kind], x + 1, y - 10);
    });
    const { kind, nick, note } = gifts[at]!;
    s.centered(`${giftName(kind)} ${photoDate(gifts[at]!)}`, 65);
    s.centered(nick, 72);
    if (note) s.centered(`'${t().cards.texts[note]}'`, 79);
    s.centered(this.keys, 88);
  }

  describe(): string {
    const { gifts, at } = this;
    const words = t().shelf;
    const gift = gifts[at];
    return gift ? `${words.title} ${at + 1}/${gifts.length}: ${giftName(gift.kind)}, ${gift.nick}, ${photoDate(gift)}${gift.note ? `, ${t().cards.texts[gift.note]}` : ''}. ${this.keys}` : `${words.title}: ${words.empty.join(' ')}`;
  }
}
