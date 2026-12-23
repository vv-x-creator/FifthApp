import { MINUTE } from '../sim/config';
import type { Pet } from '../sim/pet';

const MIN_AWAY = 30; // minutes

export interface AwayReport {
  duration: string;
  /** At most four lines. */
  lines: string[];
}

export function formatDuration(minutes: number): string {
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days) return `${days}D ${hours}H`;
  return hours ? `${hours}H ${minutes % 60}M` : `${minutes}M`;
}

/** Sums up what happened between two moments, or null if you were barely gone. */
export function awayReport(before: Pet, after: Pet): AwayReport | null {
  const minutes = Math.round((after.lastTick - before.lastTick) / MINUTE);
  if (minutes < MIN_AWAY) return null;

  const poops = after.poops - before.poops;
  // Care is only counted while needs are running, so the rest was a night's sleep.
  const asleep = after.ageMinutes - before.ageMinutes - (after.careMinutes - before.careMinutes);
  const lines = [
    asleep >= 60 && `SLEPT ${Math.round(asleep / 60)} HOURS`,
    after.sick && !before.sick && 'GOT SICK!',
    after.hunger < 25 && 'IS HUNGRY',
    poops > 0 && `MADE ${poops} POOP${poops > 1 ? 'S' : ''}`,
    after.happy < 25 && 'MISSED YOU',
  ].filter((line): line is string => typeof line === 'string');
  return { duration: formatDuration(minutes), lines: lines.length ? lines.slice(0, 4) : ['ALL IS WELL'] };
}
