import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { HEART } from '../display/sprites';
import type { Button, GameContext, GameResult, GameSession, MiniGame } from './types';

const LANES: readonly Button[] = ['A', 'B', 'C'];
const laneX = (lane: number) => 18 + lane * 30;
const START_Y = 74;
/** Bubbles are popped as they float through the rings here. */
export const RING_Y = 28;
const REACH = 9;
const TOP = 12;
const LIVES = 3;
const GOAL = 12;

export interface Bubble { lane: number; y: number; spiky: boolean }

/** Pop the bubbles in the rings, but leave the spiky balls alone. */
export class BubblesSession implements GameSession {
  result: GameResult | null = null;
  score = 0;
  lives = LIVES;
  bubbles: Bubble[] = [];
  private spawnIn = 300;
  private spikes = 0;
  /** Where something just burst, and for how long that still shows. */
  private pop = { lane: 0, ms: 0, hurt: false };
  private time = 0;

  constructor(private readonly ctx: GameContext) {}

  press(button: Button): void {
    if (this.result) return;
    const lane = LANES.indexOf(button);
    const hit = this.bubbles.filter((b) => b.lane === lane && Math.abs(b.y - RING_Y) <= REACH).sort((a, b) => a.y - b.y)[0];
    if (!hit) return;
    this.bubbles = this.bubbles.filter((b) => b !== hit);
    this.pop = { lane, ms: 260, hurt: hit.spiky };
    if (hit.spiky) return this.lose();
    this.score++;
    this.ctx.beep('click');
  }

  private lose(): void {
    this.lives--;
    this.ctx.beep('bad');
    if (this.lives <= 0) this.result = { score: this.score, won: this.score >= GOAL };
  }

  tick(ms: number): void {
    if (this.result) return;
    this.time += ms;
    this.pop.ms -= ms;
    const level = Math.min(this.score, 50);
    this.spawnIn -= ms;
    if (this.spawnIn <= 0) {
      // Never more than two spiky ones in a row, so an idle player still loses.
      const spiky = this.spikes < 2 && this.ctx.rng() < 0.28;
      this.spikes = spiky ? this.spikes + 1 : 0;
      this.bubbles.push({ lane: Math.floor(this.ctx.rng() * 3), y: START_Y, spiky });
      this.spawnIn = Math.max(420, 1150 - level * 17);
    }
    for (const bubble of this.bubbles) bubble.y -= ((24 + level * 0.9) * ms) / 1000;
    const gone = this.bubbles.filter((b) => b.y < TOP);
    this.bubbles = this.bubbles.filter((b) => b.y >= TOP);
    for (const bubble of gone) if (!bubble.spiky && !this.result) this.lose();
  }

  draw(s: Screen): void {
    s.text(String(this.score), 2, 2);
    for (let i = 0; i < this.lives; i++) s.sprite(HEART, 89 - i * 7, 2);
    LANES.forEach((name, lane) => {
      const x = laneX(lane);
      for (let i = 0; i < 24; i++) if (i % 3) s.set(x + Math.cos((i / 24) * Math.PI * 2) * 9, RING_Y + Math.sin((i / 24) * Math.PI * 2) * 9);
      s.text(name, x - 1, 88);
    });
    for (const { lane, y, spiky } of this.bubbles) {
      const x = laneX(lane) + Math.sin(this.time / 300 + y / 9) * 1.5;
      for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
        const far = Math.hypot(dx, dy);
        if (spiky ? far < 4.5 || (far < 6.5 && (dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy))) : far > 4.5 && far < 5.6) s.set(x + dx, y + dy);
      }
      if (!spiky) s.rect(x - 2, y - 3, 2, 1);
    }
    if (this.pop.ms > 0) {
      const reach = 6 + (260 - this.pop.ms) / 40;
      for (let i = 0; i < 8; i++) s.rect(laneX(this.pop.lane) + Math.cos((i / 8) * Math.PI * 2) * reach, RING_Y + Math.sin((i / 8) * Math.PI * 2) * reach, 2, 2);
    }
    s.rect(0, 85, WIDTH, 1);
    drawPet(s, this.ctx.pet, 33, 85, { mood: this.pop.ms > 0 ? (this.pop.hurt ? 'sad' : 'happy') : 'eating', look: 1 });
  }
}

export const bubbles: MiniGame = { id: 'bubbles', unlocksAt: 'baby', start: (ctx) => new BubblesSession(ctx) };
