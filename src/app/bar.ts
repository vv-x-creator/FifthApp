import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { darts } from '../games/darts';
import { bankStops, deal, face, payout, total } from '../games/ventti';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { drunkenness } from '../sim/pet';
import { makeRng, type Rng } from '../sim/rng';
import type { App } from './app';
import { openDrink } from './party';
import { QuizScene } from './quiz';
import { HelpScene, ListScene, type Scene } from './scenes';
import { BEER_MUG } from './seasons';

const BEER_PRICE = 3;
const BETS = [1, 5, 10, 25];
const CARD_MS = 650;

/** For adults with a grown-up pet. It isn't on any list that others see. */
export const barIsOpen = ({ save, pet }: App) => save.adult === true && pet.stage === 'adult';

/** Coins only exist in the game: they're won here and spent here, or on a whim. */
export function openBar(app: App, back: () => void, index = 0): void {
  const words = t().bar;
  const again = (at: number) => () => openBar(app, back, at);
  app.go(new ListScene(app, words.sign(app.save.coins), back, [
    { label: t().games.darts.title, note: () => String(app.save.highScores.darts ?? 0), run: () => app.go(new HelpScene(app, darts, again(0))) },
    {
      label: words.ventti,
      run: () => {
        if (app.pet.sleep !== 'awake') {
          app.say(t().refusals.ASLEEP);
          return app.beep('refuse');
        }
        app.beep('confirm');
        app.go(new VenttiScene(app, again(1)));
      },
    },
    {
      label: t().list.beer,
      note: () => String(BEER_PRICE),
      run: () => {
        if (app.save.coins < BEER_PRICE) {
          app.say(words.broke);
          return app.beep('refuse');
        }
        if (openDrink(app, BEER_MUG, again(2))) app.update({ coins: app.save.coins - BEER_PRICE });
      },
    },
    {
      label: t().quiz.menu,
      run: () => {
        if (app.pet.sleep !== 'awake') {
          app.say(t().refusals.ASLEEP);
          return app.beep('refuse');
        }
        app.beep('confirm');
        app.go(new QuizScene(app, again(3)));
      },
    },
  ], index));
}

/** The pet keeps the bank. A drunk pet keeps it badly. */
export class VenttiScene implements Scene {
  private stage: 'bet' | 'mine' | 'bank' | 'over' = 'bet';
  private chosen = 1;
  private bet = 0;
  mine: number[] = [];
  bank: number[] = [];
  private won = 0;
  private time = 0;
  private readonly rng: Rng;

  constructor(private readonly app: App, private readonly back: () => void, rng?: Rng) {
    this.rng = rng ?? makeRng(Math.floor(Math.random() * 2 ** 31));
  }

  /** A hand is played to its end. */
  get busy(): boolean {
    return this.stage === 'mine' || this.stage === 'bank';
  }

  /** Never more than there is. */
  private get stake(): number {
    return Math.min(BETS[this.chosen]!, this.app.save.coins);
  }

  press(button: Button): void {
    const { app } = this;
    switch (this.stage) {
      case 'bet':
        if (button === 'C') {
          app.beep('click');
          return this.back();
        }
        if (button === 'A') {
          this.chosen = (this.chosen + 1) % BETS.length;
          return app.beep('click');
        }
        if (this.stake <= 0) {
          app.say(t().bar.broke);
          return app.beep('refuse');
        }
        this.bet = this.stake;
        app.update({ coins: app.save.coins - this.bet });
        this.mine = [deal(this.rng), deal(this.rng)];
        this.bank = [deal(this.rng)];
        this.stage = 'mine';
        this.time = 0;
        app.beep('confirm');
        return this.check();
      case 'mine':
        if (button === 'A') {
          this.mine.push(deal(this.rng));
          this.time = 0;
          app.beep('click');
          return this.check();
        }
        if (button === 'B') {
          this.stage = 'bank';
          this.time = 0;
          app.beep('confirm');
        }
        return;
      case 'over':
        if (this.time > 500) this.stage = 'bet';
    }
  }

  /** Too much ends the hand; twenty-one needs no more cards. */
  private check(): void {
    const sum = total(this.mine);
    if (sum > 21) this.end();
    else if (sum === 21) this.stage = 'bank';
  }

  private end(): void {
    const { app } = this;
    this.won = this.bet * payout(this.mine, this.bank);
    if (this.won) app.update({ coins: app.save.coins + this.won });
    app.beep(this.won ? 'good' : 'bad');
    this.stage = 'over';
    this.time = 0;
  }

  tick(ms: number): void {
    this.time += ms;
    // Someone who has put the phone down is taken to be content with their cards.
    if (this.stage === 'mine' && this.time > 60_000) this.stage = 'bank';
    if (this.stage !== 'bank' || this.time < CARD_MS) return;
    this.time = 0;
    if (total(this.bank) >= bankStops(drunkenness(this.app.pet) !== 'sober')) return this.end();
    this.bank.push(deal(this.rng));
    this.app.beep('click');
  }

  draw(s: Screen): void {
    const words = t().bar;
    const { stage, app } = this;
    s.text(words.coins(app.save.coins), 4, 4);
    if (stage === 'bet') {
      s.centered(words.ventti, 18, 2);
      words.rules.forEach((line, i) => s.centered(line, 34 + i * 9));
      drawPet(s, app.pet, 22, 80, { mood: 'happy', look: 1 });
      s.text(words.bet(this.stake), 40, 70);
      s.centered(words.keys.bet, 87);
      return;
    }
    const row = (cards: number[], name: string, y: number) => {
      s.text(`${name} ${total(cards)}`, 4, y);
      // Many cards overlap, so that they always fit.
      const step = Math.min(13, Math.floor((WIDTH - 20) / Math.max(1, cards.length - 1)));
      cards.forEach((card, i) => {
        const x = 4 + i * step;
        s.rect(x, y + 8, 12, 15, false);
        s.frame(x, y + 8, 12, 15);
        const text = face(card);
        s.text(text, x + (text.length > 1 ? 3 : 5), y + 13);
      });
    };
    row(this.bank, words.bank, 14);
    row(this.mine, words.you, 40);
    drawPet(s, app.pet, 84, 83, { mood: stage !== 'over' ? 'neutral' : this.won ? 'sad' : 'happy', look: -1 });
    if (stage === 'over') s.text(this.outcome, 4, 71);
    s.centered(stage === 'mine' ? words.keys.play : stage === 'over' ? t().keys.any : '...', 87);
  }

  private get outcome(): string {
    const words = t().bar;
    return this.won ? words.won(this.won - this.bet) : total(this.mine) > 21 ? words.bust : words.lost;
  }

  describe(): string {
    const words = t().bar;
    if (this.stage === 'bet') return `${words.ventti}. ${words.rules.join(' ')}. ${words.coins(this.app.save.coins)}, ${words.bet(this.stake)}. ${words.keys.bet}`;
    const hands = `${words.you} ${total(this.mine)}, ${words.bank} ${total(this.bank)}`;
    return this.stage === 'over' ? `${this.outcome} ${hands}` : this.stage === 'mine' ? `${hands}. ${words.keys.play}` : hands;
  }
}
