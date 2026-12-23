import type { App } from '../app/app';
import { t } from '../i18n';
import type { Notifier } from './client';

/** Wires up the notifications window in index.html. */
export function setUpNotify(app: App, notifier: Notifier) {
  const find = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
  const dialog = find<HTMLDialogElement>('notify');
  const message = find('notify-message');
  const on = find<HTMLButtonElement>('notify-on');
  const off = find<HTMLButtonElement>('notify-off');
  const close = find('notify-close');

  /** What the button for leaving says, now and after a change of language. */
  function label(word: 'close' | 'later'): void {
    close.dataset.t = word;
    close.textContent = t().ui[word];
  }

  function show(): void {
    on.hidden = notifier.on || notifier.obstacle !== null;
    off.hidden = !notifier.on;
    on.disabled = off.disabled = false;
    label('close');
    message.textContent = notifier.obstacle ? t().notifyTrouble[notifier.obstacle] : notifier.on ? t().ui.notifyIsOn : '';
  }

  on.addEventListener('click', async () => {
    const asked = notifier.turnOn(); // before anything else, while the tap still counts
    on.disabled = true;
    message.textContent = t().ui.familyWait;
    const trouble = await asked;
    show();
    message.textContent = trouble ? t().notifyTrouble[trouble] : t().ui.notifyDone;
    app.beep(trouble ? 'refuse' : 'good');
  });
  off.addEventListener('click', async () => {
    off.disabled = true;
    await notifier.turnOff();
    show();
    message.textContent = t().ui.notifyIsOff;
  });
  close.addEventListener('click', () => dialog.close());

  function open(): void {
    show();
    if (!dialog.open) dialog.showModal();
  }
  return {
    open,
    /** Opens it unasked, once per phone. */
    offer() {
      notifier.offered();
      open();
      label('later');
    },
  };
}
