/** All balance numbers live here. Rates are points per waking hour on a 0-100 scale. */
export const MINUTE = 60_000;
export const HOUR = 60;
export const DAY = 24 * HOUR;

/** Pet age in minutes (counted from hatching) at which each stage begins. */
export const EGG_MINUTES = 5;
export const CHILD_AT = 2 * HOUR;
export const TEEN_AT = 2 * DAY;
export const ADULT_AT = 4 * DAY;

/** Each pet grows up to this much faster or slower, so nobody knows the exact time. */
export const PACE_SPREAD = 0.1;

/** Life lasts 7 days, plus up to 3 more for good care. */
export const LIFESPAN_MIN = 7 * DAY;
export const LIFESPAN_BONUS = 3 * DAY;

/** Local hours during which the pet sleeps and its needs pause. */
export const NIGHT_START = 22;
export const NIGHT_END = 8;
/** How long a pet stays up after being woken at night, or after hatching at night. */
export const STAY_UP_MINUTES = 30;

export const DECAY = {
  baby: { hunger: 20, happy: 15, energy: 8 },
  child: { hunger: 12, happy: 10, energy: 6 },
  teen: { hunger: 10, happy: 8, energy: 6 },
  adult: { hunger: 8, happy: 7, energy: 5 },
} as const;
export const HYGIENE_DECAY = 3;
export const HYGIENE_DECAY_PER_POOP = 6;
export const NAP_DECAY_FACTOR = 0.5;
export const NAP_ENERGY = 35;
export const NIGHT_ENERGY = 15;

export const MAX_POOPS = 4;
export const POOP_MINUTES_MIN = 150;
export const POOP_MINUTES_SPREAD = 150;

/** Health lost per waking hour for each problem, and regained when there are none. */
export const HARM = { starving: 1, sick: 1, filthy: 0.375, miserable: 0.375 };
export const HEALTH_RECOVERY = 5;

/** Chance per waking hour of falling sick. */
export const SICK_BASE = 0.004;
export const SICK_DIRTY = 0.06;
export const SICK_STARVING = 0.03;

/** Average care (0-100) needed for each adult form. */
export const GOOD_CARE = 65;
export const OK_CARE = 40;
/** Minigame wins and snacks before adulthood that lead to the two special forms. */
export const SPORTY_WINS = 15;
export const ROUND_SNACKS = 15;

/** Tantrums: chance per waking hour, how long one lasts, and what each response teaches. */
export const TANTRUM_CHANCE = 0.3;
export const TANTRUM_MINUTES = 180;
export const SCOLD_LESSON = 20;
export const SPOIL_PENALTY = 10;
/** Scolding a pet that did nothing wrong. */
export const UNFAIR_SCOLD_HAPPY = 15;
/** Manners (0-100) needed for the well-behaved forms. */
export const GOOD_MANNERS = 40;

export const PLAY_ENERGY = 10;
export const PLAY_HUNGER = 6;
export const WIN_HAPPY = 22;
export const LOSE_HAPPY = 8;
/** Joy from a relative's visit or gift. Nothing a relative does can harm a pet or change what it becomes. */
export const VISIT_HAPPY = 10;
export const GIFT_HAPPY = 10;
export const CHALLENGE_HAPPY = 30;
/** For looking after a relative's pet. */
export const THANKS_HAPPY = 20;
/** Health never drops below this while a relative looks after the pet. */
export const CARE_MIN_HEALTH = 30;

/** Adult mode. A drink adds this much, and it wears off at this rate an hour. */
export const DRINK = 30;
export const SOBERING = 20;
export const TIPSY_AT = 10;
export const DRUNK_AT = 45;
export const OUT_AT = 80;
export const DRINK_HAPPY = 15;
/** Minutes awake that a hangover lasts, after being drunk and after passing out. */
export const HANGOVER = 3 * HOUR;
export const BAD_HANGOVER = 6 * HOUR;
/** Water sobers up a little, and shortens a hangover by this many minutes. A meal does too. */
export const WATER_SOBERS = 10;
export const WATER_CURES = 75;
export const MEAL_CURES = 60;
/** The first piece of chocolate is safe. Each one still in the belly adds this chance of falling sick. */
export const CHOCOLATE_RISK = 0.25;
export const CHOCOLATE_HAPPY = 20;
export const CHOCOLATE_HOURS = 8;
/** An upset stomach passes by itself in this many minutes, and does no lasting harm. */
export const UPSET = 12 * HOUR;

/** A perfect sauna gives this much joy, and shortens a hangover by this many minutes. */
export const SAUNA_HAPPY = 25;
export const SAUNA_CURES = 90;
export const SAUNA_ENERGY = 10;
/** A drunk pet sends a message each time it has sobered up to one of these. */
export const TEXTS_AT = [75, 50, 25, 12];

/** Food of the season, for everyone. */
export const FEAST_HUNGER = 15;
export const FEAST_HAPPY = 12;
/** A cup of coffee, how fast it wears off per hour, and when it has been too much. */
export const COFFEE = 30;
export const COFFEE_FADES = 12;
export const JITTERY_AT = 80;
export const COFFEE_ENERGY = 15;
export const COFFEE_HAPPY = 3;
export const COFFEE_CURES = 30;
/** When a pet starts to wonder whether this is all there is. */
export const CRISIS_AT = 6 * DAY;
export const CRISIS_HAPPY = 40;

/** What a won game earns, unless the game says otherwise, and the joy of a first visit to the garden each day. */
export const WIN_COINS = 3;
export const LOSS_COINS = 1;
export const GARDEN_HAPPY = 10;

/** Coming home from a trip. */
export const TRIP_HAPPY = 15;
/** For winning the family's tournament, and for taking part. */
export const CUP_COINS = 30;
export const CUP_PART_COINS = 10;
/** For the winner of a contest between two relatives. */
export const DUEL_COINS = 5;

/** Rare events: the chance of one per day, and what it brings. */
export const SURPRISE_CHANCE = 0.35;
export const SURPRISE_COINS = 6;
export const SURPRISE_HAPPY = 12;
/** The birthday, in days, and its presents. */
export const BIRTHDAY = 7;
export const BIRTHDAY_COINS = 15;
export const BIRTHDAY_HAPPY = 25;

/** What an inherited trait does. Small enough that a pet without one misses nothing. */
export const KIND_TANTRUMS = 0.5;
export const TOUGH_SICKNESS = 0.5;
export const BRAVE_HARM = 0.75;
export const QUICK_ENERGY = 0.5;
export const CUDDLY_JOY = 0.85;
export const LIVELY_HAPPY = 4;

/** For two pets that have become friends, and for something the family built together. */
/** Joy from a lesson in a trick. */
export const LESSON_HAPPY = 5;
export const FRIEND_HAPPY = 25;
export const BUILT_HAPPY = 25;
export const BUILT_COINS = 15;

/** For the week's best drawing. */
/** For the family's vegetables: a small crop, a good one and a great one. */
export const CROP_COINS = [10, 25, 50];
/** Joy from each Easter egg, and what the golden one is worth. */
export const EGG_HAPPY = 3;
export const GOLDEN_COINS = 30;
/** For the day's first circus show. */
export const CIRCUS_COINS = 5;
export const CONTEST_COINS = 20;
/** For the player's own birthday, once a year. */
export const WISH_COINS = 30;
export const WISH_HAPPY = 30;
