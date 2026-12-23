import { drawPet } from '../display/pet-view';
import type { Screen } from '../display/screen';
import type { Button, GameContext, GameResult, GameSession, MiniGame } from './types';

const BUTTONS: Button[] = ['A', 'B', 'C'];
const TONES = { A: 'toneA', B: 'toneB', C: 'toneC' } as const;
const GOAL = 5;
const LEAD_IN_MS = 700;
const IDLE_MS = 6000;
const FLASH_MS = 220;

export class MemorySession implements GameSession {
  result: GameResult | null = null;
  sequence: Button[] = [];
  phase: 'show' | 'repeat' = 'show';
  private step = 0;
  private timer = -LEAD_IN_MS;
  private lit: Button | null = null;
  private litFor = 0;

  constructor(private readonly ctx: GameContext) {
    this.extend();
  }

  press(button: Button): void {
    if (this.phase !== 'repeat' || this.result) return;
    if (button !== this.sequence[this.step]) return this.end();
    this.light(button, FLASH_MS);
    this.timer = 0;
    if (++this.step === this.sequence.length) {
      this.extend();
      this.phase = 'show';
      this.step = 0;
      this.timer = -LEAD_IN_MS;
    }
  }

  tick(ms: number): void {
    if (this.result) return;
    this.timer += ms;
    this.litFor -= ms;
    if (this.litFor <= 0) this.lit = null;

    if (this.phase === 'repeat') {
      if (this.timer >= IDLE_MS) this.end();
      return;
    }
    const pace = Math.max(320, 620 - this.sequence.length * 25);
    if (this.timer < 0) return;
    if (this.step < this.sequence.length) {
      this.light(this.sequence[this.step++]!, pace * 0.65);
      this.timer = -pace;
    } else {
      this.phase = 'repeat';
      this.step = 0;
      this.timer = 0;
    }
  }

  private extend(): void {
    this.sequence.push(BUTTONS[Math.floor(this.ctx.rng() * 3)]!);
  }

  private light(button: Button, ms: number): void {
    this.lit = button;
    this.litFor = ms;
    this.ctx.beep(TONES[button]);
  }

  private end(): void {
    const score = this.sequence.length - 1;
    this.result = { score, won: score >= GOAL };
    this.ctx.beep('bad');
  }

  draw(s: Screen): void {
    s.text(String(this.sequence.length - 1), 2, 16);
    s.centered(this.phase === 'show' ? 'WATCH' : 'YOUR TURN', 16);
    drawPet(s, this.ctx.pet, 48, 46, { mood: this.phase === 'show' ? 'neutral' : 'happy' });
    BUTTONS.forEach((button, i) => {
      const x = 9 + i * 28;
      s.frame(x, 54, 22, 22);
      s.text(button, x + 8, 60, 2);
      if (this.lit === button) s.invert(x + 1, 55, 20, 20);
    });
  }
}

export const memory: MiniGame = {
  id: 'memory',
  title: 'MEMORY',
  help: ['REPEAT THE BEEPS', 'IN ORDER', 'USE A, B AND C', '5 WINS'],
  unlocksAt: 'teen',
  start: (ctx) => new MemorySession(ctx),
};
