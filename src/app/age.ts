import { t } from '../i18n';
import type { App } from './app';

const ADULT = 18;

/** Wires up the age window in index.html. Only whether the player is an adult is remembered. */
export function setUpAge(app: App) {
  const find = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
  const dialog = find<HTMLDialogElement>('age');
  const input = find<HTMLInputElement>('age-input');
  const message = find('age-message');

  find('age-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    const age = Number(text);
    if (!/^\d{1,3}$/.test(text) || age < 1 || age > 120) {
      message.textContent = t().ui.ageBad;
      return;
    }
    input.value = '';
    app.setAdult(age >= ADULT);
    dialog.close();
  });

  return {
    /** Calls `then` once the window is gone, whether or not it was answered. */
    open(then?: () => void) {
      input.value = '';
      message.textContent = '';
      if (then) dialog.addEventListener('close', then, { once: true });
      if (!dialog.open) dialog.showModal();
    },
  };
}
