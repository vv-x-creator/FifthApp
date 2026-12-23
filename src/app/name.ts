import { t } from '../i18n';
import type { App } from './app';
import { cleanName } from './save';

/** Wires up the naming window in index.html. */
export function setUpName(app: App) {
  const find = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
  const dialog = find<HTMLDialogElement>('name');
  const input = find<HTMLInputElement>('name-input');
  const message = find('name-message');

  find('name-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = cleanName(input.value);
    if (!name) {
      message.textContent = t().ui.nameBad;
      return;
    }
    app.setPet({ ...app.pet, name });
    app.beep('good');
    dialog.close();
  });
  find('name-later').addEventListener('click', () => dialog.close());

  return {
    open() {
      input.value = app.pet.name;
      message.textContent = '';
      if (!dialog.open) dialog.showModal();
    },
  };
}
