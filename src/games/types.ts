import type { Beep } from '../app/sound';
import type { Screen } from '../display/screen';
import type { Pet, Stage } from '../sim/pet';
import type { Rng } from '../sim/rng';

export type Button = 'A' | 'B' | 'C';

export interface GameContext {
  rng: Rng;
  beep: Beep;
  pet: Pet;
}

export interface GameResult {
  score: number;
  won: boolean;
}

/** One round of play. Every game must end by itself, even if nobody touches it. */
export interface GameSession {
  press(button: Button): void;
  tick(ms: number): void;
  draw(screen: Screen): void;
  /** Null until the game is over. */
  readonly result: GameResult | null;
}

export interface MiniGame {
  id: string;
  title: string;
  /** Up to four lines of at most 23 characters. */
  help: string[];
  unlocksAt: Exclude<Stage, 'egg' | 'dead'>;
  start(context: GameContext): GameSession;
}
