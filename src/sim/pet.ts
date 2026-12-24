import * as C from './config';
import type { Hobby, Practice } from '../hobby';
import type { Tricks } from '../tricks';
import type { Outfit } from '../outfits';
import { nextRandom } from './rng';

export type Stage = 'egg' | 'baby' | 'child' | 'teen' | 'adult' | 'dead';
export const FORMS = ['good', 'ok', 'bad', 'sporty', 'round', 'rebel'] as const;
export type AdultForm = (typeof FORMS)[number];
export const TEEN_FORMS = ['tidy', 'wild', 'gloomy'] as const;
export type TeenForm = (typeof TEEN_FORMS)[number];
/** Passed on by a pet that lived to old age, according to what it grew up to be. */
export const TRAITS = ['kind', 'tough', 'brave', 'quick', 'cuddly', 'lively'] as const;
export type Trait = (typeof TRAITS)[number];
const PASSED_ON: Record<AdultForm, Trait> = { good: 'kind', ok: 'tough', bad: 'brave', sporty: 'quick', round: 'cuddly', rebel: 'lively' };
const MAX_TRAITS = 2;
/** Keeps what this version of the game knows. */
export const tidyTraits = (value: unknown): Trait[] =>
  (Array.isArray(value) ? [...new Set(value)].filter((trait): trait is Trait => TRAITS.includes(trait)).slice(0, MAX_TRAITS) : []);
/** What the next egg gets from this pet: its own mark first, then the newest of its parent's. */
export const inheritance = ({ causeOfDeath, form, traits }: Pet): Trait[] =>
  (causeOfDeath === 'age' && form ? tidyTraits([PASSED_ON[form], ...traits]) : []);
/** The other parent of an egg that two best friends have promised each other, as it was then. */
export interface Nest { name: string; nick: string; form: AdultForm; traits: Trait[] }
/** With two parents it gets the mark of each, and only then older ones. The friend's comes in any case: a promise is a promise. */
export function inheritanceOfTwo(pet: Pet, nest: Nest | null): Trait[] {
  const own = inheritance(pet);
  return nest ? tidyTraits([...own.slice(0, 1), PASSED_ON[nest.form], ...own.slice(1), ...nest.traits]) : own;
}
export type Sleep = 'awake' | 'nap' | 'night';

export interface Pet {
  /** Chosen by the player; empty until then. */
  name: string;
  stage: Stage;
  /** Set on becoming a teen. */
  teenForm: TeenForm | null;
  /** Set on reaching adulthood. */
  form: AdultForm | null;
  /** Wall-clock time up to which this pet has been simulated. */
  lastTick: number;
  eggMinutes: number;
  ageMinutes: number;
  /** Multiplies the ages at which it grows. Doesn't affect lifespan, to keep that fair. */
  pace: number;
  hunger: number;
  happy: number;
  energy: number;
  hygiene: number;
  health: number;
  poops: number;
  poopIn: number;
  sick: boolean;
  sleep: Sleep;
  /** The pet won't fall asleep for the night before this time. */
  awakeUntil: number;
  careTotal: number;
  careMinutes: number;
  /** Lifetime counts that shape which adult it becomes. */
  snacks: number;
  wins: number;
  /** Manners, 0-100. */
  discipline: number;
  /** Minutes left of a tantrum: calling for attention with nothing wrong. */
  tantrum: number;
  causeOfDeath: 'age' | 'neglect' | null;
  /** Adult mode only, otherwise all zero. How drunk it is, 0-100. */
  drunk: number;
  /** Minutes of hangover to come. It begins once the pet is sober and awake. */
  hangover: number;
  /** Pieces of chocolate not yet digested. */
  chocolate: number;
  /** Minutes until a sickness from too many treats passes by itself. */
  upset: number;
  /** What's left of its coffee, 0-100. */
  caffeine: number;
  /** What it bought in its midlife crisis, or 0. See adult-life.ts. */
  toy: number;
  /** What it has on. Only for looks. */
  worn: Outfit[];
  /** Inherited from its parent. */
  traits: Trait[];
  /** What it has learned of each hobby, the one it took up, and how good it is at it, from 0 to 3. See hobby.ts. */
  practice: Practice;
  hobby: Hobby | null;
  skill: number;
  /** Tricks it has been taught, and how many lessons each has had. See tricks.ts. */
  tricks: Tricks;
  seed: number;
}

/** Local hour of day for a timestamp. Injectable so tests don't depend on time zones. */
export type HourOf = (ms: number) => number;
export const localHour: HourOf = (ms) => new Date(ms).getHours();

const clamp = (n: number) => Math.max(0, Math.min(100, n));

export function newEgg(now: number, seed: number): Pet {
  return {
    name: '', stage: 'egg', teenForm: null, form: null, lastTick: now, eggMinutes: 0, ageMinutes: 0,
    pace: 1 + (nextRandom(seed).value * 2 - 1) * C.PACE_SPREAD,
    hunger: 60, happy: 60, energy: 100, hygiene: 100, health: 100,
    poops: 0, poopIn: 45, sick: false, sleep: 'awake', awakeUntil: 0,
    careTotal: 0, careMinutes: 0, snacks: 0, wins: 0, discipline: 0, tantrum: 0, causeOfDeath: null, drunk: 0, hangover: 0, chocolate: 0, upset: 0, caffeine: 0, toy: 0, worn: [], traits: [], practice: {}, hobby: null, skill: 0, tricks: {}, seed: seed | 0,
  };
}

export type Drunkenness = 'sober' | 'tipsy' | 'drunk' | 'out';
export const drunkenness = ({ drunk }: Pet): Drunkenness =>
  drunk >= C.OUT_AT ? 'out' : drunk >= C.DRUNK_AT ? 'drunk' : drunk >= C.TIPSY_AT ? 'tipsy' : 'sober';
export const isHungover = (p: Pet) => p.hangover > 0 && p.drunk <= 0;

export const isJittery = (p: Pet) => p.caffeine >= C.JITTERY_AT;
/** Everything only adults give a pet, gone without a trace. */
export const withoutTreats = (pet: Pet): Pet => ({ ...pet, drunk: 0, hangover: 0, chocolate: 0, caffeine: 0, toy: 0 });

export const isAlive = (p: Pet) => p.stage !== 'egg' && p.stage !== 'dead';
export const averageCare = (p: Pet) => (p.careMinutes ? p.careTotal / p.careMinutes : 50);
const GROWS_AT = { child: C.CHILD_AT, teen: C.TEEN_AT, adult: C.ADULT_AT };
/** Age in minutes at which this particular pet reaches a stage. */
export const growsAt = (p: Pet, stage: keyof typeof GROWS_AT) => Math.ceil(GROWS_AT[stage] * p.pace);

/** The growth stage a pet of this age has reached, which also works after its death. */
export function stageAtAge(p: Pet): 'baby' | 'child' | 'teen' | 'adult' {
  if (p.ageMinutes >= growsAt(p, 'adult')) return 'adult';
  if (p.ageMinutes >= growsAt(p, 'teen')) return 'teen';
  return p.ageMinutes >= growsAt(p, 'child') ? 'child' : 'baby';
}
/** Minutes until the pet hatches or grows, or null once it's fully grown. */
export function minutesToNextStage(p: Pet): number | null {
  switch (p.stage) {
    case 'egg': return C.EGG_MINUTES - p.eggMinutes;
    case 'baby': return growsAt(p, 'child') - p.ageMinutes;
    case 'child': return growsAt(p, 'teen') - p.ageMinutes;
    case 'teen': return growsAt(p, 'adult') - p.ageMinutes;
    default: return null;
  }
}
export const ageInDays = (p: Pet) => Math.floor(p.ageMinutes / C.DAY);

export function needsAttention(p: Pet): boolean {
  if (!isAlive(p) || p.sleep === 'night') return false;
  return p.tantrum > 0 || hasRealNeed(p);
}

function hasRealNeed(p: Pet): boolean {
  return p.sick || p.hunger < 25 || p.happy < 25 || p.hygiene < 30 || p.energy < 15;
}

/** Brings a pet up to date, one simulated minute at a time. Never mutates its input. */
export function advance(pet: Pet, now: number, hourOf: HourOf = localHour): Pet {
  // The device clock went backwards: carry on from the new time instead of freezing.
  if (now < pet.lastTick - C.MINUTE) {
    return { ...pet, lastTick: now, awakeUntil: Math.min(pet.awakeUntil, now + C.STAY_UP_MINUTES * C.MINUTE) };
  }
  if (now - pet.lastTick < C.MINUTE) return pet;
  if (pet.stage === 'dead') return { ...pet, lastTick: now };
  const p = { ...pet };
  while (now - p.lastTick >= C.MINUTE && p.stage !== 'dead') {
    p.lastTick += C.MINUTE;
    tickMinute(p, hourOf(p.lastTick));
  }
  if (p.stage === 'dead') p.lastTick = now;
  return p;
}

function random(p: Pet): number {
  const r = nextRandom(p.seed);
  p.seed = r.seed;
  return r.value;
}

function tickMinute(p: Pet, hour: number): void {
  if (p.stage === 'egg') {
    if (++p.eggMinutes >= C.EGG_MINUTES) {
      p.stage = 'baby';
      p.awakeUntil = p.lastTick + C.STAY_UP_MINUTES * C.MINUTE;
    }
    return;
  }

  p.ageMinutes++;
  updateSleep(p, hour);
  updateTreats(p);
  if (p.sleep === 'night') p.energy = clamp(p.energy + C.NIGHT_ENERGY / 60);
  else updateNeeds(p);
  updateTantrum(p);
  updateStage(p);
}

/** Everything enjoyed wears off. None of it can do lasting harm. */
function updateTreats(p: Pet): void {
  if (p.drunk > 0) p.drunk = clamp(p.drunk - C.SOBERING / 60);
  else if (p.hangover > 0 && p.sleep !== 'night') p.hangover--;
  if (p.chocolate > 0) p.chocolate = Math.max(0, p.chocolate - 1 / (C.CHOCOLATE_HOURS * 60));
  if (p.caffeine > 0) p.caffeine = clamp(p.caffeine - C.COFFEE_FADES / 60);
  if (p.upset > 0 && --p.upset === 0) p.sick = false;
}

function updateSleep(p: Pet, hour: number): void {
  const night = hour >= C.NIGHT_START || hour < C.NIGHT_END;
  if (night) {
    if (p.lastTick >= p.awakeUntil) p.sleep = 'night';
  } else if (p.sleep === 'night') {
    p.sleep = 'awake';
  }
  if (p.sleep === 'nap' && p.energy >= 100 && p.drunk < C.DRUNK_AT) p.sleep = 'awake';
  if (p.sleep === 'awake' && p.energy <= 0) p.sleep = 'nap';
}

function updateNeeds(p: Pet): void {
  if (p.stage === 'egg' || p.stage === 'dead') return;
  const rate = C.DECAY[p.stage];
  const napping = p.sleep === 'nap';
  const factor = (napping ? C.NAP_DECAY_FACTOR : 1) / 60;

  p.hunger = clamp(p.hunger - rate.hunger * factor);
  p.happy = clamp(p.happy - rate.happy * factor * (p.traits.includes('cuddly') ? C.CUDDLY_JOY : 1));
  p.energy = clamp(p.energy + (napping ? C.NAP_ENERGY / 60 : -rate.energy / 60));
  p.hygiene = clamp(p.hygiene - (C.HYGIENE_DECAY + C.HYGIENE_DECAY_PER_POOP * p.poops) * factor);

  if (--p.poopIn <= 0) {
    p.poops = Math.min(C.MAX_POOPS, p.poops + 1);
    p.poopIn = C.POOP_MINUTES_MIN + Math.floor(random(p) * C.POOP_MINUTES_SPREAD);
  }

  const sickChance = C.SICK_BASE
    + (p.hygiene < 30 ? C.SICK_DIRTY : 0)
    + (p.hunger <= 0 ? C.SICK_STARVING : 0);
  if (random(p) < (sickChance * (p.traits.includes('tough') ? C.TOUGH_SICKNESS : 1)) / 60) p.sick = true;

  const harm = (p.hunger <= 0 ? C.HARM.starving : 0)
    + (p.sick && p.upset === 0 ? C.HARM.sick : 0)
    + (p.hygiene <= 0 ? C.HARM.filthy : 0)
    + (p.happy <= 0 ? C.HARM.miserable : 0);
  p.health = clamp(p.health + (harm > 0 ? -harm * (p.traits.includes('brave') ? C.BRAVE_HARM : 1) : C.HEALTH_RECOVERY) / 60);

  p.careTotal += (p.hunger + p.happy + p.hygiene + p.health) / 4;
  p.careMinutes++;
}

function updateTantrum(p: Pet): void {
  const canFuss = (p.stage === 'child' || p.stage === 'teen') && p.sleep === 'awake' && !hasRealNeed(p);
  if (!canFuss) p.tantrum = 0;
  else if (p.tantrum > 0) p.tantrum--;
  // Well-mannered pets fuss less, but never stop entirely.
  else if (random(p) < (C.TANTRUM_CHANCE * (1 - p.discipline / 150) * (p.traits.includes('kind') ? C.KIND_TANTRUMS : 1)) / 60) p.tantrum = C.TANTRUM_MINUTES;
}

function updateStage(p: Pet): void {
  if (p.health <= 0) return die(p, 'neglect');
  const care = averageCare(p);
  if (p.ageMinutes >= C.LIFESPAN_MIN + (C.LIFESPAN_BONUS * care) / 100) return die(p, 'age');
  if (p.stage === 'baby' && p.ageMinutes >= growsAt(p, 'child')) p.stage = 'child';
  else if (p.stage === 'child' && p.ageMinutes >= growsAt(p, 'teen')) {
    p.stage = 'teen';
    p.teenForm = care < C.OK_CARE ? 'gloomy' : p.discipline >= C.GOOD_MANNERS ? 'tidy' : 'wild';
  } else if (p.stage === 'teen' && p.ageMinutes >= growsAt(p, 'adult')) {
    p.stage = 'adult';
    p.form = adultForm(p, care);
    p.tantrum = 0;
  }
}

function adultForm(p: Pet, care: number): AdultForm {
  if (care < C.OK_CARE) return 'bad';
  if (p.snacks >= C.ROUND_SNACKS) return 'round';
  if (care < C.GOOD_CARE) return 'ok';
  if (p.wins >= C.SPORTY_WINS) return 'sporty';
  return p.discipline >= C.GOOD_MANNERS ? 'good' : 'rebel';
}

function die(p: Pet, cause: 'age' | 'neglect'): void {
  p.stage = 'dead';
  p.causeOfDeath = cause;
  p.sleep = 'awake';
  p.tantrum = 0;
}

// --- Actions -------------------------------------------------------------

export type Action = 'meal' | 'snack' | 'clean' | 'medicine' | 'sleep' | 'play' | 'scold' | 'chocolate' | 'drink' | 'water' | 'sauna' | 'feast' | 'coffee';
/** Why a pet won't do something. i18n.ts has the words shown for each. */
export type Refusal =
  | 'STILL AN EGG' | 'GONE' | 'ALREADY CLEAN' | 'TOO TIRED' | 'NOT SLEEPY' | 'ASLEEP' | 'NOT HUNGRY' | 'TOO FULL'
  | 'NOT SICK' | 'TOO YOUNG' | 'ALL GROWN UP' | 'TOO GRUMPY' | 'TOO SICK' | 'TOO HUNGRY' | 'OUT COLD';
export type Outcome = { pet: Pet; refused: null } | { pet: Pet; refused: Refusal };

/** Applies a player action, or explains in a few words why the pet refuses. */
export function act(pet: Pet, action: Action): Outcome {
  const refuse = (refused: Refusal): Outcome => ({ pet, refused });
  const accept = (changes: Partial<Pet>): Outcome => ({ pet: { ...pet, ...changes }, refused: null });

  if (pet.stage === 'egg') return refuse('STILL AN EGG');
  if (pet.stage === 'dead') return refuse('GONE');

  // Cleaning up around a sleeping pet is fine; so is waking it.
  if (action === 'clean') {
    if (pet.poops === 0 && pet.hygiene > 90) return refuse('ALREADY CLEAN');
    return accept({ poops: 0, hygiene: 100 });
  }
  if (action === 'sleep') {
    if (pet.sleep === 'nap' && pet.drunk >= C.OUT_AT) return refuse('OUT COLD');
    if (pet.sleep === 'nap') return pet.energy < 5 ? refuse('TOO TIRED') : accept({ sleep: 'awake' });
    if (pet.sleep === 'night') {
      return accept({
        sleep: 'awake',
        happy: clamp(pet.happy - 5),
        awakeUntil: pet.lastTick + C.STAY_UP_MINUTES * C.MINUTE,
      });
    }
    // awakeUntil is cleared so that a nap at night becomes a proper night's sleep.
    if (isJittery(pet) && pet.awakeUntil <= pet.lastTick) return refuse('NOT SLEEPY');
    return pet.energy > 85 && pet.awakeUntil <= pet.lastTick
      ? refuse('NOT SLEEPY')
      : accept({ sleep: 'nap', awakeUntil: 0, tantrum: 0 });
  }

  if (pet.sleep !== 'awake') return refuse('ASLEEP');
  switch (action) {
    case 'meal':
      return pet.hunger > 90 ? refuse('NOT HUNGRY') : accept({ hunger: clamp(pet.hunger + 35), hangover: Math.max(0, pet.hangover - (isHungover(pet) ? C.MEAL_CURES : 0)) });
    case 'snack':
      if (pet.hunger > 97) return refuse('TOO FULL');
      return accept({
        hunger: clamp(pet.hunger + 8),
        happy: clamp(pet.happy + 10),
        snacks: pet.snacks + 1,
        // A treat ends a tantrum, but teaches the pet that fussing works.
        ...(pet.tantrum > 0 && { tantrum: 0, discipline: clamp(pet.discipline - C.SPOIL_PENALTY) }),
        // Junk food wears health down but can't kill by itself.
        health: Math.min(pet.health, Math.max(10, pet.health - 4)),
      });
    case 'medicine':
      return pet.sick
        ? accept({ sick: false, upset: 0, health: clamp(pet.health + 20), happy: clamp(pet.happy - 5) })
        : refuse('NOT SICK');
    case 'scold':
      if (pet.stage === 'baby') return refuse('TOO YOUNG');
      if (pet.stage === 'adult') return refuse('ALL GROWN UP');
      return pet.tantrum > 0
        ? accept({ tantrum: 0, discipline: clamp(pet.discipline + C.SCOLD_LESSON), happy: clamp(pet.happy - 3) })
        : accept({ happy: clamp(pet.happy - C.UNFAIR_SCOLD_HAPPY) });
    case 'chocolate': {
      if (pet.sick) return refuse('TOO SICK');
      const dice = nextRandom(pet.seed);
      const sick = dice.value < pet.chocolate * C.CHOCOLATE_RISK;
      return accept({
        seed: dice.seed,
        hunger: clamp(pet.hunger + 8),
        happy: clamp(pet.happy + C.CHOCOLATE_HAPPY),
        snacks: pet.snacks + 1,
        chocolate: pet.chocolate + 1,
        tantrum: 0,
        ...(sick && { sick, upset: C.UPSET }),
      });
    }
    case 'drink': {
      if (pet.stage !== 'adult') return refuse('TOO YOUNG');
      if (pet.sick) return refuse('TOO SICK');
      const drunk = clamp(pet.drunk + C.DRINK);
      const out = drunk >= C.OUT_AT;
      return accept({
        drunk,
        happy: clamp(pet.happy + C.DRINK_HAPPY),
        hangover: Math.max(pet.hangover, out ? C.BAD_HANGOVER : drunk >= C.DRUNK_AT ? C.HANGOVER : 0),
        ...(out && { sleep: 'nap', awakeUntil: 0 }),
      });
    }
    case 'feast':
      return pet.hunger > 97 ? refuse('TOO FULL') : accept({ hunger: clamp(pet.hunger + C.FEAST_HUNGER), happy: clamp(pet.happy + C.FEAST_HAPPY), tantrum: 0 });
    case 'coffee':
      if (pet.stage !== 'adult') return refuse('TOO YOUNG');
      if (pet.sick) return refuse('TOO SICK');
      return accept({
        caffeine: clamp(pet.caffeine + C.COFFEE),
        energy: clamp(pet.energy + C.COFFEE_ENERGY),
        happy: clamp(pet.happy + C.COFFEE_HAPPY),
        hangover: Math.max(0, pet.hangover - (isHungover(pet) ? C.COFFEE_CURES : 0)),
      });
    case 'sauna':
      if (pet.sick) return refuse('TOO SICK');
      if (pet.energy < 15) return refuse('TOO TIRED');
      return accept({ energy: clamp(pet.energy - C.SAUNA_ENERGY), tantrum: 0 });
    case 'water':
      return accept({ drunk: clamp(pet.drunk - C.WATER_SOBERS), hangover: Math.max(0, pet.hangover - C.WATER_CURES) });
    case 'play':
      if (pet.tantrum > 0) return refuse('TOO GRUMPY');
      if (pet.sick) return refuse('TOO SICK');
      if (pet.energy < 15) return refuse('TOO TIRED');
      if (pet.hunger < 10) return refuse('TOO HUNGRY');
      return accept({
        energy: clamp(pet.energy - C.PLAY_ENERGY * (pet.traits.includes('quick') ? C.QUICK_ENERGY : 1)),
        hunger: clamp(pet.hunger - C.PLAY_HUNGER),
      });
  }
}

/** Joy from a finished game. The cost was already paid by the 'play' action. */
export function rewardPlay(pet: Pet, won: boolean): Pet {
  if (!isAlive(pet)) return pet;
  // Not much fun with a headache.
  const joy = ((won ? C.WIN_HAPPY : C.LOSE_HAPPY) + (pet.traits.includes('lively') ? C.LIVELY_HAPPY : 0)) / (isHungover(pet) ? 2 : 1);
  return {
    ...pet,
    happy: clamp(pet.happy + joy),
    wins: pet.wins + (won ? 1 : 0),
  };
}

/** The better the sauna was, from 0 to 1, the better it does. The energy was already spent by the 'sauna' action. */
export function afterSauna(pet: Pet, comfort: number): Pet {
  if (!isAlive(pet)) return pet;
  return {
    ...pet,
    happy: clamp(pet.happy + comfort * C.SAUNA_HAPPY),
    hygiene: clamp(pet.hygiene + comfort * 100),
    hangover: isHungover(pet) ? Math.max(0, pet.hangover - Math.round(comfort * C.SAUNA_CURES)) : pet.hangover,
  };
}

/** Carries on from where the pet was left, as if the time since had never passed. */
export const resume = (pet: Pet, now: number): Pet =>
  ({ ...pet, lastTick: now, sleep: pet.sleep === 'night' ? 'awake' : pet.sleep, awakeUntil: now + C.STAY_UP_MINUTES * C.MINUTE });

/** Joy that comes from others, such as a relative's visit. */
export const cheer = (pet: Pet, joy: number): Pet => (isAlive(pet) ? { ...pet, happy: clamp(pet.happy + joy) } : pet);

// --- In a relative's care ------------------------------------------------

/** What changes from hour to hour. All that goes to a relative who looks after the pet, and all that comes back. */
export type Needs = Pick<Pet, 'hunger' | 'happy' | 'energy' | 'hygiene' | 'health' | 'poops' | 'poopIn' | 'sick' | 'sleep' | 'awakeUntil' | 'lastTick' | 'seed'>;

export const needsOf = ({ hunger, happy, energy, hygiene, health, poops, poopIn, sick, sleep, awakeUntil, lastTick, seed }: Pet): Needs =>
  ({ hunger, happy, energy, hygiene, health, poops, poopIn, sick, sleep, awakeUntil, lastTick, seed });

/** Like advance(), but the pet doesn't age, grow, throw tantrums or die. */
export function advanceInCare(pet: Pet, now: number, hourOf: HourOf = localHour): Pet {
  if (!isAlive(pet) || now - pet.lastTick < C.MINUTE) return pet;
  const p = { ...pet, tantrum: 0 };
  while (now - p.lastTick >= C.MINUTE) {
    p.lastTick += C.MINUTE;
    const lowest = Math.min(p.health, C.CARE_MIN_HEALTH);
    updateSleep(p, hourOf(p.lastTick));
    if (p.sleep === 'night') p.energy = clamp(p.energy + C.NIGHT_ENERGY / 60);
    else updateNeeds(p);
    p.health = Math.max(p.health, lowest);
  }
  return { ...p, careTotal: pet.careTotal, careMinutes: pet.careMinutes };
}
