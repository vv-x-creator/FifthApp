import { TOWNS, type Town, type Weather, type WeatherKind } from '../src/family/protocol.ts';
import type { Env } from './worker.ts';

const MINUTE = 60_000;
const FRESH_MS = 30 * MINUTE;
const RETRY_MS = 5 * MINUTE;
const STALE_MS = 180 * MINUTE;
const TIMEOUT_MS = 6000;
const PLACES: Record<Town, string> = { jyvaskyla: 'jyväskylä', tampere: 'tampere', helsinki: 'helsinki' };
const HOUR = 60 * MINUTE;

/** The forecast for the hour nearest to now, from the open data of the Finnish Meteorological Institute. */
export const sourceOf = (town: Town, now: number): string => {
  const hour = new Date(Math.round(now / HOUR) * HOUR).toISOString().replace('.000', '');
  return 'https://opendata.fmi.fi/wfs?service=WFS&version=2.0.0&request=getFeature&storedquery_id=fmi::forecast::edited::weather::scandinavia::point::simple'
    + `&parameters=Temperature,WeatherSymbol3&place=${encodeURIComponent(PLACES[town])}&starttime=${hour}&endtime=${hour}&timestep=60`;
};

/** From the institute's numbers for weather symbols. */
export function kindOf(symbol: number): WeatherKind {
  switch (Math.floor(symbol / 10)) {
    case 2: case 3: return 'rain';
    case 4: case 5: case 7: case 8: return 'snow'; // sleet, too
    case 6: return 'thunder';
    case 9: return 'fog';
    default: return symbol >= 3 ? 'cloud' : 'sun';
  }
}

/** Null if the answer isn't what it should be. */
export function readWeather(xml: string): Weather | null {
  const value = (name: string) => {
    const found = xml.match(new RegExp(`<BsWfs:ParameterName>${name}</BsWfs:ParameterName>\\s*<BsWfs:ParameterValue>([-\\d.]+)</BsWfs:ParameterValue>`));
    return found ? Number(found[1]) : NaN;
  };
  const [temp, symbol] = [value('Temperature'), value('WeatherSymbol3')];
  // Adding zero makes a plain one of a negative zero.
  return Number.isFinite(temp) && Math.abs(temp) < 99 && symbol >= 1 && symbol < 100 ? { kind: kindOf(symbol), temp: Math.round(temp) + 0 } : null;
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
    const reply = await get(sourceOf(place, now), { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!reply.ok) throw new Error(`status ${reply.status}`);
    const weather = readWeather(await reply.text());
    if (!weather) throw new Error('unknown answer');
    await db.batch([db.prepare('UPDATE weather SET kind = ?, temp = ?, at = ? WHERE town = ?').bind(weather.kind, weather.temp, now, place)]);
    return { weather };
  } catch (error) {
    console.error('weather', String(error));
    return { weather: usable };
  }
}
