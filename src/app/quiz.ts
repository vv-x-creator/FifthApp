import { noise } from '../display/moments';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { weekOf } from '../family/protocol';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { newEgg, type AdultForm, type Pet } from '../sim/pet';
import type { App } from './app';
import { QUESTIONS, type Question } from './quiz-questions';
import type { Scene } from './scenes';

const ROUNDS = 6;
const PRIZE = 15;
/** Nobody waits forever for an answer. */
const THINK_MS = 30_000;
const SHOW_MS = 1700;
/** The regulars, who only exist in the bar. Real relatives would learn from the results who plays here. */
const REGULARS: { name: string; form: AdultForm }[] = [{ name: 'TUULA', form: 'round' }, { name: 'RESKA', form: 'rebel' }];

/** One quiz a week, the same questions for everyone that week. */
export class QuizScene implements Scene {
  private readonly week: number;
  private stage: 'intro' | 'asking' | 'showing' | 'over' = 'intro';
  private round = 0;
  private time = 0;
  private answer = -1;
  score = 0;
  private paid = 0;

  constructor(private readonly app: App, private readonly back: () => void) {
    this.week = weekOf(app.now());
  }

  get busy(): boolean {
    return this.stage === 'asking' || this.stage === 'showing';
  }

  private get question(): Question {
    // Goes through all of them before any comes again.
    return QUESTIONS[(this.week * ROUNDS + this.round) % QUESTIONS.length]![this.app.save.language];
  }

  /** Where the right answer is this time, from 0 to 2. */
  get right(): number {
    return Math.floor(noise(this.week * 3.3 + this.round * 1.7) * 3);
  }

  /** The answers in the order they're shown. */
  private get answers(): string[] {
    const [, all] = this.question;
    return [0, 1, 2].map((i) => all[(i - this.right + 3) % 3]!);
  }

  private get rivals(): { name: string; pet: Pet; score: number }[] {
    return REGULARS.map(({ name, form }, i) => ({ name, pet: { ...newEgg(0, 0), name, stage: 'adult', form, happy: 80 }, score: 2 + Math.floor(noise(this.week * 5.1 + i * 9) * 3.4) }));
  }

  press(button: Button): void {
    const { app } = this;
    switch (this.stage) {
      case 'intro':
        if (button !== 'B') {
          app.beep('click');
          return this.back();
        }
        if (app.save.quiz === this.week) {
          app.say(t().quiz.nextWeek);
          return app.beep('refuse');
        }
        // One try, also for those who close the game halfway.
        app.update({ quiz: this.week });
        app.beep('confirm');
        this.stage = 'asking';
        this.time = 0;
        return;
      case 'asking':
        if (this.time > 400) this.settle({ A: 0, B: 1, C: 2 }[button]);
        return;
      case 'over':
        if (this.time > 800) this.back();
    }
  }

  private settle(answer: number): void {
    this.answer = answer;
    const right = answer === this.right;
    if (right) this.score++;
    this.app.beep(right ? 'good' : 'bad');
    this.stage = 'showing';
    this.time = 0;
  }

  tick(ms: number): void {
    this.time += ms;
    if (this.stage === 'asking' && this.time > THINK_MS) this.settle(-1);
    if (this.stage !== 'showing' || this.time < SHOW_MS) return;
    this.time = 0;
    if (++this.round < ROUNDS) {
      this.stage = 'asking';
      return;
    }
    this.stage = 'over';
    this.paid = this.score + (this.won ? PRIZE : 0);
    const { app } = this;
    if (this.paid) app.update({ coins: app.save.coins + this.paid });
    app.beep(this.won ? 'fanfare' : 'good');
  }

  private get won(): boolean {
    return this.rivals.every(({ score }) => this.score >= score);
  }

  draw(s: Screen): void {
    const words = t().quiz;
    const { app, stage, time } = this;
    if (stage === 'intro') {
      s.centered(words.title, 5);
      s.rect(4, 13, WIDTH - 8, 1);
      words.rules.forEach((line, i) => s.centered(line, 20 + i * 9));
      this.rivals.forEach(({ pet }, i) => drawPet(s, pet, 20 + i * 56, 82, { mood: 'happy', look: i ? -1 : 1 }));
      drawPet(s, app.pet, 48, 82, { mood: 'happy' });
      return s.centered(words.keys, 88);
    }
    if (stage === 'over') {
      s.centered(this.won ? words.won : words.lost, 4);
      s.centered(t().life.coins(this.paid), 13);
      const table = [{ name: words.you, pet: app.pet, score: this.score }, ...this.rivals].sort((a, b) => b.score - a.score);
      table.forEach(({ name, pet, score }, i) => {
        const x = [48, 17, 79][i]!;
        const step = [16, 10, 6][i]!;
        s.frame(x - 14, 80 - step, 28, step);
        drawPet(s, pet, x, 80 - step - (i === 0 ? Math.abs(Math.sin(time / 180)) * 4 : 0), { mood: i === 0 ? 'happy' : 'neutral' });
        s.text(name, x - name.length * 2, 24 + (i ? 10 : 0));
        s.text(String(score), x - 2, 31 + (i ? 10 : 0));
      });
      if (time > 800) s.centered(t().keys.any, 87);
      return;
    }
    const [lines] = this.question;
    s.centered(`${this.round + 1}/${ROUNDS}`, 3);
    lines.forEach((line, i) => s.centered(line, 13 + i * 9 + (lines.length < 3 ? 4 : 0)));
    this.answers.forEach((text, i) => {
      const y = 46 + i * 13;
      s.text('ABC'[i]!, 8, y);
      s.text(text, 18, y);
      if (stage !== 'showing') return;
      if (i === this.right && Math.floor(time / 200) % 3) s.invert(4, y - 3, WIDTH - 8, 11);
      else if (i === this.answer) s.rect(17, y + 2, text.length * 4 + 1, 1);
    });
    if (stage === 'showing') s.centered(this.answer === this.right ? t().play.right : this.answer < 0 ? t().play.slow : t().play.nope, 88);
    else if (time > THINK_MS / 2) s.rect(4, 90, Math.round((WIDTH - 8) * (1 - time / THINK_MS) * 2), 2);
  }

  describe(): string {
    const words = t().quiz;
    if (this.stage === 'intro') return `${words.title}. ${words.rules.join(' ')} ${words.keys}`;
    if (this.stage === 'over') return `${this.won ? words.won : words.lost} ${words.you} ${this.score}, ${this.rivals.map(({ name, score }) => `${name} ${score}`).join(', ')}. ${t().life.coins(this.paid)}`;
    const asked = `${this.round + 1}/${ROUNDS} ${this.question[0].join(' ')} ${this.answers.map((text, i) => `${'ABC'[i]}: ${text}`).join('. ')}`;
    return this.stage === 'asking' ? asked : `${this.answer === this.right ? t().play.right : t().play.nope}: ${this.answers[this.right]}`;
  }
}
