/** Things to wear, one per place. They belong to the player, so the next pet can wear them too. */
export const OUTFITS = ['santa', 'bow', 'tophat', 'crown', 'shades', 'scarf', 'balloon', 'cap', 'viking', 'halo', 'chef', 'propeller', 'hardhat', 'wizard', 'garland', 'party', 'fisher'] as const;
export type Outfit = (typeof OUTFITS)[number];

const PLACE: Record<Outfit, 'head' | 'face' | 'neck' | 'hand'> = {
  santa: 'head', bow: 'head', tophat: 'head', crown: 'head', shades: 'face', scarf: 'neck', balloon: 'hand',
  cap: 'head', viking: 'head', halo: 'head', chef: 'head',
  propeller: 'head', hardhat: 'head', wizard: 'head', garland: 'head', party: 'head', fisher: 'head',
};

export const isOutfit = (value: unknown): value is Outfit => OUTFITS.includes(value as Outfit);

/** Keeps what this version of the game knows, and only one per place. */
export function tidyOutfits(value: unknown): Outfit[] {
  const known = Array.isArray(value) ? value.filter(isOutfit) : [];
  return known.filter((item, i) => known.findIndex((other) => PLACE[other] === PLACE[item]) === i);
}

/** Puts something on in place of what was there, or takes it off. */
export function toggleOutfit(worn: Outfit[], item: Outfit): Outfit[] {
  return worn.includes(item) ? worn.filter((other) => other !== item) : [...worn.filter((other) => PLACE[other] !== PLACE[item]), item];
}
