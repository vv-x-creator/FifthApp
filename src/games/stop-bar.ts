import { drawPet } from '../display/pet-view';
import type { Screen } from '../display/screen';
import { HEART } from '../display/sprites';
import { t } from '../i18n';
import type { GameContext, GameResult, GameSession, MiniGame } from './types';

const LEFT = 6;
export const LENGTH = 84;
const LIVES = 3;
const GOAL = 5;
const PAUSE_MS = 650;
/** Trips across the bar before waiting counts as a miss. */
const MAX_TRIPS = 6;

export class StopBarSession implements GameSession {
  result: GameResult | null = null;
  score = 0;
  lives = LIVES;
  zone = { start: 0, width: 0 };
  /** Set while showing whether the last stop hit. */
  stopped: 'hit' | 'miss' | null = null;
  private travelled = 0;
  private timer = 0;

  constructor(private readonly ctx: GameContext) {
    this.next();
  }

  /** The marker's place on the bar, bouncing between the ends. */
  get marker(): number {
    const at = this.travelled % (LENGTH * 2);
    return at < LENGTH ? at : LENGTH * 2 - at;
  }

  get speed(): number {
    return Math.min(140, 55 + this.score * 4); // pixels per second
  }

  press(): void {
    if (this.stopped || this.result) return;
    const { start, width } = this.zone;
    // A pixel of slack, so a stop that looks right counts.
    this.stop(this.marker >= start - 1 && this.marker <= start + width + 1);
  }

  tick(ms: number): void {
    if (this.result) return;
    if (this.stopped) {
      if ((this.timer += ms) < PAUSE_MS) return;
      if (this.lives <= 0) this.result = { score: this.score, won: this.score >= GOAL };
      else this.next();
      return;
    }
    this.travelled += (this.speed * ms) / 1000;
    if (this.travelled > LENGTH * MAX_TRIPS) this.stop(false);
  }

  private stop(hit: boolean): void {
    this.stopped = hit ? 'hit' : 'miss';
    this.timer = 0;
    if (hit) this.score++;
    else this.lives--;
    this.ctx.beep(hit ? 'good' : 'bad');
  }

  private next(): void {
    const width = Math.max(9, 26 - this.score * 1.5);
    // Never right at the start, so there is always time to react.
    this.zone = { width, start: 20 + this.ctx.rng() * (LENGTH - 20 - width) };
    this.stopped = null;
    this.travelled = 0;
  }

  draw(s: Screen): void {
    s.text(String(this.score), 2, 4);
    for (let i = 0; i < this.lives; i++) s.sprite(HEART, 89 - i * 7, 4);
    const mood = this.stopped === 'hit' ? 'happy' : this.stopped === 'miss' ? 'sad' : 'neutral';
    drawPet(s, this.ctx.pet, 48, 48, { mood, look: this.stopped ? 0 : this.marker < LENGTH / 2 ? -1 : 1, scale: 2 });
    s.frame(LEFT - 2, 62, LENGTH + 5, 12);
    s.rect(LEFT + this.zone.start, 64, this.zone.width, 8);
    const x = Math.round(LEFT + this.marker);
    s.rect(x, 57, 1, 22);
    s.rect(x - 1, 56, 3, 3);
    s.rect(x - 1, 77, 3, 3);
    if (this.stopped) s.centered(this.stopped === 'hit' ? t().play.hit : t().play.miss, 86);
  }
}

export const stopBar: MiniGame = { id: 'stop-bar', unlocksAt: 'baby', start: (ctx) => new StopBarSession(ctx) };
