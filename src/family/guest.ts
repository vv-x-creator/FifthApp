import { tidyOutfits } from '../outfits';
import { newEgg, type Pet } from '../sim/pet';
import type { Member } from './protocol';

/** A relative's pet, cheerful whatever its day has been like. */
export const guestPet = ({ card }: Member): Pet => ({ ...newEgg(0, 0), ...card, worn: tidyOutfits(card.worn), happy: 80 });
