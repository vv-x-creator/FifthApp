import { newEgg, type Pet } from '../sim/pet';

export interface Save {
  version: 1;
  pet: Pet;
  generation: number;
  /** Best score per game id. Outlives any single pet. */
  highScores: Record<string, number>;
  muted: boolean;
}

/** The parts of localStorage we use, so tests can pass a fake. */
export type Store = Pick<Storage, 'getItem' | 'setItem'>;

const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

export function newSave(now: number): Save {
  return { version: 1, pet: newEgg(now, randomSeed()), generation: 1, highScores: {}, muted: false };
}

/** Starts the next pet, keeping scores and settings. */
export function nextGeneration(save: Save, now: number): Save {
  return { ...save, pet: newEgg(now, randomSeed()), generation: save.generation + 1 };
}

const STAGES = ['egg', 'baby', 'child', 'teen', 'adult', 'dead'];

/** Checks every field against a fresh pet, so a damaged save can't crash the game later. */
function isPet(value: unknown): value is Pet {
  if (typeof value !== 'object' || value === null) return false;
  const pet = value as Record<string, unknown>;
  for (const [key, sample] of Object.entries(newEgg(0, 0))) {
    if (sample !== null && typeof pet[key] !== typeof sample) return false;
    if (typeof sample === 'number' && !Number.isFinite(pet[key])) return false;
  }
  return STAGES.includes(pet.stage as string)
    && ['awake', 'nap', 'night'].includes(pet.sleep as string)
    && [null, 'good', 'ok', 'bad'].includes(pet.form as string | null);
}

export function parseSave(text: string | null): Save | null {
  if (!text) return null;
  try {
    const data = JSON.parse(text) as Partial<Save> | null;
    if (!data || data.version !== 1 || !isPet(data.pet)) return null;
    const scores = Object.entries(data.highScores ?? {}).filter(([, n]) => Number.isFinite(n));
    return {
      version: 1,
      pet: data.pet,
      generation: Number.isFinite(data.generation) ? data.generation! : 1,
      highScores: Object.fromEntries(scores),
      muted: data.muted === true,
    };
  } catch {
    return null;
  }
}

export function loadSave(store: Store, key: string, now: number): Save {
  try {
    const text = store.getItem(key);
    const save = parseSave(text);
    if (save) return save;
    // Unreadable: start over, but keep the old text in case it can be rescued.
    if (text) store.setItem(`${key}-damaged`, text);
  } catch {
    // Storage blocked: play without saving.
  }
  return newSave(now);
}

export function writeSave(store: Store, key: string, save: Save): void {
  try {
    store.setItem(key, JSON.stringify(save));
  } catch {
    // Storage full or blocked: keep playing.
  }
}
