import { t } from '../i18n';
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
    restore.textContent = t().ui.restore;
  };

  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code.value);
      message.textContent = t().ui.copied;
    } catch {
      code.select();
      message.textContent = t().ui.copyYourself;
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
      restore.textContent = t().ui.restoreSure;
      message.textContent = t().ui.restoreWarning;
    } else {
      message.textContent = t().ui.codeBad;
    }
  });

  find('backup-close').addEventListener('click', () => dialog.close());

  return {
    open() {
      reset();
      code.value = toCode(app.save);
      input.value = '';
      message.textContent = '';
      dialog.showModal();
    },
  };
}
