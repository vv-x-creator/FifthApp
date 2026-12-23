import type { Stage } from '../sim/pet';
import { catchGame } from './catch';
import { jump } from './jump';
import { leftRight } from './left-right';
import { memory } from './memory';
import type { MiniGame } from './types';

/** To add a game: write one module and list it here. */
export const GAMES: MiniGame[] = [leftRight, catchGame, jump, memory];

const ORDER: Stage[] = ['egg', 'baby', 'child', 'teen', 'adult'];

export const isUnlocked = (game: MiniGame, stage: Stage) =>
  ORDER.indexOf(stage) >= ORDER.indexOf(game.unlocksAt);
