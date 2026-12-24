import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { HEART, SLEDGE, SPRUCE } from '../display/sprites';
import type { Button, GameContext, GameResult, GameSession, MiniGame } from './types';

const PET_Y = 34;
const LIVES = 3;
const GOAL = 12;
const EDGE = 9;
/** Half the space between the poles. */
export const HALF_GATE = 12;
/** Rows between one gate and the next. */
const APART = 46;
const HALF_TREE = 5;

export interface Gate { x: number; y: number; passed?: boolean }
export interface Tree { x: number; y: number; hit?: boolean }

/** Down the hill between the poles, and round the trees. The sledge keeps gliding the way it was last turned. */
export class SledgeSession implements GameSession {
  result: GameResult | null = null;
  score = 0;
  lives = LIVES;
  x = WIDTH / 2;
  way = 0;
  gates: Gate[] = [];
  trees: Tree[] = [];
  private time = 0;
  private distance = 0;
  private shaken = 0;
  private lastGate: Gate = { x: WIDTH / 2, y: 70 };

  constructor(private readonly ctx: GameContext) {
    while (this.lastGate.y < WIDTH + APART) this.addGate();
  }

  get speed(): number {
    return Math.min(80, 34 + this.score * 1.5);
  }

  private addGate(): void {
    const { rng } = this.ctx;
    const from = this.lastGate;
    // Never the same place twice, but always within reach.
    const aside = 16 + rng() * 16;
    const right = from.x + aside > WIDTH - 20 ? false : from.x - aside < 20 ? true : rng() < 0.5;
    const gate = { x: from.x + (right ? aside : -aside), y: from.y + APART };
    this.gates.push(gate);
    // A tree on the side that nobody needs.
    if (rng() < 0.7) this.trees.push({ x: Math.max(8, Math.min(WIDTH - 8, gate.x + (gate.x > WIDTH / 2 ? -1 : 1) * (30 + rng() * 14))), y: gate.y - 6 + rng() * 12 });
    this.lastGate = gate;
  }

  press(button: Button): void {
    if (this.result) return;
    const way = button === 'A' ? -1 : button === 'C' ? 1 : 0;
    if (way !== this.way) this.ctx.beep('click');
    this.way = way;
  }

  private stumble(): void {
    this.lives--;
    this.shaken = 700;
    this.ctx.beep('bad');
    if (this.lives <= 0) this.result = { score: this.score, won: this.score >= GOAL };
  }

  tick(ms: number): void {
    if (this.result) return;
    this.time += ms;
    this.shaken = Math.max(0, this.shaken - ms);
    const step = (this.speed * ms) / 1000;
    this.distance += step;
    this.x = Math.max(EDGE, Math.min(WIDTH - EDGE, this.x + this.way * step * 1.15));
    for (const thing of [...this.gates, ...this.trees]) thing.y -= step;
    for (const gate of this.gates) {
      if (gate.passed || gate.y > PET_Y) continue;
      gate.passed = true;
      if (Math.abs(this.x - gate.x) <= HALF_GATE) {
        this.score++;
        this.ctx.beep('good');
      } else this.stumble();
      if (this.result) return;
    }
    for (const tree of this.trees) {
      if (tree.hit || Math.abs(tree.y - PET_Y) > 4 || Math.abs(tree.x - this.x) > HALF_TREE + 3) continue;
      tree.hit = true;
      this.stumble();
      if (this.result) return;
    }
    this.gates = this.gates.filter(({ y }) => y > -20);
    this.trees = this.trees.filter(({ y }) => y > -20);
    while (this.lastGate.y < WIDTH + APART) this.addGate();
  }

  draw(s: Screen): void {
    // Specks of snow show the speed.
    for (let i = 0; i < 12; i++) s.set((i * 37 + 11) % WIDTH, (((i * 53 - this.distance) % 100) + 100) % 100);
    for (const { x, y, passed } of this.gates) {
      for (const side of [-1, 1]) {
        const pole = x + side * (HALF_GATE + 2);
        s.rect(pole, y - 11, 1, 12);
        for (let i = 0; i < 5; i++) s.rect(pole + (side > 0 ? 1 : -5 + i), y - 11 + i, 5 - i, 1);
      }
      if (!passed) for (let i = -HALF_GATE; i < HALF_GATE; i += 4) s.set(x + i, y);
    }
    for (const { x, y } of this.trees) s.sprite(SPRUCE, x - 5, y - SPRUCE.length + 2);
    if (!this.shaken || Math.floor(this.shaken / 90) % 2) {
      const lean = this.way * 2;
      // The tracks behind it.
      for (let i = 1; i < 9; i++) for (const side of [-4, 4]) s.set(this.x + side - this.way * i * 1.5, PET_Y + 3 - i * 2);
      drawPet(s, this.ctx.pet, Math.round(this.x + lean / 2), PET_Y + Math.round(Math.sin(this.time / 90) * 0.6), { mood: this.shaken || this.result ? 'sad' : 'happy', look: this.way });
      s.sprite(SLEDGE, this.x - 8, PET_Y - 1);
    }
    s.rect(0, 0, 18, 14, false);
    s.text(String(this.score), 2, 2, 2);
    s.rect(WIDTH - 23, 0, 23, 9, false);
    for (let i = 0; i < this.lives; i++) s.sprite(HEART, 89 - i * 7, 2);
  }
}

export const sledge: MiniGame = { id: 'sledge', unlocksAt: 'child', start: (ctx) => new SledgeSession(ctx) };
