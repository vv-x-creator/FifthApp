import { collected } from '../book';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { PRESENT, type Moment } from '../display/moments';
import { HEART, OUTFIT_SPRITES } from '../display/sprites';
import { GAMES } from '../games';
import type { Button } from '../games/types';
import { isIndoors } from '../home';
import { t } from '../i18n';
import { OUTFITS, toggleOutfit, type Outfit } from '../outfits';
import type { App } from './app';
import { Cues } from './interlude';
import { unwrapCues } from './unwrap';
import type { Save } from './save';
import type { Scene } from './scenes';

const GAMES_FOR_BOW = 3;
const STREAK_FOR_TOPHAT = 5;
const FORMS_FOR_CROWN = 4;
const BUBBLES_FOR_PROPELLER = 25;
const STOREYS_FOR_HARDHAT = 12;
const ROUNDS_FOR_WIZARD = 8;
const FISH_FOR_FISHER = 8;
const GARDEN_FOR_GARLAND = 3;

export function isChristmas(now: number): boolean {
  const date = new Date(now);
  return date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 6);
}

const EARNED: Record<Outfit, (save: Save, now: number) => boolean> = {
  santa: (_save, now) => isChristmas(now),
  bow: ({ highScores }) => GAMES.filter((game) => highScores[game.id]! > 0).length >= GAMES_FOR_BOW,
  tophat: ({ highScores }) => GAMES.some((game) => game.streak && highScores[game.streak.id]! >= STREAK_FOR_TOPHAT),
  crown: ({ forms }) => forms.length >= FORMS_FOR_CROWN,
  shades: ({ holiday }) => holiday !== null,
  scarf: ({ gotGift }) => gotGift,
  balloon: ({ wonWeeks }) => wonWeeks.length >= 1,
  cap: ({ wonWeeks }) => wonWeeks.length >= 2,
  viking: ({ wonWeeks }) => wonWeeks.length >= 4,
  halo: ({ wonWeeks }) => wonWeeks.length >= 8,
  chef: ({ cared }) => cared,
  propeller: ({ highScores }) => highScores.bubbles! >= BUBBLES_FOR_PROPELLER,
  hardhat: ({ highScores }) => highScores.tower! >= STOREYS_FOR_HARDHAT,
  wizard: ({ highScores }) => highScores.memory! >= ROUNDS_FOR_WIZARD,
  garland: ({ home }) => home.owned.filter((item) => !isIndoors(item)).length >= GARDEN_FOR_GARLAND,
  party: ({ surprise }) => surprise.feted > 0,
  fisher: ({ book }) => collected(book, 'fish') >= FISH_FOR_FISHER,
};

/** Something the player has earned but not been given yet. Looks at the save alone, so old deeds count too. */
export const nextOutfit = (save: Save, now: number): Outfit | null =>
  OUTFITS.find((item) => !save.outfits.includes(item) && EARNED[item](save, now)) ?? null;

/** Hands over something new to wear. */
export class NewOutfitScene implements Scene {
  /** Since it was out of its wrapping, so negative at first where the page may unwrap it. */
  private time: number;
  private readonly cues = new Cues(unwrapCues(-PRESENT.end));

  constructor(private readonly app: App, private readonly item: Outfit) {
    app.update({ outfits: [...app.save.outfits, item] });
    this.time = app.bigMoments ? -PRESENT.end : 0;
    if (!app.bigMoments) app.beep('good');
  }

  get moment(): Moment | undefined {
    if (this.time >= 0) return undefined;
    const { fresh, names } = t().wardrobe;
    return { kind: 'present', time: this.time + PRESENT.end, item: OUTFIT_SPRITES[this.item], to: { x: 48, y: 58, scale: 2 }, title: fresh, words: names[this.item] };
  }

  press(button: Button): void {
    const { app } = this;
    if (this.time < 0) {
      if (this.time > 800 - PRESENT.end) this.time = 0;
      return;
    }
    if (this.time < 600 || button === 'A') return;
    if (button === 'B') app.setPet({ ...app.pet, worn: toggleOutfit(app.pet.worn.filter((w) => w !== this.item), this.item) });
    app.beep(button === 'B' ? 'confirm' : 'click');
    app.home();
    if (button === 'B') app.tellFamily();
  }

  tick(ms: number): void {
    this.time += ms;
    if (this.time < 0) this.cues.reach(this.time, this.app.beep);
  }

  draw(s: Screen): void {
    const { pet } = this.app;
    s.centered(t().wardrobe.fresh, 5);
    s.centered(t().wardrobe.names[this.item], 15);
    s.rect(0, 79, WIDTH, 1);
    if (this.time < 0) return drawPet(s, pet, WIDTH / 2, 79, { mood: 'happy', scale: 2 });
    const worn = toggleOutfit(pet.worn.filter((w) => w !== this.item), this.item);
    drawPet(s, { ...pet, worn }, WIDTH / 2, 79 - (Math.floor(this.time / 300) % 2) * 2, { mood: 'happy', scale: 2 });
    const rise = (this.time / 60) % 24;
    s.sprite(HEART, 12, 60 - rise);
    s.sprite(HEART, 79, 72 - rise);
    if (this.time >= 600) s.centered(t().wardrobe.freshKeys, 87);
  }

  describe(): string {
    return t().say.newOutfit(t().wardrobe.names[this.item]);
  }
}

/** One page per outfit, tried on by the pet. */
export class WardrobeScene implements Scene {
  private page = 0;

  constructor(private readonly app: App, private readonly back: () => void) {}

  private get item(): Outfit {
    return OUTFITS[this.page]!;
  }

  private get owned(): boolean {
    return this.app.save.outfits.includes(this.item);
  }

  press(button: Button): void {
    const { app } = this;
    if (button === 'B') {
      if (!this.owned) {
        app.say(t().wardrobe.locked);
        return app.beep('refuse');
      }
      app.setPet({ ...app.pet, worn: toggleOutfit(app.pet.worn, this.item) });
      app.beep('confirm');
      return app.tellFamily();
    }
    app.beep('click');
    if (button === 'C') return this.back();
    this.page = (this.page + 1) % OUTFITS.length;
  }

  tick(): void {}

  private get lines(): [string, string] {
    const { names, how, on, off } = t().wardrobe;
    return this.owned ? [names[this.item], this.app.pet.worn.includes(this.item) ? on : off] : ['????', how[this.item]];
  }

  draw(s: Screen): void {
    const words = t().wardrobe;
    const [name, note] = this.lines;
    s.centered(`${name} ${this.page + 1}/${OUTFITS.length}`, 5);
    s.centered(note, 15);
    s.rect(0, 79, WIDTH, 1);
    drawPet(s, this.app.pet, WIDTH / 2, 79, { mood: 'happy', scale: 2 });
    const worn = this.app.pet.worn.includes(this.item);
    s.centered(!this.owned ? words.keys.locked : worn ? words.keys.takeOff : words.keys.putOn, 87);
  }

  describe(): string {
    return `${t().wardrobe.title} ${this.page + 1}/${OUTFITS.length}: ${this.lines.join(', ')}`;
  }
}
