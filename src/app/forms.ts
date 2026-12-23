import type { AdultForm, Pet, TeenForm } from '../sim/pet';

export const FORM_INFO: Record<TeenForm | AdultForm, { name: string; hint: string }> = {
  tidy: { name: 'SPROUT', hint: 'TEEN, GOOD MANNERS' },
  wild: { name: 'SPIKE', hint: 'TEEN, NO MANNERS' },
  gloomy: { name: 'MOPE', hint: 'TEEN, NEGLECTED' },
  good: { name: 'HOPPER', hint: 'CARE AND MANNERS' },
  ok: { name: 'PIP', hint: 'RAISED SO-SO' },
  bad: { name: 'GRUMP', hint: 'LEFT ALONE A LOT' },
  sporty: { name: 'DASH', hint: 'GOOD CARE, MANY WINS' },
  round: { name: 'DUMPLING', hint: 'SO MANY SNACKS' },
  rebel: { name: 'ROCKO', hint: 'GOOD CARE, NO MANNERS' },
};

/** The name of the pet's form, or of its stage while it's too young to have one. */
export function petName(pet: Pick<Pet, 'stage' | 'teenForm' | 'form'>): string {
  const form = pet.form ?? pet.teenForm;
  return form ? FORM_INFO[form].name : pet.stage.toUpperCase();
}
