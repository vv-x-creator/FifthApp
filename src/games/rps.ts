import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { HANDS } from '../display/sprites';
import { t } from '../i18n';
import type { Button, GameContext, GameResult, GameSession, MiniGame } from './types';

const BUTTONS: Button[] = ['A', 'B', 'C']; // rock, paper, scissors: each beats the one before it
const GOAL = 3;
const REVEAL_MS = 1500;
const IDLE_MS = 10_000;
/** Rounds in a row that count as a win in the endless version. */
const GOOD_STREAK = 3;

export class RpsSession implements GameSession {
  result: GameResult | null = null;
  mine = 0;
  theirs = 0;
  /** What was shown this round; a player who didn't choose has null. */
  shown: { you: number | null; pet: number } | null = null;
  private timer = 0;

  constructor(private readonly ctx: GameContext, private readonly streak = false) {}

  press(button: Button): void {
    if (!this.shown && !this.result) this.reveal(BUTTONS.indexOf(button));
  }

  tick(ms: number): void {
    if (this.result) return;
    this.timer += ms;
    if (!this.shown) {
      if (this.timer >= IDLE_MS) this.reveal(null);
    } else if (this.timer >= REVEAL_MS) {
      const goal = this.streak ? GOOD_STREAK : GOAL;
      // A tie never ends a streak.
      if (this.streak ? this.theirs > 0 : this.mine >= goal || this.theirs >= goal) {
        this.result = { score: this.mine, won: this.mine >= goal };
        return;
      }
      this.shown = null;
      this.timer = 0;
    }
  }

  /** 1 if you won the round shown, -1 if the pet did, 0 for a tie. */
  private get outcome(): number {
    const { you, pet } = this.shown!;
    if (you === null) return -1;
    return [0, 1, -1][(you - pet + 3) % 3]!;
  }

  private reveal(you: number | null): void {
    this.shown = { you, pet: Math.floor(this.ctx.rng() * 3) };
    this.timer = 0;
    if (this.outcome > 0) this.mine++;
    if (this.outcome < 0) this.theirs++;
    this.ctx.beep(this.outcome > 0 ? 'good' : this.outcome < 0 ? 'bad' : 'click');
  }

  draw(s: Screen): void {
    const words = t().play;
    const right = `${this.ctx.pet.name || words.pet} ${this.theirs}`;
    if (this.streak) s.text(`${words.streak} ${this.mine}`, 2, 4); // beside the pet, which may wear a hat
    else s.text(`${words.you} ${this.mine}`, 2, 4);
    if (!this.streak) s.text(right, WIDTH - 1 - right.length * 4, 4);
    if (!this.shown) {
      drawPet(s, this.ctx.pet, 48, 42, { mood: 'neutral', look: Math.floor(this.timer / 400) % 2 ? 1 : -1, scale: 2 });
      BUTTONS.forEach((button, i) => {
        const x = 8 + i * 29;
        s.frame(x, 56, 22, 20);
        s.sprite(HANDS[i]!, x + 4, 59);
        s.text(button, x + 10, 79);
      });
      s.centered(words.choose, 47);
      return;
    }
    const { you, pet } = this.shown;
    if (you === null) s.text('?', 18, 18, 4);
    else s.sprite(HANDS[you]!, 10, 15, 2);
    s.sprite(HANDS[pet]!, 58, 15, 2);
    const { outcome } = this;
    s.centered(you === null ? words.slow : outcome > 0 ? words.roundWon : outcome < 0 ? words.roundLost : words.tie, 87);
    drawPet(s, this.ctx.pet, 48, 82, { mood: outcome < 0 ? 'happy' : outcome > 0 ? 'sad' : 'neutral', scale: 2 });
  }
}

export const rps: MiniGame = {
  id: 'rps',
  unlocksAt: 'baby',
  start: (ctx) => new RpsSession(ctx),
  streak: { id: 'rps-streak', start: (ctx) => new RpsSession(ctx, true) },
};
