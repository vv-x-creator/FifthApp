import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { HEART } from '../display/sprites';
import type { Button, GameContext, GameResult, GameSession, MiniGame } from './types';

const LANES = [38, 58, 78] as const;
const BUTTONS: readonly Button[] = ['A', 'B', 'C'];
const TONES = ['toneA', 'toneB', 'toneC'] as const;
const LINE = 80;
const TOP = 12;
const LIVES = 4;
const GOAL = 25;
/** Milliseconds from the top to the line. */
const FALL = 1700;
/** How far from the line, in milliseconds, still counts. */
export const NEAR = 170;

export interface Beat { lane: number; due: number }

/** Notes fall in three lanes. Each is played with its own button, just as it reaches the line. */
export class RhythmSession implements GameSession {
  result: GameResult | null = null;
  score = 0;
  lives = LIVES;
  time = 0;
  beats: Beat[] = [];
  private nextDue = 2200;
  private flash: { lane: number; good: boolean; ms: number } | null = null;
  private lane = 1;

  constructor(private readonly ctx: GameContext) {}

  /** The time between notes, which gets shorter bar by bar. */
  get gap(): number {
    return Math.max(330, 760 - Math.floor(this.score / 8) * 60);
  }

  private miss(lane: number): void {
    this.lives--;
    this.flash = { lane, good: false, ms: 260 };
    this.ctx.beep('bad');
    if (this.lives <= 0) this.result = { score: this.score, won: this.score >= GOAL };
  }

  press(button: Button): void {
    if (this.result || this.time < 600) return;
    const lane = BUTTONS.indexOf(button);
    const beat = this.beats.find((b) => b.lane === lane && Math.abs(b.due - this.time) <= NEAR);
    // Playing out of turn is a mistake too, so pressing everything won't do.
    if (!beat) return this.miss(lane);
    this.beats = this.beats.filter((b) => b !== beat);
    this.score++;
    this.flash = { lane, good: true, ms: 200 };
    this.ctx.beep(TONES[lane]!);
  }

  tick(ms: number): void {
    if (this.result) return;
    this.time += ms;
    if (this.flash && (this.flash.ms -= ms) <= 0) this.flash = null;
    while (this.nextDue - FALL <= this.time) {
      // Now and then the same note again, but mostly another.
      if (this.ctx.rng() > 0.25) this.lane = (this.lane + (this.ctx.rng() < 0.5 ? 1 : 2)) % 3;
      this.beats.push({ lane: this.lane, due: this.nextDue });
      // Once it's going well, every now and then a quick one.
      this.nextDue += this.score >= 10 && this.ctx.rng() < 0.2 ? Math.max(270, this.gap / 2) : this.gap;
    }
    const late = this.beats.find((b) => b.due < this.time - NEAR);
    if (late) {
      this.beats = this.beats.filter((b) => b !== late);
      this.miss(late.lane);
    }
  }

  draw(s: Screen): void {
    const { time, flash } = this;
    LANES.forEach((x, lane) => {
      for (let y = TOP; y < LINE - 5; y += 4) s.set(x, y);
      s.frame(x - 7, LINE - 4, 15, 9);
      s.text(BUTTONS[lane]!, x - 1, 89);
      if (flash?.lane === lane) {
        if (flash.good) s.rect(x - 6, LINE - 3, 13, 7);
        else for (let i = -3; i <= 3; i++) { s.set(x + i, LINE + i); s.set(x + i, LINE - i); }
      }
    });
    for (const { lane, due } of this.beats) {
      const y = LINE - ((due - time) / FALL) * (LINE - TOP);
      const x = LANES[lane]!;
      s.rect(x - 4, y - 1, 9, 3);
      s.rect(x - 3, y - 2, 7, 5);
    }
    s.rect(0, 0, WIDTH, 11, false);
    s.text(String(this.score), 2, 2, 2);
    for (let i = 0; i < this.lives; i++) s.sprite(HEART, 89 - i * 7, 2);
    // It dances as long as the music goes on.
    const hop = flash && !flash.good ? 0 : Math.abs(Math.sin((time / this.gap) * Math.PI)) * 5;
    s.rect(0, 82, 27, 1);
    drawPet(s, this.ctx.pet, 14, 82 - hop, { mood: flash && !flash.good ? 'sad' : 'happy', look: Math.floor(time / this.gap) % 2 ? 1 : -1 });
  }
}

export const rhythm: MiniGame = { id: 'rhythm', unlocksAt: 'teen', start: (ctx) => new RhythmSession(ctx) };
