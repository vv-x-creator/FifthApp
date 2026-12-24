import type { WeekendKind } from './family/protocol';
import { tidyOutfits } from './outfits';
import { tidyTraits, type Pet } from './sim/pet';

/** Big moments that end up in the photo album. */
export const PHOTO_KINDS = ['hatch', 'grow', 'birthday', 'party', 'duel', 'friend', 'bestie', 'triumph', 'weekend', 'feast'] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];
/** What a pet looked like. */
export type PhotoPet = Pick<Pet, 'name' | 'stage' | 'teenForm' | 'form' | 'worn' | 'traits'>;
/** Not a picture but what was in it, so that a whole album fits in a backup code. It's drawn again when looked at. */
export interface Photo {
  kind: PhotoKind;
  /** The calendar day, in days since 1970. */
  day: number;
  generation: number;
  pet: PhotoPet;
  guests: PhotoPet[];
  /** What the family built together. */
  thing?: WeekendKind;
}

const MAX_PHOTOS = 40;
/** Moments that come again and again: one a day is enough, and they make room for rarer ones. */
const COMMON: readonly PhotoKind[] = ['party', 'duel'];
const GUESTS = 2;

export const posing = ({ name, stage, teenForm, form, worn, traits }: Pet): PhotoPet => ({ name, stage, teenForm, form, worn, traits });

/** Oldest first. */
export function addPhoto(photos: Photo[], photo: Photo): Photo[] {
  const added = [...photos.filter((p) => !(COMMON.includes(p.kind) && p.kind === photo.kind && p.day === photo.day)), { ...photo, guests: photo.guests.slice(0, GUESTS) }];
  if (added.length <= MAX_PHOTOS) return added;
  // Never the new one itself.
  const common = added.slice(0, -1).findIndex((p) => COMMON.includes(p.kind));
  return added.filter((_, i) => i !== Math.max(0, common));
}

/** Keeps what this version of the game can draw. */
export function tidyPhotos(value: unknown, isPose: (pet: unknown) => boolean, things: readonly string[]): Photo[] {
  if (!Array.isArray(value)) return [];
  const pose = (pet: PhotoPet): PhotoPet => posing({ ...pet, worn: tidyOutfits(pet.worn), traits: tidyTraits(pet.traits) } as Pet);
  return (value as (Photo | null)[]).filter((p): p is Photo => typeof p === 'object' && p !== null && PHOTO_KINDS.includes(p.kind)
    && Number.isInteger(p.day) && Number.isInteger(p.generation) && isPose(p.pet) && Array.isArray(p.guests)
    && (p.kind !== 'weekend' || things.includes(p.thing as string)))
    .map(({ kind, day, generation, pet, guests, thing }) => ({
      kind, day, generation, pet: pose(pet), guests: guests.filter(isPose).slice(0, GUESTS).map(pose), ...(kind === 'weekend' && { thing }),
    })).slice(-MAX_PHOTOS);
}
