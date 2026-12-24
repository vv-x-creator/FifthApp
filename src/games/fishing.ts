import { nextFish, type FishKind } from '../book';
import { BOOK_SPRITES } from '../display/finds';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { FISH, HEART, ICONS } from '../display/sprites';
import { t } from '../i18n';
import type { GameContext, GameResult, GameSession, MiniGame } from './types';

const PIER = 40;
const WATER = 46;
const FLOAT_X = 60;
const HOOK_Y = 72;
const LIVES = 3;
const GOAL = 8;
const NIBBLE = 320;
/** Pulling this long before a bite scares the fish away, so just hammering the button won't do. */
const JUST_BEFORE = 300;
/** The time to react to a bite, which gets shorter with every fish. */
export const biteTime = (caught: number) => Math.max(260, 950 - caught * 45);

type Phase = 'wait' | 'nibble' | 'bite' | 'caught' | 'lost';

/** Wait for the float to go under, then pull. A twitch is only a nibble. */
export class FishingSession implements GameSession {
  result: GameResult | null = null;
  score = 0;
  lives = LIVES;
  phase: Phase = 'wait';
  /** What the last one was, and whether it was the first of its kind. */
  fish: FishKind = 'perch';
  private fresh = false;
  private left = 1200;
  private nibbles = 0;
  private time = 0;
  private spent = 0;

  constructor(private readonly ctx: GameContext) {
    this.wait();
  }

  private enter(phase: Phase, ms: number): void {
    this.phase = phase;
    this.left = ms;
    this.spent = 0;
  }

  /** A new fish comes along, and is more or less careful. */
  private wait(): void {
    this.nibbles = Math.floor(this.ctx.rng() * 3);
    this.enter('wait', 700 + this.ctx.rng() * Math.max(500, 1700 - this.score * 60));
  }

  press(): void {
    if (this.result) return;
    if (this.phase === 'bite') {
      this.score++;
      this.fish = nextFish(this.ctx.rng, this.ctx.now ?? 0);
      this.fresh = this.ctx.caught?.(this.fish) ?? false;
      this.ctx.beep(this.fresh ? 'grow' : 'good');
      this.enter('caught', this.fresh ? 1500 : 800);
    } else if (this.phase === 'nibble' || (this.phase === 'wait' && this.left < JUST_BEFORE)) {
      this.lose();
    }
  }

  private lose(): void {
    this.lives--;
    this.ctx.beep('bad');
    if (this.lives <= 0) this.result = { score: this.score, won: this.score >= GOAL };
    this.enter('lost', 650);
  }

  tick(ms: number): void {
    this.time += ms;
    if (this.result) return;
    this.spent += ms;
    if ((this.left -= ms) > 0) return;
    switch (this.phase) {
      case 'wait':
        if (this.nibbles > 0) {
          this.nibbles--;
          this.ctx.beep('click');
          return this.enter('nibble', NIBBLE);
        }
        this.ctx.beep('toneC');
        return this.enter('bite', biteTime(this.score));
      case 'nibble': return this.enter('wait', 400 + this.ctx.rng() * 700);
      case 'bite': return this.lose();
      default: return this.wait();
    }
  }

  draw(s: Screen): void {
    const { phase, time } = this;
    s.text(String(this.score), 2, 2, 2);
    for (let i = 0; i < this.lives; i++) s.sprite(HEART, 89 - i * 7, 2);
    // A pier, and the pet at the end of it.
    s.rect(0, PIER, 34, 2);
    for (const x of [6, 26]) s.rect(x, PIER, 2, 12);
    const pulled = phase === 'caught';
    drawPet(s, this.ctx.pet, 17, PIER, { mood: pulled ? 'happy' : phase === 'lost' ? 'sad' : 'neutral', look: 1 });
    for (let x = 0; x < WIDTH; x++) if ((x + Math.floor(time / 350)) % 9 < 6) s.set(x, WATER + (Math.sin(x / 7 + time / 500) > 0 ? 1 : 0));
    // The rod bends when something pulls.
    const tip = phase === 'bite' ? 28 + Math.sin(time / 30) : pulled ? 14 : 22;
    for (let i = 0; i <= 26; i++) s.set(26 + i, 33 - ((33 - tip) * i) / 26 - Math.sin((i / 26) * Math.PI) * 3);
    if (pulled) {
      // Up it comes, on the end of the line.
      const up = Math.min(1, this.spent / 400);
      const y = HOOK_Y - up * 48;
      for (let row = tip; row < y; row++) s.set(52, row);
      const sprite = BOOK_SPRITES[this.fish];
      s.sprite(sprite, 52 - sprite[0]!.length / 2, y, 1);
      const name = t().book.names[this.fish];
      s.rect(0, 84, WIDTH, 12, false);
      s.centered(this.fresh ? t().book.fresh(name) : name, 88);
      return;
    }
    const bob = phase === 'bite' ? 5 : phase === 'nibble' ? Math.abs(Math.sin(this.spent / 50)) * 2 : Math.sin(time / 400) * 0.6;
    for (let i = 0; i <= 20; i++) s.set(52 + ((FLOAT_X - 52) * i) / 20, tip + ((WATER - 3 + bob - tip) * i) / 20);
    s.frame(FLOAT_X - 2, WATER - 3 + bob, 5, 5);
    s.rect(FLOAT_X - 1, WATER - 2 + bob, 3, 1);
    for (let y = WATER + 4; y < HOOK_Y; y += 2) s.set(FLOAT_X, y + bob);
    // The fish comes from the right, and swims about the hook until it bites or leaves.
    const near = phase === 'wait' ? Math.min(1, this.spent / Math.max(1, this.spent + this.left)) : phase === 'lost' ? 1 - this.spent / 650 : 1;
    const x = FLOAT_X + 3 + (1 - near) * 34 + (phase === 'nibble' ? Math.sin(this.spent / 60) * 2 : phase === 'bite' ? 0 : 4);
    s.sprite(FISH, x, HOOK_Y - 3 + Math.sin(time / 300) * (phase === 'bite' ? 0 : 1.5) + (phase === 'bite' ? 3 : 0));
    if (phase === 'bite') s.sprite(ICONS.attention, FLOAT_X - 4, 28);
    // Life at the bottom.
    for (const [bx, wait] of [[14, 0], [84, 900]] as const) { const rise = ((time + wait) / 60) % 34; s.frame(bx, 86 - rise, 3, 3); }
    for (const wx of [8, 30, 74]) for (let i = 0; i < 9; i++) s.set(wx + Math.sin(i / 2 + time / 600 + wx) * 1.5, 95 - i);
  }
}

export const fishing: MiniGame = { id: 'fishing', unlocksAt: 'child', start: (ctx) => new FishingSession(ctx) };
