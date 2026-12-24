import { drawTrick, TRICK_MS } from '../display/tricks';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { STAR } from '../display/sprites';
import { TRICKS, type Trick } from '../family/protocol';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { FRIEND_HAPPY, LESSON_HAPPY } from '../sim/config';
import { act, cheer } from '../sim/pet';
import { LESSONS, LESSONS_A_DAY, SIGNS } from '../tricks';
import type { App } from './app';
import { ListScene, type Scene } from './scenes';

const FLOOR = 79;
const PEEK_MS = 2500;

/** Every trick there is. A new one is taught, and one it knows is shown. */
export function openTricks(app: App, back: () => void, index = 0): void {
  const words = t().tricks;
  const { tricks } = app.pet;
  app.go(new ListScene(app, words.title, back, TRICKS.map((trick, i) => ({
    label: words.names[trick],
    note: () => (tricks[trick] === LESSONS ? words.knows : tricks[trick] ? `${tricks[trick]}/${LESSONS}` : ''),
    run: () => {
      const again = () => openTricks(app, back, i);
      const why = refusal(app, trick);
      if (why) {
        app.say(why);
        return app.beep('refuse');
      }
      app.beep('confirm');
      app.go(new LessonScene(app, trick, again));
    },
  })), index));
}

function refusal(app: App, trick: Trick): string | null {
  const { pet, save: { lessons } } = app;
  if (pet.stage === 'baby') return t().refusals['TOO YOUNG'];
  // What it takes to play a game, it takes to learn.
  const { refused } = act(pet, 'play');
  if (refused) return t().refusals[refused];
  const enough = lessons.day === app.today && lessons.count >= LESSONS_A_DAY;
  return enough && pet.tricks[trick] !== LESSONS ? t().tricks.enough : null;
}

/**
 * Each trick has a sign of a few button presses. It's shown during the first lesson, only for a moment in the
 * second, and has to be remembered in the last one. A mistake costs nothing.
 */
export class LessonScene implements Scene {
  private time = 0;
  private given = 0;
  private peek: number;
  private puzzled = 0;
  /** Time since the pet began to perform, once it has understood. */
  private showing = -1;
  private skill: number;

  constructor(private readonly app: App, private readonly trick: Trick, private readonly done: () => void) {
    this.skill = app.pet.tricks[trick] ?? 0;
    this.peek = this.skill === 0 ? Infinity : this.skill === 1 ? PEEK_MS : 0;
    if (this.skill === LESSONS) this.showing = 0;
  }

  private get sign(): string {
    return SIGNS[this.trick];
  }

  press(button: Button): void {
    const { app } = this;
    if (this.showing >= 0) {
      if (this.showing > TRICK_MS) this.done();
      return;
    }
    if (button === 'C') {
      app.beep('click');
      return this.done();
    }
    if (button !== this.sign[this.given]) {
      this.given = 0;
      this.puzzled = 900;
      this.peek = Math.max(this.peek, PEEK_MS);
      return app.beep('refuse');
    }
    this.puzzled = 0;
    app.beep('click');
    if (++this.given === this.sign.length) this.understood();
  }

  private understood(): void {
    const { app, trick } = this;
    const { lessons } = app.save;
    this.skill++;
    this.showing = 0;
    const learned = this.skill === LESSONS;
    const { pet } = act(app.pet, 'play');
    app.setPet(cheer({ ...pet, tricks: { ...pet.tricks, [trick]: this.skill } }, learned ? FRIEND_HAPPY : LESSON_HAPPY));
    app.update({ lessons: { day: app.today, count: (lessons.day === app.today ? lessons.count : 0) + 1 } });
    app.beep('good');
  }

  tick(ms: number): void {
    this.time += ms;
    this.peek -= ms;
    this.puzzled -= ms;
    if (this.showing < 0) return;
    const before = this.showing;
    this.showing += ms;
    if (before <= TRICK_MS && this.showing > TRICK_MS) this.app.beep(this.skill === LESSONS ? 'fanfare' : 'good');
  }

  private get line(): string {
    const words = t().tricks;
    if (this.showing > TRICK_MS) return words.results[this.skill - 1]!;
    if (this.showing >= 0) return words.look;
    if (this.puzzled > 0) return words.puzzled;
    return this.peek > 0 ? words.show : words.recall;
  }

  draw(s: Screen): void {
    const { app, trick, showing } = this;
    s.centered(t().tricks.names[trick], 4);
    s.centered(this.line, 13);
    s.rect(0, FLOOR, WIDTH, 1);
    if (showing >= 0) {
      if (showing > TRICK_MS && this.skill === LESSONS) for (let i = 0; i < 6; i++) s.sprite(STAR, 45 + Math.cos(showing / 400 + i) * 36, 52 + Math.sin(showing / 400 + i) * 20);
      drawTrick(s, app.pet, trick, 48, FLOOR, Math.min(showing, TRICK_MS), 1, this.skill);
      if (showing > TRICK_MS) s.centered(t().keys.any, 88);
      return;
    }
    const { sign, given } = this;
    const left = Math.round((WIDTH - sign.length * 14 + 3) / 2);
    [...sign].forEach((letter, i) => {
      const x = left + i * 14;
      s.frame(x, 22, 11, 13);
      const shown = i < given || this.peek > 0;
      s.text(shown ? letter : '?', x + 4, 26);
      if (i < given) s.invert(x, 22, 11, 13);
    });
    const shake = this.puzzled > 0 ? (Math.floor(this.puzzled / 120) % 2 ? 1 : -1) : 0;
    drawPet(s, app.pet, 48, FLOOR - (given ? Math.abs(Math.sin(this.time / 130)) * 3 : 0), { mood: this.puzzled > 0 ? 'neutral' : 'happy', look: shake, scale: 2 });
    s.centered(t().tricks.keys(Math.min(LESSONS, this.skill + 1), LESSONS), 88);
  }

  describe(): string {
    const { sign, given } = this;
    const words = t().tricks;
    const seen = this.showing < 0 && this.peek > 0 ? ` ${[...sign].join(' ')}.` : '';
    return `${words.names[this.trick]}. ${this.line}${seen}${this.showing < 0 ? ` ${given}/${sign.length}. ${words.keys(this.skill + 1, LESSONS)}` : ''}`;
  }
}
