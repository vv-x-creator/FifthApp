import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { CACTUS } from '../display/sprites';
import type { GameContext, GameResult, GameSession, MiniGame } from './types';

const FLOOR = 76;
const PET_X = 18;
/** The hitbox is narrower than the pet, so near misses feel fair. */
const HALF_HITBOX = 4;
const OBSTACLE_WIDTH = CACTUS[0]!.length;
const OBSTACLE_HEIGHT = CACTUS.length;
const JUMP_SPEED = 105; // pixels per second
const GRAVITY = 330;
const GOAL = 8;

export class JumpSession implements GameSession {
  result: GameResult | null = null;
  obstacles: number[] = [WIDTH + 20];
  score = 0;
  height = 0;
  private velocity = 0;
  private distance = 0;

  constructor(private readonly ctx: GameContext) {}

  get speed(): number {
    return Math.min(105, 48 + this.score * 2.5);
  }

  press(): void {
    if (this.height > 0 || this.result) return;
    this.velocity = JUMP_SPEED;
    this.height = 0.01;
    this.ctx.beep('click');
  }

  tick(ms: number): void {
    if (this.result) return;
    const dt = ms / 1000;
    if (this.height > 0) {
      this.height = Math.max(0, this.height + this.velocity * dt);
      this.velocity -= GRAVITY * dt;
    }

    const step = this.speed * dt;
    this.distance += step;
    this.obstacles = this.obstacles.map((x) => x - step);
    if (this.obstacles[0]! < PET_X - HALF_HITBOX - OBSTACLE_WIDTH) {
      this.obstacles.shift();
      this.score++;
    }
    // Always leave time to land and react before the next obstacle.
    const last = this.obstacles.at(-1) ?? 0;
    if (last < WIDTH) {
      this.obstacles.push(Math.max(WIDTH, last + this.speed * (1.15 + this.ctx.rng() * 1.1)));
    }

    const hit = this.obstacles.some((x) =>
      x < PET_X + HALF_HITBOX && x + OBSTACLE_WIDTH > PET_X - HALF_HITBOX && this.height < OBSTACLE_HEIGHT - 1);
    if (hit) {
      this.ctx.beep('bad');
      this.result = { score: this.score, won: this.score >= GOAL };
    }
  }

  draw(s: Screen): void {
    s.text(String(this.score), 2, 16);
    s.rect(0, FLOOR, WIDTH, 1);
    for (let x = -(this.distance % 12); x < WIDTH; x += 12) s.rect(x, FLOOR + 3, 4, 1);
    for (const x of this.obstacles) s.sprite(CACTUS, x, FLOOR - OBSTACLE_HEIGHT);
    const bob = this.height === 0 && Math.floor(this.distance / 6) % 2 ? 1 : 0;
    drawPet(s, this.ctx.pet, PET_X, FLOOR - this.height - bob, { mood: this.result ? 'sick' : 'happy', look: 1 });
  }
}

export const jump: MiniGame = {
  id: 'jump',
  title: 'JUMP',
  help: ['JUMP OVER THE', 'CACTUSES!', 'ANY BUTTON: JUMP', '8 WINS'],
  unlocksAt: 'teen',
  start: (ctx) => new JumpSession(ctx),
};
