import type { Beep } from '../app/sound';
import type { Screen } from '../display/screen';
import type { BoardId } from '../family/protocol';
import type { FishKind } from '../book';
import type { GameId } from '../i18n';
import type { Pet, Stage } from '../sim/pet';
import type { Rng } from '../sim/rng';

export type Button = 'A' | 'B' | 'C';

export interface GameContext {
  rng: Rng;
  beep: Beep;
  pet: Pet;
  /** The date, for what depends on the season. */
  now?: number;
  /** Puts a fish in the collection. True if it's the first of its kind. */
  caught?(fish: FishKind): boolean;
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
  /** Its title and instructions are in i18n.ts under this id. */
  id: GameId;
  unlocksAt: Exclude<Stage, 'egg' | 'dead'>;
  start(context: GameContext): GameSession;
  /** Coins for a win, if not the usual. */
  pays?: number;
  /** An endless version that lasts until the first loss. Its score is kept apart. */
  streak?: { id: BoardId; start(context: GameContext): GameSession };
}
