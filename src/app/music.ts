import type { SeasonId } from './seasons';

/** Melodies, one voice each. A note is its name and how many beats it lasts, and - is a rest. */
interface Tune { beat: number; notes: string; /** Silence before it starts over, in seconds. */ rest: number }

const JINGLE = 'E5/1 E5/1 E5/2 E5/1 E5/1 E5/2 E5/1 G5/1 C5/1.5 D5/.5 E5/4';
export const TUNES = {
  // At home it's heard only now and then.
  home: { beat: 230, rest: 40, notes: 'G4/1 C5/1 E5/1 G5/2 E5/1 F5/1 D5/1 B4/1 G4/3 A4/1 C5/1 E5/1 D5/2 B4/1 C5/3 -/1 G4/1 C5/1 E5/1 A5/2 G5/1 F5/1 E5/1 D5/1 E5/3 D5/1 E5/1 F5/1 E5/1 D5/1 B4/1 C5/4' },
  game: { beat: 150, rest: 0, notes: 'C5/1 E5/1 G5/1 E5/1 A5/1 G5/1 E5/2 D5/1 F5/1 A5/1 F5/1 G5/1 F5/1 D5/2 C5/1 E5/1 G5/1 C6/1 B5/1 G5/1 A5/2 F5/1 A5/1 G5/1 E5/1 D5/1 B4/1 C5/2 A4/1 C5/1 E5/1 C5/1 F5/1 E5/1 C5/2 G4/1 B4/1 D5/1 B4/1 E5/1 D5/1 B4/2 A4/1 C5/1 F5/1 A5/1 G5/1 E5/1 C5/2 D5/1 E5/1 D5/1 B4/1 C5/2 -/2' },
  yard: { beat: 210, rest: 12, notes: 'E5/1 G5/1 E5/1 C5/1 D5/1 E5/1 D5/2 G4/1 A4/1 C5/1 D5/1 E5/2 C5/2 E5/1 G5/1 A5/1 G5/1 E5/1 D5/1 C5/2 A4/1 C5/1 D5/1 B4/1 C5/4' },
  trip: { beat: 200, rest: 15, notes: 'C5/1 G4/1 C5/1 E5/3 D5/1 C5/1 D5/1 G4/3 A4/1 C5/1 F5/1 E5/3 D5/1 E5/1 D5/1 C5/3 G5/1 E5/1 G5/1 A5/3 G5/1 E5/1 C5/1 D5/3 F5/1 E5/1 D5/1 C5/1 B4/1 D5/1 C5/3' },
  feast: { beat: 170, rest: 25, notes: 'G4/1 C5/1 C5/1 D5/1 E5/1 C5/1 E5/1 G5/1 F5/1 D5/1 D5/1 F5/1 E5/2 C5/1 G4/1 C5/1 C5/1 D5/1 E5/1 G5/1 E5/1 C5/1 A4/1 D5/1 F5/1 E5/1 D5/1 C5/3 -/1' },
  // Traditional ones, and Beethoven's.
  christmas: { beat: 220, rest: 30, notes: `${JINGLE} F5/1 F5/1 F5/1.5 F5/.5 F5/1 E5/1 E5/1 E5/.5 E5/.5 E5/1 D5/1 D5/1 E5/1 D5/2 G5/2 ${JINGLE} F5/1 F5/1 F5/1.5 F5/.5 F5/1 E5/1 E5/1 E5/.5 E5/.5 G5/1 G5/1 F5/1 D5/1 C5/4` },
  joy: { beat: 300, rest: 30, notes: 'E5/1 E5/1 F5/1 G5/1 G5/1 F5/1 E5/1 D5/1 C5/1 C5/1 D5/1 E5/1 E5/1.5 D5/.5 D5/2 E5/1 E5/1 F5/1 G5/1 G5/1 F5/1 E5/1 D5/1 C5/1 C5/1 D5/1 E5/1 D5/1.5 C5/.5 C5/2' },
} satisfies Record<string, Tune>;
export type TuneName = keyof typeof TUNES;

/** What suits the day at home. */
export function tuneOfDay(season: SeasonId | null, christmas: boolean): TuneName {
  if (season === 'newyear' || season === 'independence') return 'joy';
  return season ? 'feast' : christmas ? 'christmas' : 'home';
}

const STEPS: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
/** Each note as its pitch, 0 for a rest, and its length in milliseconds. */
export function scoreOf(name: TuneName): [frequency: number, ms: number][] {
  const { beat, notes } = TUNES[name];
  return notes.split(' ').map((note) => {
    const [pitch, length] = note.split('/') as [string, string];
    const frequency = pitch === '-' ? 0 : 440 * 2 ** ((STEPS[pitch[0]!]! + (Number(pitch[1]) - 4) * 12) / 12);
    return [Math.round(frequency * 10) / 10, Number(length) * beat];
  });
}
