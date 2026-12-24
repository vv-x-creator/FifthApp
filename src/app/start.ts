import { getLanguage, setLanguage, t, translatePage } from '../i18n';
import { openCode } from './backup';
import { toCode, type Save } from './save';
import type { Vault } from './vault';

/** Chrome's install prompt, which TypeScript doesn't know. */
interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const find = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;

let installPrompt: InstallPrompt | null = null;
// Listens from the very start, because the browser offers this only once.
addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event as InstallPrompt;
  find('install-now').hidden = false;
});

/** Opened from the home screen rather than in a browser tab. */
export const isInstalled = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

function platform(): 'ios' | 'android' | 'desktop' {
  const { userAgent, maxTouchPoints } = navigator;
  if (/android/i.test(userAgent)) return 'android';
  // iPads call themselves Macs, but no Mac has a touch screen.
  return /iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && maxTouchPoints > 1) ? 'ios' : 'desktop';
}

/** Browsers inside other apps, which can't install anything. */
const isInApp = () => /FBAN|FBAV|Instagram|; wv\)/.test(navigator.userAgent);

/**
 * In a browser, asks the player to install the app first. In a newly installed app, offers a new egg
 * or an existing pet. Resolves when the game may start, with a pet if one was brought along.
 */
export async function showStartPages(found: Save | null, vault: Vault | null): Promise<Save | null> {
  for (const button of document.querySelectorAll('.language')) {
    button.addEventListener('click', () => {
      setLanguage(getLanguage() === 'fi' ? 'en' : 'fi');
      translatePage();
    });
  }
  if (!isInstalled()) {
    await installPage(found);
    return null;
  }
  return found ? null : welcomePage(vault);
}

function installPage(found: Save | null): Promise<void> {
  const page = find('install');
  const device = platform();
  const link = location.origin + location.pathname;

  if (isInApp()) find('install-in-app').hidden = false;
  else find(`install-${device}`).hidden = false;
  find('install-address').textContent = link.replace(/^https?:\/\/|\/$/g, '');

  // On iPhones the installed app can't see the browser's pet. Android shares it.
  if (found && device === 'ios') {
    const code = find<HTMLTextAreaElement>('move-code');
    code.value = toCode(found);
    find('install-move').hidden = false;
    find('move-copy').addEventListener('click', (event) => copy(event, code.value, t().ui.moveCopied, () => code.select()));
  }

  /** Copies, and says so right under the button. */
  async function copy(event: Event, text: string, done: string, selectInstead?: () => void) {
    const message = (event.currentTarget as HTMLElement).nextElementSibling!;
    try {
      await navigator.clipboard.writeText(text);
      message.textContent = done;
    } catch {
      selectInstead?.();
      message.textContent = selectInstead ? t().ui.copyYourself : link;
    }
  }
  for (const button of document.querySelectorAll('.copy-link')) {
    button.addEventListener('click', (event) => copy(event, link, t().ui.linkCopied));
  }

  const installButton = find('install-now');
  installButton.addEventListener('click', async () => {
    const prompt = installPrompt;
    installPrompt = null; // each prompt works once
    installButton.hidden = true;
    await prompt?.prompt();
  });
  addEventListener('appinstalled', () => { find('install-message').textContent = t().ui.installed; });

  page.hidden = false;
  return new Promise((resolve) => {
    find('browser-anyway').addEventListener('click', () => {
      find('browser-anyway').hidden = true;
      find('browser-warning').hidden = false;
      find('browser-sure').scrollIntoView({ block: 'end' });
    });
    find('browser-sure').addEventListener('click', () => {
      page.hidden = true;
      resolve();
    });
  });
}

function welcomePage(vault: Vault | null): Promise<Save | null> {
  const page = find('welcome');
  const code = find<HTMLTextAreaElement>('welcome-code');
  const message = find('welcome-message');
  page.hidden = false;
  return new Promise((resolve) => {
    const finish = (save: Save | null) => {
      page.hidden = true;
      resolve(save);
    };
    find('welcome-start').addEventListener('click', () => finish(null));
    find('welcome-have').addEventListener('click', () => {
      find('welcome-have').hidden = true;
      find('welcome-paste').hidden = false;
      code.focus();
    });
    const restore = find<HTMLButtonElement>('welcome-restore');
    restore.addEventListener('click', async () => {
      const text = code.value;
      restore.disabled = true;
      message.textContent = t().ui.backupWait;
      const found = await openCode(text, vault);
      restore.disabled = false;
      if (page.hidden) return; // started with a new egg after all
      if (typeof found === 'string') {
        message.textContent = found;
        return;
      }
      vault?.adopt(text);
      finish(found);
    });
  });
}
