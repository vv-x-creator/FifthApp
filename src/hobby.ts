import type { Pet } from './sim/pet';

/** What a pet may take up, according to what the player does with it. */
export const HOBBIES = ['music', 'football', 'painting', 'gardening', 'fishing'] as const;
export type Hobby = (typeof HOBBIES)[number];
export type Practice = Partial<Record<Hobby, number>>;

/** How much each thing done together teaches. What can only be done now and then teaches more at a time. */
const LESSONS: Record<string, [Hobby, number]> = {
  'play:left-right': ['music', 1], 'play:memory': ['music', 1], 'play:rhythm': ['music', 1],
  'play:catch': ['football', 1], 'play:jump': ['football', 1], 'play:stop-bar': ['football', 1], throw: ['football', 1], 'play:sledge': ['football', 1],
  'play:rps': ['painting', 1], 'play:bubbles': ['painting', 1], 'play:tower': ['painting', 1],
  'play:snake': ['gardening', 1], garden: ['gardening', 1], water: ['gardening', 3],
  'play:fishing': ['fishing', 1], sauna: ['fishing', 1],
};
/** Lessons needed to take something up, to be good at it, and to master it. */
const LEVELS = [6, 20, 45];
const ENOUGH = 999;

const isHobby = (value: unknown): value is Hobby => HOBBIES.includes(value as Hobby);
export const tidyHobby = (value: unknown): Hobby | null => (isHobby(value) ? value : null);
export function tidyPractice(value: unknown): Practice {
  const known = Object.entries(typeof value === 'object' && value !== null ? value : {});
  return Object.fromEntries(known.filter(([hobby, n]) => isHobby(hobby) && Number.isInteger(n) && n > 0 && n <= ENOUGH));
}

/** The pet learns a little from what was just done. */
export function practise(pet: Pet, deed: string): Pet {
  const lesson = LESSONS[deed];
  if (!lesson || pet.stage === 'egg' || pet.stage === 'dead') return pet;
  const [hobby, much] = lesson;
  return { ...pet, practice: { ...pet.practice, [hobby]: Math.min(ENOUGH, (pet.practice[hobby] ?? 0) + much) } };
}

/** The pet as it is after taking up a hobby or getting better at it, if it's time for that. A hobby is for life. */
export function nextSkill(pet: Pet): Pet | null {
  if (pet.stage === 'egg' || pet.stage === 'baby' || pet.stage === 'dead') return null;
  const lessons = (hobby: Hobby) => pet.practice[hobby] ?? 0;
  const hobby = pet.hobby ?? HOBBIES.reduce((most, other) => (lessons(other) > lessons(most) ? other : most));
  const skill = LEVELS.filter((level) => lessons(hobby) >= level).length;
  // One step at a time, so that each gets its moment.
  return skill > pet.skill ? { ...pet, hobby, skill: pet.skill + 1 } : null;
}
export const MAX_SKILL = LEVELS.length;
