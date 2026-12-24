import { drawArt } from '../art';
import { drawPet } from '../display/pet-view';
import { Screen, WIDTH } from '../display/screen';
import { t } from '../i18n';
import type { Pet } from '../sim/pet';
import { wrap } from './wall-text';

/** A finished story with all that's needed to make a picture of it. */
export interface StoryBook { story: number; opening: string; pages: { text: string; art: string | null; pet: Pet | null }[]; writers: string[] }

/** The cover and every page, each on a screen of its own. */
export function drawBook({ story, opening, pages }: StoryBook): Screen[] {
  const cover = new Screen();
  cover.frame(0, 0, WIDTH, WIDTH);
  cover.frame(2, 2, WIDTH - 4, WIDTH - 4);
  cover.centered(t().story.title(story), 12, story > 99 ? 1 : 2);
  wrap(opening, 21).forEach((line, i) => cover.centered(line, 36 + i * 8));
  const heroes = pages.flatMap(({ pet }) => pet ?? []);
  heroes.filter((pet, i) => heroes.indexOf(pet) === i).slice(0, 4).forEach((pet, i, all) => drawPet(cover, pet, ((i + 0.5) * 84) / all.length + 6, 88, { mood: 'happy' }));
  return [cover, ...pages.map(({ text, art, pet }) => {
    const s = new Screen();
    if (art) {
      s.frame(15, 0, 66, 66);
      drawArt(s, art, 16, 1, 2);
    } else {
      if (pet) drawPet(s, pet, 48, 62, { mood: 'happy', scale: 2 });
      s.rect(15, 65, 66, 1);
    }
    const lines = wrap(text, 23);
    lines.forEach((line, i) => s.centered(line, 69 + i * (lines.length > 3 ? 7 : 8)));
    return s;
  })];
}

export const bookStory = ({ story }: StoryBook): string => t().shareText.book(story);
