import { tidyHobby } from '../hobby';
import { tidyHome, type HomeItem } from '../home';
import { tidyOutfits } from '../outfits';
import { newEgg, tidyTraits, type Pet } from '../sim/pet';
import type { Member } from './protocol';

/** A relative's pet, cheerful whatever its day has been like. */
export const guestPet = ({ card: { name, stage, teenForm, form, worn, traits, hobby } }: Member): Pet =>
  ({ ...newEgg(0, 0), name, stage, teenForm, form, worn: tidyOutfits(worn), traits: tidyTraits(traits), hobby: tidyHobby(hobby), happy: 80 });

export const homeOf = ({ card }: Member): HomeItem[] => tidyHome(card.home);
