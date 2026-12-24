import { TOWNS, type Town, type Weather, type WeatherKind } from '../src/family/protocol.ts';
import type { Env } from './worker.ts';

const MINUTE = 60_000;
const FRESH_MS = 30 * MINUTE;
const RETRY_MS = 5 * MINUTE;
const STALE_MS = 180 * MINUTE;
const TIMEOUT_MS = 6000;
const PLACES: Record<Town, [latitude: number, longitude: number]> = {
  jyvaskyla: [62.24, 25.75],
  tampere: [61.5, 23.76],
  helsinki: [60.17, 24.94],
};

/** From the numbers of the World Meteorological Organization, as Open-Meteo gives them. */
export function kindOf(code: number): WeatherKind {
  if (code >= 95) return 'thunder';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 51) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  return code >= 2 ? 'cloud' : 'sun';
}

/** Everyone in a town shares one answer, so the source is asked at most twice an hour for each. */
export async function weatherIn({ DB: db, weather: get = fetch }: Env, town: unknown, now: number): Promise<{ weather: Weather | null } | null> {
  if (!TOWNS.includes(town as Town)) return null;
  const place = town as Town;
  const known = await db.prepare('SELECT kind, temp, at, tried FROM weather WHERE town = ?').bind(place).first<Weather & { at: number; tried: number }>();
  const usable = known && known.kind && now - known.at < STALE_MS ? { kind: known.kind, temp: known.temp } : null;
  if (known && (now - known.tried < RETRY_MS || (usable && now - known.at < FRESH_MS))) return { weather: usable };
  // Noted first, so that others don't ask at the same time.
  await db.batch([db.prepare("INSERT INTO weather (town, kind, temp, at, tried) VALUES (?1, '', 0, 0, ?2) ON CONFLICT (town) DO UPDATE SET tried = ?2").bind(place, now)]);
  try {
    const [latitude, longitude] = PLACES[place];
    const reply = await get(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!reply.ok) throw new Error(`status ${reply.status}`);
    const { current } = await reply.json() as { current?: { temperature_2m?: unknown; weather_code?: unknown } };
    if (typeof current?.temperature_2m !== 'number' || typeof current.weather_code !== 'number') throw new Error('unknown answer');
    const weather = { kind: kindOf(current.weather_code), temp: Math.round(current.temperature_2m) + 0 };
    await db.batch([db.prepare('UPDATE weather SET kind = ?, temp = ?, at = ? WHERE town = ?').bind(weather.kind, weather.temp, now, place)]);
    return { weather };
  } catch (error) {
    console.error('weather', String(error));
    return { weather: usable };
  }
}
