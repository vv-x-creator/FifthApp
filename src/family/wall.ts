import { drawArt } from '../art';
import type { App } from '../app/app';
import { ListScene, type Scene } from '../app/scenes';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen, type Sprite } from '../display/screen';
import { BIG_STAR, GIFT_SPRITES, HEART, LAUGHING, SAD, SUN, THUMB } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import type { FamilyClient, Trouble } from './client';
import { guestPet } from './guest';
import { WALL_SIGNS, type WallPost, type WallSign } from './protocol';
import { wrap } from './wall-text';

const SIGNS: Record<WallSign, Sprite> = { heart: HEART, laugh: LAUGHING, thumb: THUMB, sad: SAD, star: BIG_STAR, sun: SUN, cake: GIFT_SPRITES.cake, flower: GIFT_SPRITES.flower };
const REFRESH_MS = 5000;

/** Says how sending something to the wall went. */
export function tellHow(app: App, trouble: Trouble | null, done: string): void {
  const words = t().wall;
  app.say(!trouble ? done : trouble === 'slow-down' ? words.tooMany : t().family.offline);
  app.beep(trouble ? 'refuse' : 'good');
}

/** Where the family writes to each other, one message at a time, the newest first. */
export class WallScene implements Scene {
  /** The message on the screen, so that new ones don't push it away. Null for the newest. */
  private id: string | null = null;
  private time = 0;
  private since = 0;

  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly back: () => void) {
    void family.readWall();
  }

  private get at(): number {
    return Math.max(0, this.family.wall.findIndex((post) => post.id === this.id));
  }

  private get post(): WallPost | undefined {
    return this.family.wall[this.at];
  }

  press(button: Button): void {
    const { app, family } = this;
    if (button === 'C') {
      app.beep('click');
      return this.back();
    }
    if (button === 'B') return this.openMenu();
    app.beep('click');
    const { wall } = family;
    if (wall.length) this.id = wall[(this.at + 1) % wall.length]!.id;
    this.time = 0;
  }

  private openMenu(): void {
    const { app, family, post } = this;
    const words = t().wall;
    const here = () => app.go(this);
    app.beep('confirm');
    const say = (kind: WallPost['kind'], body: string) => {
      here();
      void family.toWall(kind, body).then((trouble) => { if (!trouble) this.id = null; tellHow(app, trouble, words.sent); });
    };
    const open = (index = 0): void => app.go(new ListScene(app, words.title, here, [
      ...(post && !family.isMe(post.from) ? [{
        label: family.hasHeart(post) ? words.unheart : words.heart,
        run: () => { here(); const on = !family.hasHeart(post); void family.heart(post, on).then((trouble) => tellHow(app, trouble, on ? words.hearted : words.unhearted)); },
      }] : []),
      { label: words.write, run: () => app.openWrite((text) => family.toWall('text', text).then((trouble) => { if (!trouble) { this.id = null; here(); tellHow(app, null, words.sent); } return trouble; })) },
      { label: words.ready, run: () => { app.beep('confirm'); app.go(new ListScene(app, words.ready, open, words.phrases.map((text) => ({ label: text, run: () => say('text', text) })))); } },
      { label: words.picture, run: () => { app.beep('confirm'); app.go(new ListScene(app, words.picture, open, WALL_SIGNS.map((sign) => ({ label: words.signs[sign], run: () => say('sign', sign) })))); } },
      { label: words.draw, run: () => app.openDraw('wall', (art) => family.toWall('art', art).then((trouble) => { if (!trouble) { this.id = null; here(); tellHow(app, null, words.sent); } return trouble; })) },
      ...(post && family.isMe(post.from) ? [{
        label: words.remove,
        run: () => {
          app.beep('confirm');
          app.go(new ListScene(app, words.sure, here, [
            { label: words.no, run: () => { app.beep('click'); here(); } },
            { label: words.yes, run: () => { here(); void family.offWall(post).then((trouble) => tellHow(app, trouble, words.removed)); } },
          ]));
        },
      }] : []),
    ], index));
    open();
  }

  tick(ms: number): void {
    this.time += ms;
    this.family.wallSeen();
    if ((this.since += ms) > REFRESH_MS) {
      this.since = 0;
      void this.family.readWall();
    }
  }

  private get date(): string {
    const date = new Date(this.post!.at);
    const two = (n: number) => String(n).padStart(2, '0');
    return `${date.getDate()}.${date.getMonth() + 1}. ${two(date.getHours())}:${two(date.getMinutes())}`;
  }

  draw(s: Screen): void {
    const words = t().wall;
    const { wall } = this.family;
    const { post, time } = this;
    s.centered(wall.length ? `${words.title} ${this.at + 1}/${wall.length}` : words.title, 3);
    s.rect(4, 10, WIDTH - 8, 1);
    if (!post) {
      const lines = this.family.offline ? [t().family.offline] : words.empty;
      lines.forEach((line, i) => s.centered(line, 34 + i * 9));
      return s.centered(words.emptyKeys, 89);
    }
    const from = this.family.memberOf(post.from);
    s.text(this.family.nameOf(post.from), 3, 14);
    s.text(this.date, WIDTH - 2 - this.date.length * 4, 14);
    const hop = time < 1500 ? Math.abs(Math.sin(time / 150)) * 4 : Math.floor(time / 500) % 2;
    const guest = from && guestPet(from);
    const pet = guest?.stage === 'dead' ? { ...guest, stage: 'egg' as const } : guest;
    if (post.kind === 'art') {
      s.frame(2, 20, 66, 66);
      drawArt(s, post.body, 3, 21, 2);
      if (pet) drawPet(s, pet, 82, 84 - hop, { mood: 'happy', look: -1 });
      this.drawHearts(s, post, 73, 24);
    } else {
      s.frame(3, 21, WIDTH - 6, 41);
      // The bubble's tail, beside even the biggest pet.
      for (let i = 0; i < 6; i++) s.rect(33 - i, 62 + i, 6 - i, 1);
      if (post.kind === 'sign') {
        const sprite = SIGNS[post.body as WallSign];
        const scale = Math.floor(34 / Math.max(sprite.length, sprite[0]!.length));
        s.sprite(sprite, Math.round(48 - (sprite[0]!.length * scale) / 2), Math.round(41.5 - (sprite.length * scale) / 2), scale);
      } else {
        const lines = wrap(post.body, 21);
        lines.forEach((line, i) => s.centered(line, 40 - Math.round((lines.length * 8 - 3) / 2) + 2 + i * 8));
      }
      if (pet) drawPet(s, pet, 16, 84 - hop, { mood: 'happy', look: 1 });
      this.drawHearts(s, post, 40, 71);
    }
    s.centered(words.keys, 89);
  }

  private drawHearts(s: Screen, post: WallPost, x: number, y: number): void {
    if (!post.hearts.length) return;
    s.sprite(HEART, x, y);
    s.text(String(post.hearts.length), x + HEART[0]!.length + 3, y);
  }

  describe(): string {
    const words = t().wall;
    const { post } = this;
    if (!post) return `${words.title}: ${this.family.offline ? t().family.offline : words.empty.join(' ')}. ${words.emptyKeys}`;
    const body = post.kind === 'text' ? post.body : post.kind === 'sign' ? words.signs[post.body as WallSign] : words.drawing;
    const hearts = post.hearts.map((id) => this.family.nameOf(id)).join(', ');
    return `${words.title} ${this.at + 1}/${this.family.wall.length}. ${this.family.nameOf(post.from)}, ${this.date}: ${body}${hearts ? `. <3 ${hearts}` : ''}. ${words.keys}`;
  }
}
