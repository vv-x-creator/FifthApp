import { DAY, HOUR, MINUTE, TEXTS_AT } from '../sim/config';
import { advance, advanceInCare, isHungover, localHour, needsAttention, type HourOf, type Pet } from '../sim/pet';
import { afterNight, TEXTS, type GuestReminder, type Reminder, type ReminderKind, type TextReminder } from './protocol';

const AHEAD = 11 * DAY; // longer than any life
/** Lesser needs wait until this long after another reminder: the player has just been told to look. */
const QUIET_GAP = 2 * HOUR * MINUTE;

const NEEDS: [ReminderKind, (p: Pet) => boolean][] = [
  ['danger', (p) => p.health < 35],
  ['sick', (p) => p.sick],
  ['hungry', (p) => p.hunger < 25],
  ['sad', (p) => p.happy < 25],
  ['dirty', (p) => p.hygiene < 30],
];
const URGENT: ReminderKind[] = ['danger', 'sick', 'hungry'];

/**
 * What will happen to the pet if nobody comes by. The simulation's dice are part of the pet, so this is
 * exactly what the game will show. Each need is mentioned once, so a long absence never becomes a stream.
 */
export function forecast(pet: Pet, offset: number, hourOf: HourOf = localHour): Reminder[] {
  const plan: Reminder[] = [];
  if (pet.stage === 'dead') return plan;
  // What's already wrong was on the screen when the player left.
  const known = new Set<ReminderKind>(NEEDS.filter(([, isTrue]) => isTrue(pet)).map(([kind]) => kind));
  let last = -Infinity;
  const add = (kind: ReminderKind, time: number) => {
    // An egg hatches minutes after it was last looked at, so that may be told even at night.
    const at = kind === 'hatched' ? time : afterNight(time, offset);
    plan.push({ kind, at });
    last = at;
  };

  let now = pet;
  for (let minute = 0; minute < AHEAD; minute++) {
    const next = advance(now, now.lastTick + MINUTE, hourOf);
    if (next.stage === 'dead') break;
    if (next.stage !== now.stage) add(now.stage === 'egg' ? 'hatched' : 'grown', next.lastTick);
    for (const [kind, isTrue] of NEEDS) {
      if (known.has(kind) || !isTrue(next)) continue;
      if (!URGENT.includes(kind) && next.lastTick - last < QUIET_GAP) continue;
      known.add(kind);
      add(kind, next.lastTick);
    }
    now = next;
  }
  return plan;
}

/** When a relative's pet in the player's care will first need something, unless it already does. */
export function forecastGuest(pet: Pet, nick: string, offset: number, hourOf: HourOf = localHour): GuestReminder[] {
  let now = pet;
  if (needsAttention(now)) return [];
  for (let minute = 0; minute < 3 * DAY; minute++) {
    now = advanceInCare(now, now.lastTick + MINUTE, hourOf);
    if (needsAttention(now)) return [{ kind: 'guest', at: afterNight(now.lastTick, offset), who: pet.name || nick }];
  }
  return [];
}

/** What a pet that has been drinking has to say. At night it keeps that to itself. */
export function forecastTexts(pet: Pet, offset: number, hourOf: HourOf = localHour): TextReminder[] {
  const texts: TextReminder[] = [];
  let now = pet;
  for (let minute = 0; minute < DAY && (now.drunk > 0 || (now.hangover > 0 && !texts.some(({ kind }) => kind === 'hungover'))); minute++) {
    const next = advance(now, now.lastTick + MINUTE, hourOf);
    if (next.stage === 'dead') break;
    const at = next.lastTick;
    // The time picks the text, so that planning again changes nothing.
    const say = (kind: TextReminder['kind']) => { if (afterNight(at, offset) === at) texts.push({ kind, at, which: Math.floor(at / MINUTE) % TEXTS }); };
    const sore = (p: Pet) => isHungover(p) && p.sleep === 'awake';
    if (next.sleep === 'awake' && TEXTS_AT.some((level) => now.drunk > level && next.drunk <= level)) say('drunk');
    if (sore(next) && !sore(now)) say('hungover');
    // Already sore when last looked at: that was on the screen.
    if (sore(now) && minute === 0) break;
    now = next;
  }
  return texts;
}
