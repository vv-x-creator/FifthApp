import type { App } from '../app/app';
import type { Scene } from '../app/scenes';
import { drawArt } from '../art';
import { WIDTH, type Screen } from '../display/screen';
import type { Button } from '../games/types';
import { MAX_GIFTS, type KeptGift } from '../gifts';
import { t } from '../i18n';
import { GIFT_HAPPY } from '../sim/config';
import { cheer } from '../sim/pet';
import type { FamilyClient } from './client';
import type { Member } from './protocol';

function drawFramed(s: Screen, art: string): void {
  s.frame(14, 17, 68, 68);
  s.frame(15, 18, 66, 66);
  drawArt(s, art, 16, 19, 2);
}

/** Opens the drawing window for a gift to somebody. */
export function drawFor(app: App, family: FamilyClient, to: Member, done: () => void): void {
  const why = !family.knowsCards ? t().family.offline : !family.canDraw(to) ? t().family.tomorrow : null;
  if (why) {
    app.say(why);
    return app.beep('refuse');
  }
  app.beep('confirm');
  app.openDraw('gift', async (art) => {
    if (!family.sendDrawing(to, art)) return 'offline';
    done();
    app.say(t().family.sent);
    app.beep('good');
    return null;
  });
}

/** Someone has drawn a picture for the player. */
export class DrawingScene implements Scene {
  private time = 0;

  constructor(private readonly app: App, family: FamilyClient, id: string, private readonly from: Member, private readonly art: string) {
    // Taken at once, so that closing the app can't deliver it twice.
    family.takeTreasure(id);
    app.setPet(cheer(app.pet, GIFT_HAPPY));
    app.update({ gotGift: true, gifts: [{ kind: 'drawing' as const, nick: from.nick, day: app.today, art }, ...app.save.gifts].slice(0, MAX_GIFTS) });
    app.beep('good');
  }

  press(): void {
    if (this.time > 600) this.app.home();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  draw(s: Screen): void {
    s.centered(this.from.nick, 2);
    s.centered(t().drawings.brought, 9);
    drawFramed(s, this.art);
    // It's unrolled from the top.
    const open = Math.min(1, this.time / 900);
    if (open < 1) { s.rect(14, 17 + open * 68, 68, 68 - open * 68, false); s.rect(12, 16 + open * 66, 72, 3); }
    if (this.time > 900) s.centered(t().shelf.kept, 89);
  }

  describe(): string {
    return `${this.from.nick}: ${t().drawings.brought}`;
  }
}

/** One from the gift shelf, in full size. */
export class ArtScene implements Scene {
  constructor(private readonly app: App, private readonly gift: KeptGift, private readonly isShown: () => boolean, private readonly toggle: () => void, private readonly back: () => void) {}

  press(button: Button): void {
    this.app.beep('click');
    if (button === 'B') this.toggle();
    if (button === 'C') this.back();
  }

  tick(): void {}

  private get keys(): string {
    return this.isShown() ? t().drawings.keys.away : t().drawings.keys.show;
  }

  draw(s: Screen): void {
    s.centered(this.gift.nick, 6);
    drawFramed(s, this.gift.art!);
    s.rect(0, 86, WIDTH, 10, false);
    s.centered(this.keys, 89);
  }

  describe(): string {
    return `${t().drawings.name}, ${this.gift.nick}. ${this.keys}`;
  }
}
