import { bodyOf, drawPet, hatRows } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { EGG } from '../display/sprites';
import { GAMES } from '../games';
import { ageInDays } from '../sim/pet';
import { t } from '../i18n';
import { formName } from './forms';
import type { Save } from './save';

const hatchedToday = (save: Save) => ageInDays(save.pet) === 0;

/** Where the pet goes on the card. */
const PET_AREA = { top: 24, height: 36 };
/** A hat needs more room, which leaves less for scores. */
const HAT_ROOM = 8;
const MAX_SCORES = 4;

/** Draws the pet, its age and the best scores, for sharing as a picture. */
export function drawShareCard(s: Screen, save: Save): void {
  const { pet } = save;
  const { card, games } = t();
  s.clear();
  s.centered(pet.name || formName(pet), 5, 2);
  const age = pet.stage === 'egg' ? card.hatching : hatchedToday(save) ? card.today : card.old(ageInDays(pet));
  s.centered(pet.name && pet.stage !== 'egg' ? `${formName(pet)}, ${age}` : age, 18);
  const hat = hatRows(pet);
  const height = (bodyOf(pet)?.sprite.length ?? EGG.length) + hat;
  const extra = hat ? HAT_ROOM : 0;
  const room = PET_AREA.height + extra;
  const scale = Math.min(3, Math.floor(room / height)); // small pets are drawn larger
  const floor = PET_AREA.top + (room + height * scale) / 2;
  drawPet(s, pet, 48, floor, { mood: 'happy', scale });
  s.rect(8, 61 + extra, WIDTH - 16, 1);
  // There's room for four games, or three below a hat: those with a score come first.
  const played = GAMES.filter((game) => game.id in save.highScores);
  const shown = [...played, ...GAMES.filter((game) => !played.includes(game))].slice(0, hat ? MAX_SCORES - 1 : MAX_SCORES);
  shown.forEach((game, i) => {
    const score = String(save.highScores[game.id] ?? '-');
    const y = 66 + extra + i * 8;
    s.text(games[game.id].title, 12, y);
    s.text(score, 85 - score.length * 4, y);
  });
}

const titleCase = (name: string) => name.toLowerCase().replace(/(^|[ -])./gu, (c) => c.toUpperCase());

export function shareText(save: Save): string {
  const { pet } = save;
  const words = t().shareText;
  if (pet.stage === 'egg') return words.egg;
  // Without a name of its own, a teen or adult goes by its form.
  const name = titleCase(pet.name || (pet.form || pet.teenForm ? formName(pet) : ''));
  return hatchedToday(save) ? words.today(name) : words.old(name, ageInDays(pet));
}
