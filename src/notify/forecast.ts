import { DAY, HOUR, MINUTE } from '../sim/config';
import { advance, advanceInCare, localHour, needsAttention, type HourOf, type Pet } from '../sim/pet';
import { afterNight, type GuestReminder, type Reminder, type ReminderKind } from './protocol';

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
