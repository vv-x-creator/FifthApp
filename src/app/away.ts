import { t } from '../i18n';
import { MINUTE } from '../sim/config';
import type { Pet } from '../sim/pet';

const MIN_AWAY = 30; // minutes

export interface AwayReport {
  duration: string;
  /** At most four lines. */
  lines: string[];
}

function formatDuration(minutes: number): string {
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return t().away.duration(days, hours, minutes % 60);
}

/** Sums up what happened between two moments, or null if you were barely gone. */
export function awayReport(before: Pet, after: Pet): AwayReport | null {
  const minutes = Math.round((after.lastTick - before.lastTick) / MINUTE);
  if (minutes < MIN_AWAY) return null;

  const poops = after.poops - before.poops;
  // Care is only counted while needs are running, so the rest was a night's sleep.
  const asleep = after.ageMinutes - before.ageMinutes - (after.careMinutes - before.careMinutes);
  const words = t().away;
  const lines = [
    asleep >= 60 && words.slept(Math.round(asleep / 60)),
    after.sick && !before.sick && words.sick,
    after.hunger < 25 && words.hungry,
    poops > 0 && words.poops(poops),
    after.happy < 25 && words.missed,
  ].filter((line): line is string => typeof line === 'string');
  return { duration: formatDuration(minutes), lines: lines.length ? lines.slice(0, 4) : [words.fine] };
}
