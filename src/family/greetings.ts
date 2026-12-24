import { seasonAt, type SeasonId } from '../app/seasons';
import { isChristmas } from '../app/wardrobe';

/** What a postcard can say. Ready-made, so that nobody has to read anything else. The words are in i18n.ts. */
const ALWAYS = ['morning', 'night', 'miss', 'hug', 'congrats', 'thanks', 'luck', 'visit'] as const;
const SEASONAL = ['christmas', 'newyear', 'valentine', 'shrove', 'easter', 'vappu', 'mothers', 'midsummer', 'halloween', 'fathers', 'independence'] as const;
/** Sent by the game itself, to someone who has just become a friend. */
export const HELLO = 'friends';
/** Only for whoever has a birthday. */
export const BIRTHDAY_WISH = 'birthday';
export const GREETINGS = [...ALWAYS, ...SEASONAL, HELLO, BIRTHDAY_WISH] as const;
export type Greeting = (typeof GREETINGS)[number];

export const isGreeting = (text: string): text is Greeting => (GREETINGS as readonly string[]).includes(text);

/** What there is to say just now, with the season's greetings first. */
export function greetingsAt(now: number): Greeting[] {
  const season = seasonAt(now);
  const date = new Date(now);
  const timely = SEASONAL.filter((text) => text === season as SeasonId | null
    || (text === 'christmas' && isChristmas(now) && date.getMonth() === 11 && season !== 'newyear')
    // The new year is wished in advance, and for some days after.
    || (text === 'newyear' && ((date.getMonth() === 11 && date.getDate() >= 27) || (date.getMonth() === 0 && date.getDate() <= 7))));
  return [...timely, ...ALWAYS];
}
