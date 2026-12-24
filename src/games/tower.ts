import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import type { GameContext, GameResult, GameSession, MiniGame } from './types';

const FLOOR = 88;
const STOREY = 6;
/** Storeys that fit on the screen before it starts to climb. */
const VISIBLE = 9;
const FIRST_WIDTH = 44;
const GOAL = 8;
/** Close enough to count as exact, which costs nothing. */
const EXACT = 2;
/** Crossings before the block comes down by itself. */
const MAX_TRIPS = 5;

interface Block { x: number; width: number }

/** Drop each block on the last one. Whatever sticks out falls off. */
export class TowerSession implements GameSession {
  result: GameResult | null = null;
  readonly blocks: Block[] = [{ x: (WIDTH - FIRST_WIDTH) / 2, width: FIRST_WIDTH }];
  private travelled = 0;
  private exactFor = 0;
  private scrap: { x: number; width: number; age: number; level: number } | null = null;

  constructor(private readonly ctx: GameContext) {}

  get score(): number {
    return this.blocks.length - 1;
  }

  get top(): Block {
    return this.blocks.at(-1)!;
  }

  /** The left edge of the block on its way across. */
  get moving(): number {
    const room = WIDTH - this.top.width;
    const at = this.travelled % (room * 2);
    // They come from both sides in turns.
    const x = at < room ? at : room * 2 - at;
    return this.score % 2 ? room - x : x;
  }

  press(): void {
    if (this.result) return;
    const { top } = this;
    const x = this.moving;
    const off = x - top.x;
    const level = this.blocks.length;
    this.travelled = 0;
    if (Math.abs(off) <= EXACT) {
      this.blocks.push({ ...top });
      this.exactFor = 500;
      return this.ctx.beep('good');
    }
    const width = top.width - Math.abs(off);
    // A sliver too thin to see is as good as a miss.
    if (width < 2) {
      this.scrap = { x, width: top.width, age: 0, level };
      this.ctx.beep('bad');
      this.result = { score: this.score, won: this.score >= GOAL };
      return;
    }
    this.scrap = { x: off > 0 ? top.x + top.width : x, width: Math.abs(off), age: 0, level };
    this.blocks.push({ x: Math.max(x, top.x), width });
    this.ctx.beep('land');
  }

  tick(ms: number): void {
    if (this.scrap) this.scrap.age += ms;
    this.exactFor -= ms;
    if (this.result) return;
    this.travelled += (Math.min(120, 34 + this.score * 4) * ms) / 1000;
    if (this.travelled > (WIDTH - this.top.width) * MAX_TRIPS) this.press();
  }

  draw(s: Screen): void {
    const first = Math.max(0, this.blocks.length - VISIBLE);
    const y = (level: number) => FLOOR - (level - first + 1) * STOREY;
    if (!first) s.rect(0, FLOOR, WIDTH, 1);
    this.blocks.slice(first).forEach((block, i) => {
      const level = first + i;
      s.frame(block.x, y(level), block.width, STOREY + 1);
      // Every other storey has windows.
      if (level % 2) for (let x = block.x + 3; x < block.x + block.width - 3; x += 4) s.rect(x, y(level) + 2, 2, 3);
    });
    if (!this.result) s.frame(this.moving, y(this.blocks.length) - 5, this.top.width, STOREY);
    if (this.scrap && this.scrap.age < 700) {
      const { x, width, age, level } = this.scrap;
      s.rect(x, y(level) + (age / 90) ** 2, width, STOREY - 1);
    }
    if (this.exactFor > 0) for (let i = 0; i < 6; i++) s.rect(this.top.x + (i / 5) * this.top.width, y(this.score) - 4 - (500 - this.exactFor) / 60 - (i % 2) * 2, 1, 2);
    s.text(String(this.score), 2, 2, 2);
    if (this.blocks.length < 4) drawPet(s, this.ctx.pet, 84, FLOOR, { mood: this.exactFor > 0 ? 'happy' : this.result ? 'sad' : 'neutral', look: -1 });
  }
}

export const tower: MiniGame = { id: 'tower', unlocksAt: 'child', start: (ctx) => new TowerSession(ctx) };
