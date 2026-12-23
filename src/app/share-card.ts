import { bodyOf, drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { EGG } from '../display/sprites';
import { GAMES } from '../games';
import { ageInDays } from '../sim/pet';
import { petName } from './forms';
import type { Save } from './save';

const ageText = (save: Save) => {
  const days = ageInDays(save.pet);
  return `${days} DAY${days === 1 ? '' : 'S'} OLD`;
};
const hatchedToday = (save: Save) => ageInDays(save.pet) === 0;

/** Where the pet goes on the card. */
const PET_AREA = { top: 24, height: 36 };

/** Draws the pet, its age and the best scores, for sharing as a picture. */
export function drawShareCard(s: Screen, save: Save): void {
  const { pet } = save;
  s.clear();
  s.centered(petName(pet), 4, 2);
  s.centered(pet.stage === 'egg' ? 'HATCHING SOON' : hatchedToday(save) ? 'HATCHED TODAY' : ageText(save), 17);
  const height = bodyOf(pet)?.sprite.length ?? EGG.length;
  const scale = Math.min(3, Math.floor(PET_AREA.height / height)); // small pets are drawn larger
  const floor = PET_AREA.top + (PET_AREA.height + height * scale) / 2;
  drawPet(s, pet, 48, floor, { mood: 'happy', scale });
  s.rect(8, 62, WIDTH - 16, 1);
  GAMES.forEach((game, i) => {
    const score = String(save.highScores[game.id] ?? '-');
    const y = 66 + i * 7;
    s.text(game.title, 12, y);
    s.text(score, 85 - score.length * 4, y);
  });
}

export function shareText(save: Save): string {
  const { pet } = save;
  if (pet.stage === 'egg') return 'My pixel pet is about to hatch! Raise your own:';
  if (hatchedToday(save)) return 'My pixel pet hatched today! Raise your own:';
  const name = petName(pet);
  // Only teens and adults have a name of their own.
  const named = pet.form || pet.teenForm ? ` ${name[0]}${name.slice(1).toLowerCase()}` : '';
  return `My pixel pet${named} is ${ageText(save).toLowerCase()}! Raise your own:`;
}
