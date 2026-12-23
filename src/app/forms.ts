import { t } from '../i18n';
import type { Pet } from '../sim/pet';

/** What the pet has grown into: its form, or its stage while it's too young to have one. */
export function formName(pet: Pick<Pet, 'stage' | 'teenForm' | 'form'>): string {
  const form = pet.form ?? pet.teenForm;
  return form ? t().forms[form].name : t().stages[pet.stage].toUpperCase();
}
