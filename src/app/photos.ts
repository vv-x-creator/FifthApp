import { drawBuild } from '../display/builds';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { CROWN, FLAG, FLUTE, GIFT_SPRITES, HEART, STAR } from '../display/sprites';
import type { Button } from '../games/types';
import { t } from '../i18n';
import type { Photo, PhotoPet } from '../photo';
import { newEgg, type Pet } from '../sim/pet';
import type { App } from './app';
import { formName } from './forms';
import type { Scene } from './scenes';

const FLOOR = 58;

const modelOf = (pet: PhotoPet): Pet => ({ ...newEgg(0, 0), ...pet, happy: 80 });
const nameOf = (pet: PhotoPet) => pet.name || formName(pet);

export function photoTitle({ kind, pet, thing }: Photo): string {
  const words = t().photos;
  if (kind === 'grow') return words.grew[pet.stage as keyof typeof words.grew];
  return kind === 'weekend' ? t().weekend.built[thing!] : words.kinds[kind];
}
export const photoDate = ({ day }: Pick<Photo, 'day'>) => {
  const date = new Date(day * 86_400_000);
  return `${date.getUTCDate()}.${date.getUTCMonth() + 1}.${date.getUTCFullYear()}`;
};
/** Who's in it: the pet, and as many of its guests as there's room for. */
const photoNames = ({ pet, guests }: Photo) =>
  guests.map(nameOf).reduce((names, name) => (names.length + name.length + 3 > 23 ? names : `${names} + ${name}`), nameOf(pet));

/** The picture itself, with its story below. */
export function drawPhoto(s: Screen, photo: Photo, time = 0): void {
  const { kind, thing } = photo;
  s.frame(3, 2, WIDTH - 6, 62);
  s.frame(5, 4, WIDTH - 10, 58);
  const pet = modelOf(photo.pet);
  const [first, second] = photo.guests.map(modelOf);
  const happy = { mood: 'happy' as const };
  s.rect(6, FLOOR, WIDTH - 12, 1);
  switch (kind) {
    case 'hatch':
      drawPet(s, pet, 48, FLOOR - 9, { ...happy, scale: 2 });
      // The lower half of the shell.
      for (let i = 0; i < 11; i++) { const w = [36, 36, 36, 36, 34, 34, 32, 30, 28, 24, 18][i]!; s.rect(48 - w / 2, FLOOR - 11 + i, w, 1); if (i < 10) s.rect(50 - w / 2, FLOOR - 11 + i, w - 4, 1, false); }
      for (let i = 0; i < 6; i++) { s.rect(30 + i * 6, FLOOR - 13, 3, 3); s.rect(31 + i * 6, FLOOR - 11, 5, 2, false); }
      break;
    case 'grow':
      for (const [x, y] of [[13, 12], [78, 16], [17, 34], [76, 40]] as const) s.sprite(STAR, x, y);
      drawPet(s, pet, 48, FLOOR, { ...happy, scale: 2 });
      break;
    case 'birthday':
    case 'feast': {
      for (let i = 0; i < 10; i++) { const y = 8 + Math.sin(((i + 0.5) / 10) * Math.PI) * 4; for (let j = 0; j < 4; j++) s.rect(9 + i * 8 + j / 2, y + j, 6 - j * 1.5, 1, i % 2 === 0 || j === 0); }
      drawPet(s, pet, 34, FLOOR, { ...happy, look: 1, scale: 2 });
      if (first) drawPet(s, first, 81, FLOOR, { ...happy, look: -1 });
      const cake = GIFT_SPRITES.cake.slice(2);
      s.sprite(cake, 54, FLOOR - cake.length * 2, 2);
      s.rect(62, FLOOR - 19, 2, 5);
      break;
    }
    case 'triumph':
    case 'weekend':
      if (thing) drawBuild(s, thing, 1, time, 66, FLOOR, 0.8);
      else s.sprite(FLAG, 62, FLOOR - FLAG.length * 2, 2);
      if (first && !thing) drawPet(s, first, 84, FLOOR, { ...happy, look: -1 });
      if (second && !thing) drawPet(s, second, 52, FLOOR, { ...happy, look: 1 });
      drawPet(s, pet, 25, FLOOR, { ...happy, look: 1, scale: 2 });
      break;
    default: {
      drawPet(s, pet, 27, FLOOR, { ...happy, look: 1, scale: 2 });
      if (first) drawPet(s, first, 69, FLOOR, { ...happy, look: -1, scale: 2 });
      if (kind === 'party') for (const x of [42, 49]) s.sprite(FLUTE, x, 9);
      else if (kind === 'duel') s.sprite(CROWN, 9, 8);
      else for (let i = 0; i < (kind === 'bestie' ? 3 : 1); i++) s.sprite(HEART, 46 + (i === 0 ? 0 : i === 1 ? -8 : 8), 10 + (i ? 4 : 0));
    }
  }
  // Nobody leans out of the picture.
  for (const [x, w] of [[0, 3], [WIDTH - 3, 3]] as const) s.rect(x, 0, w, 64, false);
  s.rect(0, 0, WIDTH, 2, false);
  s.rect(3, 2, 1, 62); s.rect(WIDTH - 4, 2, 1, 62);
  s.rect(4, 3, 1, 60, false); s.rect(WIDTH - 5, 3, 1, 60, false);
  s.rect(5, 4, 1, 58); s.rect(WIDTH - 6, 4, 1, 58);
  s.centered(photoTitle(photo), 67);
  s.centered(photoNames(photo), 75);
}

/** For sharing: just the photo and its date. */
export function drawPhotoCard(s: Screen, photo: Photo): void {
  s.clear();
  drawPhoto(s, photo);
  s.centered(photoDate(photo), 85);
}
export const photoStory = (photo: Photo) => t().shareText.photo(photoTitle(photo), photoNames(photo));

/** The newest first. */
export class PhotosScene implements Scene {
  private page = 0;
  private time = 0;
  constructor(private readonly app: App, private readonly back: () => void) {}

  private get photos(): Photo[] {
    return this.app.save.photos;
  }
  private get photo(): Photo | undefined {
    return this.photos[this.photos.length - 1 - this.page];
  }

  press(button: Button): void {
    const { app, photo } = this;
    app.beep('click');
    if (button === 'C' || !photo) return this.back();
    if (button === 'B') return app.openShare(photo);
    this.page = (this.page + 1) % this.photos.length;
  }

  tick(ms: number): void {
    this.time += ms;
  }

  draw(s: Screen): void {
    const { photo } = this;
    const words = t().photos;
    if (!photo) {
      s.centered(words.title, 6);
      s.rect(4, 14, WIDTH - 8, 1);
      words.empty.forEach((line, i) => s.centered(line, 34 + i * 10));
      return s.centered(t().keys.back, 88);
    }
    drawPhoto(s, photo, this.time);
    s.centered(`${photoDate(photo)}  ${this.page + 1}/${this.photos.length}`, 82);
    s.centered(words.keys, 90);
  }

  describe(): string {
    const { photo } = this;
    const words = t().photos;
    return photo ? `${words.title} ${this.page + 1}/${this.photos.length}: ${photoTitle(photo)} ${photoNames(photo)}, ${photoDate(photo)}. ${words.keys}` : `${words.title}: ${words.empty.join(' ')}`;
  }
}
