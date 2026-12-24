import { isBirthday } from '../family/protocol';
import { getLanguage, t } from '../i18n';
import type { App } from './app';

/** Wires up the window for telling one's birthday, if one wants to. The year is never asked. */
export function setUpBirthday(app: App) {
  const find = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
  const dialog = find<HTMLDialogElement>('birthday');
  const [day, month] = [find<HTMLSelectElement>('birthday-day'), find<HTMLSelectElement>('birthday-month')];
  const message = find('birthday-message');
  const forget = find<HTMLButtonElement>('birthday-forget');
  const option = (value: string, text: string) => { const o = document.createElement('option'); o.value = value; o.textContent = text; return o; };
  const two = (n: number) => String(n).padStart(2, '0');

  function save(birthday: string | null): void {
    app.update({ birthday });
    app.tellFamily();
    dialog.close();
    app.say(birthday ? t().feast.saved : t().feast.forgotten);
    app.beep('good');
  }

  find('birthday-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const birthday = `${month.value}-${day.value}`;
    if (isBirthday(birthday)) save(birthday);
    else message.textContent = t().ui.birthdayBad;
  });
  forget.addEventListener('click', () => save(null));
  find('birthday-close').addEventListener('click', () => dialog.close());

  return {
    open() {
      const names = new Intl.DateTimeFormat(getLanguage(), { month: 'long', timeZone: 'UTC' });
      day.replaceChildren(option('', '-'), ...Array.from({ length: 31 }, (_, i) => option(two(i + 1), String(i + 1))));
      month.replaceChildren(option('', '-'), ...Array.from({ length: 12 }, (_, i) => option(two(i + 1), names.format(Date.UTC(2026, i, 1)))));
      const { birthday } = app.save;
      [month.value, day.value] = birthday ? birthday.split('-') as [string, string] : ['', ''];
      forget.hidden = !birthday;
      message.textContent = '';
      if (!dialog.open) dialog.showModal();
      app.beep('confirm');
    },
  };
}
