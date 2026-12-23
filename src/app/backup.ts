import type { App } from './app';
import { fromCode, toCode, type Save } from './save';

/** Wires up the backup window in index.html. */
export function setUpBackup(app: App) {
  const find = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
  const dialog = find<HTMLDialogElement>('backup');
  const code = find<HTMLTextAreaElement>('backup-code');
  const copy = find<HTMLButtonElement>('backup-copy');
  const input = find<HTMLTextAreaElement>('restore-code');
  const restore = find<HTMLButtonElement>('restore');
  const message = find('backup-message');
  /** Set once a valid code was entered; restoring then takes a second click. */
  let pending: Save | null = null;

  const reset = () => {
    pending = null;
    restore.textContent = 'Restore';
  };

  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code.value);
      message.textContent = 'Copied. Keep it somewhere safe.';
    } catch {
      code.select();
      message.textContent = 'Copy the selected code yourself.';
    }
  });

  input.addEventListener('input', () => {
    reset();
    message.textContent = '';
  });

  restore.addEventListener('click', () => {
    if (pending) {
      app.restore(pending);
      dialog.close();
      return;
    }
    pending = fromCode(input.value);
    if (pending) {
      restore.textContent = 'Yes, replace my pet';
      message.textContent = 'This replaces the pet, scores and album on this device.';
    } else {
      message.textContent = "That code doesn't work. Check that you copied all of it.";
    }
  });

  find('backup-close').addEventListener('click', () => dialog.close());

  return {
    isOpen: () => dialog.open,
    open() {
      reset();
      code.value = toCode(app.save);
      input.value = '';
      message.textContent = '';
      dialog.showModal();
    },
  };
}
