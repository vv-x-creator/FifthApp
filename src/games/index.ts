import type { BoardId } from '../family/protocol';
import { t, type GameId } from '../i18n';
import type { Stage } from '../sim/pet';
import { bubbles } from './bubbles';
import { catchGame } from './catch';
import { fishing } from './fishing';
import { jump } from './jump';
import { leftRight } from './left-right';
import { memory } from './memory';
import { rhythm } from './rhythm';
import { rps } from './rps';
import { sledge } from './sledge';
import { snake } from './snake';
import { stopBar } from './stop-bar';
import { tower } from './tower';
import type { MiniGame } from './types';

/** To add a game: write one module, list it here, and add its title and help to i18n.ts. */
export const GAMES: MiniGame[] = [leftRight, rps, stopBar, catchGame, jump, memory, bubbles, tower, fishing, snake, sledge, rhythm];

const ORDER: Stage[] = ['egg', 'baby', 'child', 'teen', 'adult'];

export const isUnlocked = (game: MiniGame, stage: Stage) =>
  ORDER.indexOf(stage) >= ORDER.indexOf(game.unlocksAt);

/** The name of a score list: the game's own, or its endless version's. */
export function boardTitle(id: GameId | BoardId): string {
  const { games, play } = t();
  const endless = GAMES.find((game) => game.streak?.id === id);
  return endless ? `${games[endless.id].title} ${play.streak}` : games[id as GameId].title;
}
