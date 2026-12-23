import { drawPet } from '../display/pet-view';
import type { Screen } from '../display/screen';
import { t } from '../i18n';
import type { GameContext, GameResult, GameSession, MiniGame } from './types';

const DARTS = 5;
export const DARTS_GOAL = 100;
const CENTRE = { x: 34, y: 40 };
/** Rings from the middle out: how far they reach, and what they're worth. */
const RINGS = [[3, 50], [8, 25], [16, 15], [25, 5]] as const;
const REACH = 28;
const SHOW_MS = 700;
/** The hand gets tired of waiting. */
const PATIENCE_MS = 7000;

export const worth = (dx: number, dy: number) => RINGS.find(([radius]) => Math.hypot(dx, dy) <= radius + 0.5)?.[1] ?? 0;

/** Stop the aim twice, first sideways and then up and down. */
export class DartsSession implements GameSession {
  result: GameResult | null = null;
  score = 0;
  readonly thrown: { x: number; y: number }[] = [];
  /** Sideways aim once it has been stopped. */
  private x: number | null = null;
  private latest: number | null = null;
  private timer = 0;
  private phase = 0;

  constructor(private readonly ctx: GameContext) {
    this.phase = ctx.rng() * 6;
  }

  /** Where the moving line is, from the middle. */
  get aim(): number {
    return Math.sin(this.phase + (this.timer / 1000) * (2.6 + this.thrown.length * 0.35)) * REACH;
  }

  press(): void {
    if (this.result || this.latest !== null) return;
    // A drunk hand is off by a little more each time.
    const shake = (this.ctx.rng() - 0.5) * (this.ctx.pet.drunk / 100) * 40;
    const at = this.aim + shake;
    this.timer = 0;
    this.phase = this.ctx.rng() * 6;
    if (this.x === null) {
      this.x = at;
      return this.ctx.beep('click');
    }
    this.thrown.push({ x: this.x, y: at });
    this.latest = worth(this.x, at);
    this.score += this.latest;
    this.x = null;
    this.ctx.beep(this.latest >= 25 ? 'good' : this.latest ? 'land' : 'bad');
  }

  tick(ms: number): void {
    if (this.result) return;
    this.timer += ms;
    if (this.latest !== null) {
      if (this.timer < SHOW_MS) return;
      this.latest = null;
      this.timer = 0;
      if (this.thrown.length >= DARTS) this.result = { score: this.score, won: this.score >= DARTS_GOAL };
    } else if (this.timer > PATIENCE_MS) this.press();
  }

  draw(s: Screen): void {
    const { x: cx, y: cy } = CENTRE;
    for (let y = -26; y <= 26; y++) {
      for (let x = -26; x <= 26; x++) {
        const far = Math.hypot(x, y);
        const edge = RINGS.some(([radius]) => Math.abs(far - radius) < 0.55);
        // The two middle rings are shaded in turns, like the real thing.
        const shade = far > 8 && far < 25 && (Math.floor(((Math.atan2(y, x) + Math.PI) / Math.PI) * 6) % 2 === 0) && (x + y) % 2 === 0;
        if (edge || shade || far < 2.5) s.set(cx + x, cy + y);
      }
    }
    for (const { x, y } of this.thrown) {
      s.rect(cx + x - 2, cy + y - 2, 5, 5, false);
      s.rect(cx + x - 1, cy + y, 3, 1);
      s.rect(cx + x, cy + y - 1, 1, 3);
    }
    if (this.latest === null && !this.result) {
      if (this.x === null) s.rect(cx + this.aim, 10, 1, 60);
      else {
        s.rect(cx + this.x, 10, 1, 60);
        s.rect(4, cy + this.aim, 60, 1);
      }
    }
    s.text(String(this.score), 2, 2);
    const left = DARTS - this.thrown.length;
    for (let i = 0; i < left; i++) s.rect(90 - i * 4, 2, 2, 6);
    drawPet(s, this.ctx.pet, 80, 79, { mood: this.latest === null ? 'neutral' : this.latest >= 15 ? 'happy' : 'sad', look: -1 });
    s.rect(0, 79, 96, 1);
    s.centered(this.latest !== null ? (this.latest ? `+${this.latest}` : t().play.miss) : t().bar.aim, 86);
  }
}

export const darts: MiniGame = { id: 'darts', unlocksAt: 'adult', pays: 5, start: (ctx) => new DartsSession(ctx) };
