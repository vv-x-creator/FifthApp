import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { GAMES } from '../games';
import { ageInDays } from '../sim/pet';
import { petName } from './forms';
import type { Save } from './save';

const ageText = (save: Save) => {
  const days = ageInDays(save.pet);
  return `${days} DAY${days === 1 ? '' : 'S'} OLD`;
};

/** Draws the pet, its age and the best scores, for sharing as a picture. */
export function drawShareCard(s: Screen, save: Save): void {
  s.clear();
  s.centered(petName(save.pet), 4, 2);
  s.centered(save.pet.stage === 'egg' ? 'HATCHING SOON' : ageText(save), 17);
  drawPet(s, save.pet, 48, 59, { mood: 'happy', scale: 2 });
  s.rect(8, 62, WIDTH - 16, 1);
  GAMES.forEach((game, i) => {
    const score = String(save.highScores[game.id] ?? '-');
    const y = 66 + i * 7;
    s.text(game.title, 12, y);
    s.text(score, 85 - score.length * 4, y);
  });
}

export function shareText(save: Save): string {
  if (save.pet.stage === 'egg') return 'My egg is about to hatch! Raise your own pet:';
  const name = petName(save.pet);
  return `My ${name[0]}${name.slice(1).toLowerCase()} is ${ageText(save).toLowerCase()}! Raise your own pet:`;
}
