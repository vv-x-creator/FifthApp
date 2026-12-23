import type { Stage } from '../sim/pet';
import { catchGame } from './catch';
import { jump } from './jump';
import { leftRight } from './left-right';
import { memory } from './memory';
import { rps } from './rps';
import { stopBar } from './stop-bar';
import type { MiniGame } from './types';

/** To add a game: write one module, list it here, and add its title and help to i18n.ts. */
export const GAMES: MiniGame[] = [leftRight, rps, stopBar, catchGame, jump, memory];

const ORDER: Stage[] = ['egg', 'baby', 'child', 'teen', 'adult'];

export const isUnlocked = (game: MiniGame, stage: Stage) =>
  ORDER.indexOf(stage) >= ORDER.indexOf(game.unlocksAt);
