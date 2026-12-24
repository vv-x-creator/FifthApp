import type { App } from '../app/app';
import { t } from '../i18n';
import type { FamilyClient, Trouble } from './client';
import { FRIEND_CODE_LENGTH } from './protocol';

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

  const trouble = (what: Trouble) => t().familyTrouble[what === 'late' ? 'offline' : what];
  const spaced = (text: string) => `${text.slice(0, text.length / 2)}-${text.slice(text.length / 2)}`;
  /** A friend's code is longer than a family's. */
  const isFriendCode = (text: string) => text.replace(/[^a-z0-9]/gi, '').length === FRIEND_CODE_LENGTH;
  const friendCode = find<HTMLInputElement>('friend-code');
  let ownCode = '';
  /** The friend whose removal takes one more tap. */
  let dropping: string | null = null;

  function show(): void {
    const joined = app.save.family !== null;
    find('family-out').hidden = joined;
    find('family-in').hidden = !joined;
    find('family-invite').textContent = family.code && spaced(family.code);
    find('family-members').textContent = family.members.map((m) => m.nick).join(', ');
    sure = false;
    leave.textContent = t().ui.familyLeave;
    showFriends();
  }

  function showFriends(): void {
    const { friends } = family;
    find('friend-none').hidden = friends.length > 0;
    find('friend-own').hidden = !ownCode;
    find('friend-own-code').textContent = ownCode && spaced(ownCode);
    find('friend-list').replaceChildren(...friends.map(({ id, nick: name }) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'plain';
      button.textContent = dropping === id ? t().ui.friendDropSure : t().ui.friendDrop;
      button.setAttribute('aria-label', `${button.textContent}: ${name}`);
      button.addEventListener('click', () => {
        if (dropping !== id) {
          dropping = id;
          return showFriends();
        }
        dropping = null;
        void attempt(() => family.unfriend(id), t().ui.friendDropped);
      });
      item.append(name, button);
      return item;
    }));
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
    if (isFriendCode(code.value)) void attempt(() => family.joinFriend(nick.value, code.value), t().ui.friendAdded);
    else if (code.value.trim()) void attempt(() => family.join(nick.value, code.value), t().ui.familyJoined);
    else message.textContent = trouble('bad-code');
  });

  find('family-share').addEventListener('click', () => send(t().familyInvite(spaced(family.code), link)));
  find('friend-share').addEventListener('click', () => send(t().friendInvite(spaced(ownCode), link)));
  async function send(text: string): Promise<void> {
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
  }

  find('friend-make').addEventListener('click', () => attempt(async () => {
    const reply = await family.friendCode();
    if ('error' in reply) return reply.error;
    ownCode = reply.code;
    return null;
  }, t().ui.friendOnce));
  find('friend-add').addEventListener('click', () => attempt(async () => {
    const problem = await family.befriend(friendCode.value);
    if (!problem) friendCode.value = '';
    return problem;
  }, t().ui.friendAdded));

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
      friendCode.value = '';
      ownCode = '';
      dropping = null;
      message.textContent = '';
      show();
      dialog.showModal();
      // Someone may have joined since.
      if (app.save.family) void family.sync().then(() => { if (dialog.open && !sure && !dropping) show(); });
    },
  };
}
