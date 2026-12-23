import { drawPet } from '../display/pet-view';
import type { Screen } from '../display/screen';
import { t } from '../i18n';
import type { Button, GameContext, GameResult, GameSession, MiniGame } from './types';

const ROUNDS = 5;
const WINS_NEEDED = 3;
const REVEAL_MS = 1100;
const IDLE_MS = 10_000;
/** Rounds in a row that count as a win in the endless version. */
const GOOD_STREAK = 3;

class LeftRight implements GameSession {
  result: GameResult | null = null;
  private round = 0;
  private wins = 0;
  private timer = 0;
  private guess: -1 | 0 | 1 = 0;
  private turn: -1 | 1 = 1;
  private revealing = false;

  constructor(private readonly ctx: GameContext, private readonly streak = false) {}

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
    if (this.streak && this.guess !== this.turn) {
      this.result = { score: this.wins, won: this.wins >= GOOD_STREAK };
      return;
    }
    this.revealing = false;
    this.timer = 0;
    if (this.streak) return;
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
    if (this.streak) s.centered(`${t().play.streak} ${this.wins}`, 8);
    else s.text(`${this.wins} ${t().play.right}`, 2, 16);
    if (!this.streak) s.text(`${Math.min(this.round + 1, ROUNDS)}/${ROUNDS}`, 83, 16);
    if (this.revealing) {
      const right = this.guess === this.turn;
      drawPet(s, this.ctx.pet, 48, 62, { mood: right ? 'happy' : 'sad', look: this.turn, scale: 2 });
      s.text(this.turn < 0 ? '<' : '>', this.turn < 0 ? 14 : 76, 42, 2);
      s.centered(right ? t().play.yes : this.guess ? t().play.nope : t().play.slow, 72);
    } else {
      const look = Math.floor(this.timer / 150) % 2 ? 1 : -1;
      drawPet(s, this.ctx.pet, 48, 62, { mood: 'neutral', look, scale: 2 });
      s.text('< A', 6, 72);
      s.text('C >', 79, 72);
      s.centered(t().play.which, 72);
    }
  }
}

export const leftRight: MiniGame = {
  id: 'left-right',
  unlocksAt: 'baby',
  start: (ctx) => new LeftRight(ctx),
  streak: { id: 'left-right-streak', start: (ctx) => new LeftRight(ctx, true) },
};
