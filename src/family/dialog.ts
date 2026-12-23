import type { App } from '../app/app';
import { t } from '../i18n';
import type { FamilyClient, Trouble } from './client';

/** Wires up the family window in index.html: joining, inviting and leaving. */
export function setUpFamily(app: App, family: FamilyClient) {
  const find = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
  const dialog = find<HTMLDialogElement>('family');
  const nick = find<HTMLInputElement>('family-nick');
  const code = find<HTMLInputElement>('family-code');
  const message = find('family-message');
  const leave = find<HTMLButtonElement>('family-leave');
  const link = location.origin + location.pathname;
  /** Leaving takes a second tap. */
  let sure = false;

  const trouble = (what: Trouble) => t().familyTrouble[what];
  const spaced = (text: string) => `${text.slice(0, 4)}-${text.slice(4)}`;

  function show(): void {
    const joined = app.save.family !== null;
    find('family-out').hidden = joined;
    find('family-in').hidden = !joined;
    find('family-invite').textContent = family.code && spaced(family.code);
    find('family-members').textContent = family.members.map((m) => m.nick).join(', ');
    sure = false;
    leave.textContent = t().ui.familyLeave;
  }

  /** Runs one request at a time, with the buttons off meanwhile. */
  async function attempt(task: () => Promise<Trouble | null>, done: string): Promise<void> {
    const buttons = [...dialog.querySelectorAll<HTMLButtonElement>('button')].filter((b) => b.id !== 'family-close');
    buttons.forEach((b) => { b.disabled = true; });
    message.textContent = t().ui.familyWait;
    const problem = await task();
    buttons.forEach((b) => { b.disabled = false; });
    show();
    message.textContent = problem ? trouble(problem) : done;
    app.beep(problem ? 'refuse' : 'good');
  }

  find('family-create').addEventListener('click', () => attempt(() => family.join(nick.value, null), t().ui.familyCreated));
  find('family-join').addEventListener('click', () => {
    if (code.value.trim()) void attempt(() => family.join(nick.value, code.value), t().ui.familyJoined);
    else message.textContent = trouble('bad-code');
  });

  find('family-share').addEventListener('click', async () => {
    const text = t().familyInvite(spaced(family.code), link);
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        message.textContent = t().ui.familyCopied;
      }
    } catch (error) {
      // Closing the share sheet is not a problem.
      if ((error as Error).name !== 'AbortError') message.textContent = text;
    }
  });

  leave.addEventListener('click', () => {
    if (!sure) {
      sure = true;
      leave.textContent = t().ui.familyLeaveSure;
      message.textContent = t().ui.familyLeaveWarning;
      return;
    }
    void attempt(() => family.leave(), t().ui.familyLeft);
  });
  find('family-close').addEventListener('click', () => dialog.close());

  return {
    open() {
      nick.value = '';
      code.value = '';
      message.textContent = '';
      show();
      dialog.showModal();
      // Someone may have joined since.
      if (app.save.family) void family.sync().then(() => { if (dialog.open && !sure) show(); });
    },
  };
}
