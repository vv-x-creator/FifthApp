import type { App } from './app/app';
import type { Store } from './app/save';
import { isWeather, type Town, type Weather } from './family/protocol';

const FRESH_MS = 30 * 60_000;
/** After this it would be a guess. */
const STALE_MS = 3 * 60 * 60_000;
const TIMEOUT_MS = 8000;
interface Known extends Weather { town: Town; at: number }

/** The real weather of the town chosen in the settings. Our own server is told the town, and nothing else. */
export class WeatherClient {
  private known: Known | null = null;
  private asking = false;

  constructor(private readonly app: App, private readonly url: string, private readonly store: Store, private readonly key: string, private readonly send: typeof fetch = (...args) => fetch(...args)) {
    try {
      const known = JSON.parse(store.getItem(key) ?? 'null') as Known | null;
      if (known && isWeather(known) && Number.isFinite(known.at)) this.known = known;
    } catch {
      // It will be fetched again.
    }
  }

  get current(): Weather | null {
    const { known, app } = this;
    return known && known.town === app.save.town && app.now() - known.at < STALE_MS && app.now() >= known.at - FRESH_MS ? known : null;
  }

  /** Call it often: it asks only when it's time. */
  async update(): Promise<void> {
    const { town } = this.app.save;
    if (!town || this.asking || (this.current && this.app.now() - this.known!.at < FRESH_MS)) return;
    this.asking = true;
    try {
      const reply = await this.send(`${this.url}/weather`, {
        method: 'POST', body: JSON.stringify({ town }), headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const { weather } = await reply.json() as { weather?: unknown };
      if (!isWeather(weather)) return;
      this.known = { kind: weather.kind, temp: weather.temp, town, at: this.app.now() };
      this.store.setItem(this.key, JSON.stringify(this.known));
    } catch {
      // Offline: the old one will do for a while.
    } finally {
      this.asking = false;
    }
  }
}
