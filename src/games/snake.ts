import { drawPet } from '../display/pet-view';
import type { Screen } from '../display/screen';
import type { Button, GameContext, GameResult, GameSession, MiniGame } from './types';

export const COLUMNS = 15;
export const ROWS = 12;
const CELL = 6;
const LEFT = 3;
const TOP = 19;
const GOAL = 10;
/** Right, down, left, up: turning right is one step on, turning left one back. */
const WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
export type Cell = readonly [x: number, y: number];
const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];

/** The pet crawls after apples, and gets longer with every one. Walls and its own tail end the game. */
export class SnakeSession implements GameSession {
  result: GameResult | null = null;
  score = 0;
  /** Head first. */
  body: Cell[] = [[4, 6], [3, 6], [2, 6]];
  way = 0;
  apple: Cell;
  private turns: number[] = [];
  private left = 900;
  private time = 0;

  constructor(private readonly ctx: GameContext) {
    this.apple = this.nextApple();
  }

  /** How long one step takes. */
  get pace(): number {
    return Math.max(150, 330 - this.score * 9);
  }

  private nextApple(): Cell {
    const free: Cell[] = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLUMNS; x++) if (!this.body.some((part) => same(part, [x, y]))) free.push([x, y]);
    return free[Math.floor(this.ctx.rng() * free.length)] ?? [0, 0];
  }

  press(button: Button): void {
    // Two turns can wait, for a quick U.
    if (this.result || button === 'B' || this.turns.length >= 2) return;
    this.turns.push(button === 'A' ? 3 : 1);
    this.ctx.beep('click');
  }

  tick(ms: number): void {
    this.time += ms;
    this.left -= ms;
    while (this.left <= 0 && !this.result) {
      this.left += this.pace;
      this.step();
    }
  }

  private step(): void {
    this.way = (this.way + (this.turns.shift() ?? 0)) % 4;
    const [dx, dy] = WAYS[this.way]!;
    const head: Cell = [this.body[0]![0] + dx, this.body[0]![1] + dy];
    const eats = same(head, this.apple);
    // The tip of the tail moves out of the way, unless it grows.
    const rest = eats ? this.body : this.body.slice(0, -1);
    if (head[0] < 0 || head[1] < 0 || head[0] >= COLUMNS || head[1] >= ROWS || rest.some((part) => same(part, head))) {
      this.ctx.beep('bad');
      this.result = { score: this.score, won: this.score >= GOAL };
      return;
    }
    this.body = [head, ...rest];
    if (!eats) return;
    this.score++;
    this.ctx.beep('good');
    this.apple = this.nextApple();
  }

  draw(s: Screen): void {
    s.text(String(this.score), 3, 4, 2);
    // Whose tail it is.
    drawPet(s, this.ctx.pet, 84, 17, { mood: this.result ? 'sad' : 'happy', look: -1 });
    s.frame(LEFT - 2, TOP - 2, COLUMNS * CELL + 4, ROWS * CELL + 4);
    const at = ([x, y]: Cell): [number, number] => [LEFT + x * CELL, TOP + y * CELL];
    this.body.forEach((part, i) => {
      const [x, y] = at(part);
      const next = this.body[i - 1];
      s.rect(x, y, CELL - 1, CELL - 1);
      // Joined to the part before it.
      if (next) s.rect(x + (next[0] - part[0]) * 2, y + (next[1] - part[1]) * 2, CELL - 1, CELL - 1);
      if (i % 2 === 1) s.rect(x + 2, y + 2, 1, 1, false);
    });
    const [hx, hy] = at(this.body[0]!);
    const [dx, dy] = WAYS[this.way]!;
    s.rect(hx, hy, CELL - 1, CELL - 1);
    // Eyes on both sides of the way it's going, unless it has just bumped into something.
    if (!this.result || Math.floor(this.time / 120) % 2) for (const side of [-1, 1]) s.set(hx + 2 + dx - dy * side, hy + 2 + dy + dx * side, false);
    const [ax, ay] = at(this.apple);
    const big = Math.floor(this.time / 300) % 2;
    s.rect(ax + 1, ay + 1, 3, 4);
    s.rect(ax, ay + 2, 5, 2);
    s.set(ax + 1, ay + 2, false);
    s.set(ax + 2 + big, ay);
  }
}

export const snake: MiniGame = { id: 'snake', unlocksAt: 'child', start: (ctx) => new SnakeSession(ctx) };
