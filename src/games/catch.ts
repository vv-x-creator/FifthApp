import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { HEART, MEAL, POOP, SNACK } from '../display/sprites';
import type { Button, GameContext, GameResult, GameSession, MiniGame } from './types';

export const LANES = 5;
const LANE_WIDTH = 19;
const TOP = 22;
const CATCH_Y = 62;
const FLOOR = 81;
const LIVES = 3;
const GOAL = 10;

type Kind = 'meal' | 'snack' | 'poop';
interface Item { kind: Kind; lane: number; y: number }

export class CatchSession implements GameSession {
  result: GameResult | null = null;
  lane = 2;
  items: Item[] = [];
  score = 0;
  lives = LIVES;
  private spawnIn = 500;
  private sinceFood = 0;

  constructor(private readonly ctx: GameContext) {}

  press(button: Button): void {
    if (button === 'A') this.lane = Math.max(0, this.lane - 1);
    if (button === 'C') this.lane = Math.min(LANES - 1, this.lane + 1);
  }

  tick(ms: number): void {
    if (this.result) return;
    const level = Math.min(this.score, 40);
    const speed = 22 + level * 1.4; // pixels per second

    this.spawnIn -= ms;
    if (this.spawnIn <= 0) {
      this.spawn();
      this.spawnIn = Math.max(520, 1300 - level * 22);
    }

    for (const item of this.items) item.y += (speed * ms) / 1000;
    const landed = this.items.filter((i) => i.y >= CATCH_Y);
    this.items = this.items.filter((i) => i.y < CATCH_Y);
    for (const item of landed) this.land(item);
    if (this.lives <= 0) this.result = { score: this.score, won: this.score >= GOAL };
  }

  private spawn(): void {
    // Never more than two poops in a row, so an idle player still loses.
    const poop = this.sinceFood < 2 && this.ctx.rng() < 0.3;
    this.sinceFood = poop ? this.sinceFood + 1 : 0;
    const kind: Kind = poop ? 'poop' : this.ctx.rng() < 0.5 ? 'meal' : 'snack';
    this.items.push({ kind, lane: Math.floor(this.ctx.rng() * LANES), y: TOP });
  }

  private land(item: Item): void {
    const caught = item.lane === this.lane;
    const isFood = item.kind !== 'poop';
    if (caught && isFood) {
      this.score++;
      this.ctx.beep('click');
    } else if (caught || isFood) { // ate a poop, or dropped some food
      this.lives--;
      this.ctx.beep('bad');
    }
  }

  draw(s: Screen): void {
    const sprites = { meal: MEAL, snack: SNACK, poop: POOP };
    for (const item of this.items) {
      const sprite = sprites[item.kind];
      s.sprite(sprite, this.laneX(item.lane) - sprite[0]!.length / 2, item.y);
    }
    drawPet(s, this.ctx.pet, this.laneX(this.lane), FLOOR, { mood: 'eating' });
    s.rect(0, 14, WIDTH, 8, false);
    s.text(String(this.score), 2, 15);
    for (let i = 0; i < this.lives; i++) s.sprite(HEART, 89 - i * 7, 15);
  }

  private laneX(lane: number): number {
    return 10 + lane * LANE_WIDTH;
  }
}

export const catchGame: MiniGame = {
  id: 'catch',
  title: 'CATCH',
  help: ['CATCH THE FOOD,', 'DODGE THE POOP!', 'A: LEFT  C: RIGHT', '10 WINS'],
  unlocksAt: 'child',
  start: (ctx) => new CatchSession(ctx),
};
