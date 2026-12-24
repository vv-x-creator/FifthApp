import type { App } from '../app/app';
import type { Store } from '../app/save';
import { forecast, forecastGuest, forecastTexts } from './forecast';
import { afterNight, type PhoneRequest, type PushAddress } from './protocol';

export type NotifyTrouble = 'unsupported' | 'blocked' | 'offline';
/** Belongs to the phone, not the pet, so it's kept apart from the save and its backups. */
interface Choice { on: boolean; offered: boolean }

/** What this needs from the browser. */
export interface PushBrowser {
  supported: boolean;
  permission(): NotificationPermission;
  ask(): Promise<NotificationPermission>;
  /** The current address, or a new one if there's a key to make it with. */
  address(key?: string): Promise<PushAddress | null>;
  forget(): Promise<void>;
}

export const realBrowser: PushBrowser = {
  supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in globalThis && 'Notification' in globalThis,
  permission: () => Notification.permission,
  ask: () => Notification.requestPermission(),
  async address(key) {
    const { pushManager } = await navigator.serviceWorker.ready;
    let found = await pushManager.getSubscription();
    if (key) {
      const options = { userVisibleOnly: true, applicationServerKey: key };
      found = await pushManager.subscribe(options).catch(async () => {
        // Made for another server key: start over.
        await found?.unsubscribe();
        return pushManager.subscribe(options);
      });
    }
    const { endpoint, keys } = found?.toJSON() ?? {};
    return endpoint && keys ? { endpoint, p256dh: keys.p256dh!, auth: keys.auth! } : null;
  },
  async forget() {
    const { pushManager } = await navigator.serviceWorker.ready;
    await (await pushManager.getSubscription())?.unsubscribe();
  },
};

/** Tells the server when the pet will need something, so that it can call the player back. */
export class Notifier {
  private choice: Choice = { on: false, offered: false };
  /** The last plan the server accepted. */
  private sent = '';

  constructor(
    private readonly app: App,
    private readonly url: string,
    private readonly store: Store,
    private readonly key: string,
    private readonly browser: PushBrowser = realBrowser,
    private readonly send: typeof fetch = (...args) => fetch(...args),
  ) {
    try {
      const { on, offered } = JSON.parse(store.getItem(key) ?? '{}') as Partial<Choice>;
      this.choice = { on: on === true, offered: offered === true };
    } catch {
      // Unreadable: off until turned on again.
    }
  }

  get on(): boolean {
    return this.choice.on && this.browser.supported && this.browser.permission() === 'granted';
  }

  /** Why they can't be turned on here, if so. */
  get obstacle(): NotifyTrouble | null {
    if (!this.browser.supported) return 'unsupported';
    return this.browser.permission() === 'denied' ? 'blocked' : null;
  }

  /** Whether to bring notifications up unasked. True only once per phone. */
  shouldOffer(): boolean {
    return !this.choice.offered && !this.choice.on && !this.obstacle;
  }

  offered(): void {
    this.keep({ offered: true });
  }

  private keep(changes: Partial<Choice>): void {
    this.choice = { ...this.choice, ...changes };
    try {
      this.store.setItem(this.key, JSON.stringify(this.choice));
    } catch {
      // Storage full or blocked: it lasts until the game closes.
    }
  }

  private async post(path: string, body: object, token?: string): Promise<Record<string, unknown> | null> {
    try {
      const reply = await this.send(this.url + path, {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
        // Lets it finish even if the game is being closed.
        keepalive: true,
      });
      return reply.ok ? await reply.json() as Record<string, unknown> : null;
    } catch {
      return null;
    }
  }

  /** Must be called straight from a tap: phones only show their question then. */
  async turnOn(): Promise<NotifyTrouble | null> {
    if (!this.browser.supported) return 'unsupported';
    if (await this.browser.ask() !== 'granted') return 'blocked';
    const key = (await this.post('/key', {}))?.key;
    if (typeof key !== 'string') return 'offline';
    const push = await this.browser.address(key).catch(() => null);
    if (!push || !await this.report(push, true)) return 'offline';
    this.keep({ on: true, offered: true });
    return null;
  }

  async turnOff(): Promise<void> {
    this.keep({ on: false });
    this.sent = '';
    const push = await this.browser.address().catch(() => null);
    if (push) await this.post('/phone/off', { endpoint: push.endpoint });
    // Even if the server couldn't be told, nothing it sends will arrive now.
    await this.browser.forget().catch(() => {});
  }

  /** Sends the plan if anything about it has changed. Cheap enough to call often. */
  async update(): Promise<void> {
    if (!this.on) return;
    let push = await this.browser.address().catch(() => null);
    if (!push) {
      // The browser dropped the address, as some do from time to time.
      const key = (await this.post('/key', {}))?.key;
      if (typeof key === 'string') push = await this.browser.address(key).catch(() => null);
    }
    if (push && this.on) await this.report(push);
  }

  private async report(push: PushAddress, hello = false): Promise<boolean> {
    const { pet, language, family, trip } = this.app.save;
    const offset = new Date(this.app.now()).getTimezoneOffset();
    // Guests first: the server keeps only so many.
    const guests = this.app.family?.guests.flatMap((guest) => forecastGuest(guest.pet, guest.nick, offset)) ?? [];
    const plan = [...guests.slice(0, 4), ...(trip ? [{ kind: 'back' as const, at: afterNight(trip.until, offset) }] : this.app.onHoliday ? [] : [...forecast(pet, offset), ...forecastTexts(pet, offset)])];
    const request: PhoneRequest = { push, language, name: pet.name, offset, plan };
    const summary = JSON.stringify([request, family?.id]);
    if (!hello && summary === this.sent) return true;
    const reply = await this.post('/phone', { ...request, ...(hello && { hello }) }, family?.token);
    if (!reply || (hello && reply.delivered !== true)) return false;
    this.sent = summary;
    return true;
  }
}
