import type { App } from '../app/app';
import { t } from '../i18n';
import { gardenAt, huntYear, yardDay } from './protocol';

const DAY = 86_400_000;
/** How long after the first of the month it's still news. */
const FRESH_DAYS = 14;

/** Tells once a year that the garden can be watered, that it's ripe, and that there are eggs to find. */
export function springNews(app: App): string | null {
  const { spring } = app.save;
  const now = app.now();
  const eggs = huntYear(yardDay(now));
  if (eggs && spring.eggs !== eggs) {
    app.update({ spring: { ...spring, eggs } });
    return t().hunt.fresh;
  }
  const { year, phase } = gardenAt(now);
  const date = new Date(yardDay(now) * DAY);
  if (phase === 'rest' || date.getUTCMonth() % 3 || date.getUTCDate() > FRESH_DAYS) return null;
  const key = phase === 'grow' ? 'sown' : 'ripe';
  if (spring[key] === year) return null;
  app.update({ spring: { ...spring, [key]: year } });
  return phase === 'grow' ? t().garden.sown : t().garden.ripe;
}
