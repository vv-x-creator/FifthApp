import { t } from '../i18n';
import type { App } from './app';
import { fromCode, toCode, type Save } from './save';
import type { Vault } from './vault';

/** A pet from either kind of code: the short one opens the copy on the server, the long one is the game itself. */
export async function openCode(text: string, vault: Vault | null): Promise<Save | string> {
  const save = fromCode(text);
  if (save) return save;
  const found = await vault?.fetch(text) ?? 'bad-code';
  return typeof found === 'object' ? found : found === 'offline' ? t().ui.backupOffline : t().ui.codeBad;
}

/** Wires up the backup window in index.html. */
export function setUpBackup(app: App, vault: Vault | null) {
  const find = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
  const dialog = find<HTMLDialogElement>('backup');
  const own = find('own-code');
  const send = find<HTMLButtonElement>('own-send');
  const renew = find<HTMLButtonElement>('own-renew');
  const status = find('backup-status');
  const toggle = find<HTMLButtonElement>('backup-toggle');
  const code = find<HTMLTextAreaElement>('backup-code');
  const input = find<HTMLTextAreaElement>('restore-code');
  const restore = find<HTMLButtonElement>('restore');
  const message = find('backup-message');
  /** Set once a valid code was entered; restoring then takes a second click. */
  let pending: { save: Save; code: string } | null = null;
  let sure = false;

  const reset = () => {
    pending = null;
    restore.disabled = false;
    restore.textContent = t().ui.restore;
  };

  /** How the automatic copy is doing. */
  const show = () => {
    find('backup-auto').hidden = !vault;
    if (!vault) return;
    const words = t().ui;
    find('backup-on').hidden = !vault.on;
    own.textContent = vault.code;
    if (vault.on) vault.seen();
    send.hidden = !navigator.share;
    renew.hidden = !vault.oldCode;
    const when = new Date(vault.savedAt);
    const time = `${when.getDate()}.${when.getMonth() + 1}. ${String(when.getHours()).padStart(2, '0')}.${String(when.getMinutes()).padStart(2, '0')}`;
    status.textContent = !vault.on ? words.backupIsOff : vault.offline ? words.backupFailed : vault.savedAt ? t().savedAt(time) : words.backupNone;
    toggle.textContent = !vault.on ? words.backupOn : sure ? words.backupOffSure : words.backupOff;
  };
  const refresh = async () => {
    show();
    await vault?.update(app.save, 0);
    show();
  };

  const copy = async (text: string, select: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
      message.textContent = t().ui.copied;
    } catch {
      select();
      message.textContent = t().ui.copyYourself;
    }
  };
  send.addEventListener('click', async () => {
    const text = t().backupMessage(own.textContent!, location.origin + location.pathname);
    try {
      await navigator.share({ text });
    } catch (error) {
      // Closing the share sheet is not a problem.
      if ((error as Error).name !== 'AbortError') message.textContent = t().ui.copyYourself;
    }
  });
  renew.addEventListener('click', async () => {
    renew.disabled = true;
    message.textContent = t().ui.backupWait;
    const done = await vault!.renew(app.save);
    renew.disabled = false;
    message.textContent = done ? t().ui.backupRenewed : '';
    show();
  });
  find('own-copy').addEventListener('click', () => copy(own.textContent!, () => getSelection()?.selectAllChildren(own)));
  find('backup-copy').addEventListener('click', () => copy(code.value, () => code.select()));

  toggle.addEventListener('click', async () => {
    if (!vault) return;
    message.textContent = '';
    if (!vault.on) {
      vault.turnOn();
      return refresh();
    }
    if (!sure) {
      sure = true;
      return show();
    }
    sure = false;
    toggle.disabled = true;
    await vault.turnOff();
    toggle.disabled = false;
    show();
  });

  input.addEventListener('input', () => {
    reset();
    message.textContent = '';
  });

  restore.addEventListener('click', async () => {
    if (pending) {
      // Only now does the copy move here from the other phone.
      vault?.adopt(pending.code);
      app.restore(pending.save);
      dialog.close();
      return;
    }
    const text = input.value;
    restore.disabled = true;
    message.textContent = t().ui.backupWait;
    const found = await openCode(text, vault);
    // Something else may have been typed, or the window closed, while the copy was on its way.
    if (input.value !== text || !dialog.open) return;
    reset();
    if (typeof found === 'string') {
      message.textContent = found;
    } else {
      pending = { save: found, code: text };
      restore.textContent = t().ui.restoreSure;
      message.textContent = t().ui.restoreWarning;
    }
  });

  find('backup-close').addEventListener('click', () => dialog.close());

  return {
    open() {
      reset();
      sure = false;
      code.value = toCode(app.save);
      find<HTMLDetailsElement>('backup-long').open = !vault;
      input.value = '';
      message.textContent = '';
      dialog.showModal();
      void refresh();
    },
  };
}
