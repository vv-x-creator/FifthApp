import { drawPet } from '../display/pet-view';
import type { Screen } from '../display/screen';
import type { Button, GameContext, GameResult, GameSession, MiniGame } from './types';

const ROUNDS = 5;
const WINS_NEEDED = 3;
const REVEAL_MS = 1100;
const IDLE_MS = 10_000;

class LeftRight implements GameSession {
  result: GameResult | null = null;
  private round = 0;
  private wins = 0;
  private timer = 0;
  private guess: -1 | 0 | 1 = 0;
  private turn: -1 | 1 = 1;
  private revealing = false;

  constructor(private readonly ctx: GameContext) {}

  press(button: Button): void {
    if (this.revealing || this.result || button === 'B') return;
    this.reveal(button === 'A' ? -1 : 1);
  }

  tick(ms: number): void {
    if (this.result) return;
    this.timer += ms;
    if (!this.revealing) {
      if (this.timer >= IDLE_MS) this.reveal(0);
      return;
    }
    if (this.timer < REVEAL_MS) return;
    this.revealing = false;
    this.timer = 0;
    if (++this.round >= ROUNDS) this.result = { score: this.wins, won: this.wins >= WINS_NEEDED };
  }

  private reveal(guess: -1 | 0 | 1): void {
    this.guess = guess;
    this.turn = this.ctx.rng() < 0.5 ? -1 : 1;
    this.revealing = true;
    this.timer = 0;
    const right = guess === this.turn;
    if (right) this.wins++;
    this.ctx.beep(right ? 'good' : 'bad');
  }

  draw(s: Screen): void {
    s.text(`${this.wins} RIGHT`, 2, 16);
    s.text(`${Math.min(this.round + 1, ROUNDS)}/${ROUNDS}`, 83, 16);
    if (this.revealing) {
      const right = this.guess === this.turn;
      drawPet(s, this.ctx.pet, 48, 62, { mood: right ? 'happy' : 'sad', look: this.turn, scale: 2 });
      s.text(this.turn < 0 ? '<' : '>', this.turn < 0 ? 14 : 76, 42, 2);
      s.centered(right ? 'YES!' : this.guess ? 'NOPE' : 'TOO SLOW', 72);
    } else {
      const look = Math.floor(this.timer / 150) % 2 ? 1 : -1;
      drawPet(s, this.ctx.pet, 48, 62, { mood: 'neutral', look, scale: 2 });
      s.text('< A', 6, 72);
      s.text('C >', 79, 72);
      s.centered('WHICH?', 72);
    }
  }
}

export const leftRight: MiniGame = {
  id: 'left-right',
  title: 'LEFT/RIGHT',
  help: ['WHICH WAY WILL', 'YOUR PET TURN?', 'A: LEFT  C: RIGHT', '3 OF 5 WINS'],
  unlocksAt: 'baby',
  start: (ctx) => new LeftRight(ctx),
};
