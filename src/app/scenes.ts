import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen, type Sprite } from '../display/screen';
import { HEART, ICONS, MEAL, POOP, SKULL, SNACK, ZED } from '../display/sprites';
import { GAMES, isUnlocked } from '../games';
import type { Button, GameSession, MiniGame } from '../games/types';
import { ageInDays, minutesToNextStage, needsAttention, newEgg, rewardPlay, TEEN_FORMS, type AdultForm, type Pet, type TeenForm } from '../sim/pet';
import { makeRng } from '../sim/rng';
import type { App } from './app';
import type { AwayReport } from './away';
import { ALBUM, SHELLS } from './save';

export interface Scene {
  /** True while interrupting would spoil something, such as a game. */
  readonly busy?: boolean;
  press(button: Button): void;
  tick(ms: number): void;
  draw(s: Screen): void;
  describe(): string;
}

const FLOOR = 79;
const MENU = ['feed', 'play', 'clean', 'sleep', 'medicine', 'scold', 'stats', 'more'] as const;
type MenuItem = (typeof MENU)[number];

function drawIcons(s: Screen, app: App, selected: number): void {
  MENU.forEach((id, i) => {
    const x = 7 + (i % 4) * 24;
    const y = i < 4 ? 2 : 84;
    s.sprite(ICONS[id], x, y);
    if (i === selected) s.invert(x - 3, y - 2, 16, 14);
  });
  if (needsAttention(app.pet)) s.sprite(ICONS.attention, 83, 17);
}

export class HomeScene implements Scene {
  private selected: number;
  private time = 0;

  constructor(private readonly app: App, selected = -1) {
    this.selected = selected;
  }

  press(button: Button): void {
    const { app } = this;
    if (app.pet.stage === 'dead') {
      if (button === 'B') {
        app.beep('confirm');
        app.newEgg();
      }
      return;
    }
    if (button === 'A') {
      this.selected = (this.selected + 1) % MENU.length;
      app.beep('click');
    } else if (button === 'C') {
      this.selected = -1;
      app.beep('click');
    } else if (this.selected >= 0) {
      this.choose(MENU[this.selected]!);
    }
  }

  private choose(item: MenuItem): void {
    const { app } = this;
    const back = () => app.go(new HomeScene(app, this.selected));
    switch (item) {
      case 'feed':
        app.beep('confirm');
        return app.go(new ListScene(app, 'FEED', back, [
          { label: 'MEAL', run: () => app.do('meal') && app.go(new EatScene(app, MEAL, back)) },
          {
            label: 'SNACK',
            run: () => {
              const fussing = app.pet.tantrum > 0;
              if (!app.do('snack')) return;
              app.go(new EatScene(app, SNACK, back));
              if (fussing) app.say('SPOILED IT!');
            },
          },
        ]));
      case 'play': {
        app.beep('confirm');
        return app.go(new ListScene(app, 'PLAY', back, GAMES.map((game) =>
          isUnlocked(game, app.pet.stage)
            ? {
                label: game.title,
                note: () => String(app.save.highScores[game.id] ?? 0),
                run: () => app.go(new HelpScene(app, game, back)),
              }
            : { label: '????', run: () => { app.say('WHEN OLDER'); app.beep('refuse'); } },
        )));
      }
      case 'clean':
        if (app.do('clean')) app.go(new CleanScene(back));
        return;
      case 'sleep':
      case 'medicine': {
        const wasAsleep = app.pet.sleep !== 'awake';
        if (app.do(item)) app.say(item === 'medicine' ? 'ALL BETTER!' : wasAsleep ? 'WAKEY WAKEY' : 'NIGHT NIGHT');
        return;
      }
      case 'scold': {
        const deserved = app.pet.tantrum > 0;
        if (app.do('scold')) app.say(deserved ? 'LESSON LEARNED' : 'WHAT DID I DO?');
        return;
      }
      case 'stats':
        app.beep('confirm');
        return app.go(new StatsScene(app, back));
      case 'more': {
        app.beep('confirm');
        const menu = new ListScene(app, 'MORE', back, [
          { label: 'ALBUM', run: () => app.go(new AlbumScene(app, () => app.go(menu))) },
          {
            label: 'SOUND',
            note: () => (app.save.muted ? 'OFF' : 'ON'),
            run: () => { app.update({ muted: !app.save.muted }); app.beep('confirm'); },
          },
          {
            label: 'SHELL',
            note: () => app.save.shell.toUpperCase(),
            run: () => {
              const next = (SHELLS.indexOf(app.save.shell) + 1) % SHELLS.length;
              app.update({ shell: SHELLS[next]! });
              app.beep('confirm');
            },
          },
          { label: 'BACKUP', run: () => app.openBackup() },
        ]);
        return app.go(menu);
      }
    }
  }

  tick(ms: number): void {
    this.time += ms;
  }

  draw(s: Screen): void {
    const { pet } = this.app;
    const beat = Math.floor(this.time / 500);
    if (pet.stage === 'dead') {
      drawPet(s, pet, 48, 46, { scale: 2 });
      s.centered(pet.causeOfDeath === 'age' ? 'A LONG, FULL LIFE' : 'IT NEEDED YOU', 54);
      s.centered(`AGE ${ageInDays(pet)}  GEN ${this.app.save.generation}`, 63);
      if (beat % 2 === 0) s.centered('B: NEW EGG', 76);
      return;
    }

    drawIcons(s, this.app, this.selected);
    s.rect(0, FLOOR, WIDTH, 1);
    if (pet.stage === 'egg') {
      drawPet(s, pet, 48 + [0, 1, 0, -1][beat % 4]!, FLOOR, { scale: 2 });
      return;
    }

    for (let i = 0; i < pet.poops; i++) s.sprite(POOP, 85 - (i % 2) * 12, FLOOR - 8 - Math.floor(i / 2) * 9);
    const asleep = pet.sleep !== 'awake';
    // Paces back and forth, keeping clear of the poop on the right.
    const path = 36;
    const step = beat % (path * 2);
    const fussing = !asleep && pet.tantrum > 0;
    const stomp = Math.floor(this.time / 160) % 2 ? 3 : 0;
    const x = asleep || fussing ? 34 : 18 + (step < path ? step : path * 2 - step);
    drawPet(s, pet, x, FLOOR - (asleep ? 0 : fussing ? stomp : beat % 2), { look: asleep || fussing ? 0 : step < path ? 1 : -1, scale: 2 });
    if (asleep) {
      s.sprite(ZED, 54, 48 - (beat % 2));
      if (beat % 4 > 1) s.sprite(ZED, 63, 38);
    } else if (pet.sick) {
      s.sprite(SKULL, x + 14, 38 + (beat % 2));
    } else if (pet.happy > 90 && beat % 6 < 2) {
      s.sprite(HEART, x + 14, 40);
    }
  }

  describe(): string {
    const { pet } = this.app;
    if (pet.stage === 'dead') return 'Your pet has died. Press B for a new egg.';
    const selected = this.selected >= 0 ? ` Selected: ${MENU[this.selected]}.` : '';
    if (pet.stage === 'egg') return `An egg is about to hatch.${selected}`;
    const facts = [
      pet.sleep !== 'awake' && 'asleep',
      pet.sick && 'sick',
      pet.tantrum > 0 && 'throwing a tantrum',
      pet.hunger < 25 && 'hungry',
      pet.happy < 25 && 'unhappy',
      pet.energy < 15 && 'tired',
      pet.poops > 0 && `${pet.poops} poop to clean`,
    ].filter(Boolean);
    return `Your ${pet.stage} is ${facts.join(', ') || 'fine'}.${selected}`;
  }
}

interface ListItem { label: string; note?: () => string; run: () => void }

class ListScene implements Scene {
  private index = 0;

  constructor(
    private readonly app: App,
    private readonly title: string,
    private readonly back: () => void,
    private readonly items: ListItem[],
  ) {}

  press(button: Button): void {
    if (button === 'B') return this.items[this.index]!.run();
    this.app.beep('click');
    if (button === 'C') return this.back();
    this.index = (this.index + 1) % this.items.length;
  }

  tick(): void {}

  draw(s: Screen): void {
    s.centered(this.title, 6);
    s.rect(4, 14, WIDTH - 8, 1);
    this.items.forEach((item, i) => {
      const y = 24 + i * 13;
      s.text(item.label, 14, y);
      const note = item.note?.() ?? '';
      s.text(note, 90 - note.length * 4, y);
      if (i === this.index) s.invert(6, y - 3, WIDTH - 12, 11);
    });
    s.centered('A NEXT  B OK  C BACK', 86);
  }

  describe(): string {
    const { label, note } = this.items[this.index]!;
    return `${this.title} menu: ${label}${note ? ` ${note()}` : ''}`;
  }
}

/** A short animation that then moves on. Any press skips it. */
abstract class Interlude implements Scene {
  protected time = 0;
  constructor(private readonly length: number, private readonly done: () => void) {}
  press(): void {
    this.done();
  }
  tick(ms: number): void {
    this.time += ms;
    if (this.time >= this.length) this.done();
  }
  abstract draw(s: Screen): void;
  abstract describe(): string;
}

class EatScene extends Interlude {
  constructor(private readonly app: App, private readonly food: Sprite, done: () => void) {
    super(2100, done);
  }
  draw(s: Screen): void {
    s.rect(0, FLOOR, WIDTH, 1);
    const chewing = Math.floor(this.time / 250) % 2 === 0;
    drawPet(s, this.app.pet, 66, FLOOR, { mood: chewing ? 'eating' : 'happy', look: -1, scale: 2 });
    // The food disappears bite by bite.
    const bites = Math.floor(this.time / 600);
    s.sprite(this.food.slice(bites * 2), 30, FLOOR - 18 + bites * 4, 2);
  }
  describe(): string {
    return 'Eating.';
  }
}

class CleanScene extends Interlude {
  constructor(done: () => void) {
    super(900, done);
  }
  draw(s: Screen): void {
    s.rect(0, FLOOR, WIDTH, 1);
    const x = WIDTH - (this.time / 900) * (WIDTH + 12);
    s.sprite(ICONS.clean, x, FLOOR - 10);
    for (let i = 1; i < 4; i++) s.rect(x + 10 + i * 5, FLOOR - 2 - ((i * 3) % 7), 2, 1);
    s.centered('SWISH', 40);
  }
  describe(): string {
    return 'Cleaning up.';
  }
}

export class GrowScene extends Interlude {
  constructor(private readonly before: Pet, private readonly after: Pet, done: () => void) {
    super(3600, done);
  }
  draw(s: Screen): void {
    const changed = this.time > 1800 || Math.floor(this.time / 150) % 2 === 0;
    drawPet(s, changed ? this.after : this.before, 48, 60, { mood: 'happy', scale: 2 });
    if (this.time > 1800) s.centered(this.describe().toUpperCase(), 72);
  }
  describe(): string {
    return this.before.stage === 'egg' ? 'It hatched!' : 'It grew up!';
  }
}

export class AwayScene implements Scene {
  constructor(private readonly app: App, private readonly report: AwayReport) {}

  press(): void {
    this.app.beep('click');
    this.app.home();
  }

  tick(): void {}

  draw(s: Screen): void {
    s.centered('WHILE YOU WERE AWAY', 6);
    s.centered(this.report.duration, 15);
    s.rect(4, 23, WIDTH - 8, 1);
    this.report.lines.forEach((line, i) => s.text(line, 40, 32 + i * 10));
    drawPet(s, this.app.pet, 19, 76, { scale: 2 });
    s.centered('PRESS A BUTTON', 86);
  }

  describe(): string {
    return `While you were away, ${this.report.duration}: ${this.report.lines.join(', ')}. Press a button.`;
  }
}

const FORM_INFO: Record<TeenForm | AdultForm, { name: string; hint: string }> = {
  tidy: { name: 'SPROUT', hint: 'TEEN, GOOD MANNERS' },
  wild: { name: 'SPIKE', hint: 'TEEN, NO MANNERS' },
  gloomy: { name: 'MOPE', hint: 'TEEN, NEGLECTED' },
  good: { name: 'HOPPER', hint: 'CARE AND MANNERS' },
  ok: { name: 'PIP', hint: 'RAISED SO-SO' },
  bad: { name: 'GRUMP', hint: 'LEFT ALONE A LOT' },
  sporty: { name: 'DASH', hint: 'GOOD CARE, MANY WINS' },
  round: { name: 'DUMPLING', hint: 'SO MANY SNACKS' },
  rebel: { name: 'ROCKO', hint: 'GOOD CARE, NO MANNERS' },
};

const isTeen = (form: TeenForm | AdultForm): form is TeenForm => TEEN_FORMS.includes(form as TeenForm);
const stageOf = (form: TeenForm | AdultForm): Pick<Pet, 'stage' | 'teenForm' | 'form'> =>
  isTeen(form) ? { stage: 'teen', teenForm: form, form: null } : { stage: 'adult', teenForm: null, form };

/** One page per form, then one per past pet. */
class AlbumScene implements Scene {
  private page = 0;
  constructor(private readonly app: App, private readonly back: () => void) {}

  press(button: Button): void {
    this.app.beep('click');
    if (button === 'C') return this.back();
    if (button === 'A') this.page = (this.page + 1) % (ALBUM.length + this.app.save.past.length);
  }

  tick(): void {}

  private content(): { title: string; model: Pet | null; lines: string[] } {
    const { forms, past } = this.app.save;
    const model = { ...newEgg(0, 0), happy: 80 };
    const form = ALBUM[this.page];
    if (form) {
      const known = forms.includes(form);
      return {
        title: `ALBUM ${this.page + 1}/${ALBUM.length}`,
        model: known ? { ...model, ...stageOf(form) } : null,
        lines: [known ? FORM_INFO[form].name : '???', FORM_INFO[form].hint],
      };
    }
    const pet = past[this.page - ALBUM.length]!;
    const name = pet.form ?? pet.teenForm;
    return {
      title: `PAST PET NO.${pet.generation}`,
      model: { ...model, stage: pet.stage, teenForm: pet.teenForm, form: pet.form },
      lines: [
        name ? FORM_INFO[name].name : pet.stage.toUpperCase(),
        `${pet.days} DAY${pet.days === 1 ? '' : 'S'}, ${pet.cause === 'age' ? 'OLD AGE' : 'NEGLECT'}`,
      ],
    };
  }

  draw(s: Screen): void {
    const { title, model, lines } = this.content();
    s.centered(title, 6);
    s.rect(4, 14, WIDTH - 8, 1);
    if (model) drawPet(s, model, 48, 54, { scale: 2 });
    else s.centered('?', 26, 4);
    lines.forEach((line, i) => s.centered(line, 61 + i * 9));
    s.centered('A NEXT  C BACK', 86);
  }

  describe(): string {
    const { title, lines } = this.content();
    return `${title}: ${lines.join(', ')}`;
  }
}

class StatsScene implements Scene {
  private page = 0;
  constructor(private readonly app: App, private readonly back: () => void) {}

  press(button: Button): void {
    this.app.beep('click');
    if (button === 'A') this.page = 1 - this.page;
    else this.back();
  }

  tick(): void {}

  private bars(): [string, number][] {
    const { hunger, happy, energy, hygiene, health, discipline } = this.app.pet;
    return [['FOOD', hunger], ['HAPPY', happy], ['ENERGY', energy], ['CLEAN', hygiene], ['HEALTH', health], ['BEHAVE', discipline]];
  }

  /** Whole days only: an exact age would give away when it grows. */
  private age(): string {
    const days = ageInDays(this.app.pet);
    return `${days} DAY${days === 1 ? '' : 'S'}`;
  }

  /** Deliberately vague, so growing up stays a surprise. */
  private nextStage(): string {
    const minutes = minutesToNextStage(this.app.pet);
    if (minutes === null) return 'FULLY GROWN';
    if (minutes > 24 * 60) return 'NOT SOON';
    if (minutes > 6 * 60) return 'IN A WHILE';
    return minutes > 60 ? 'SOON' : 'ANY MOMENT';
  }

  draw(s: Screen): void {
    const { pet, save } = this.app;
    if (this.page === 0) {
      s.centered('STATS', 5);
      this.bars().forEach(([label, value], i) => {
        const y = 16 + i * 11;
        s.text(label, 5, y + 1);
        s.frame(33, y, 58, 7);
        s.rect(35, y + 2, Math.round((value / 100) * 54), 3);
      });
    } else {
      s.centered('ABOUT', 5);
      const rows = [
        ['STAGE', pet.stage],
        ['AGE', this.age()],
        ['GROWS', this.nextStage()],
        ['PET NO.', `${save.generation}`],
      ];
      rows.forEach(([label, value], i) => {
        s.text(label!, 8, 24 + i * 12);
        s.text(value!, 48, 24 + i * 12);
      });
    }
    s.centered('A MORE  C BACK', 86);
  }

  describe(): string {
    if (this.page === 1) {
      return `Stage ${this.app.pet.stage}, age ${this.age()}, grows: ${this.nextStage()}.`;
    }
    return this.bars().map(([label, value]) => `${label} ${Math.round(value)}`).join(', ');
  }
}

class HelpScene implements Scene {
  constructor(private readonly app: App, private readonly game: MiniGame, private readonly back: () => void) {}

  press(button: Button): void {
    if (button === 'A') return;
    if (button === 'C') {
      this.app.beep('click');
      return this.back();
    }
    if (this.app.do('play')) this.app.go(new GameScene(this.app, this.game, this.back));
  }

  tick(): void {}

  draw(s: Screen): void {
    s.centered(this.game.title, 8);
    s.rect(4, 17, WIDTH - 8, 1);
    this.game.help.forEach((line, i) => s.centered(line, 28 + i * 11));
    s.centered('B START  C BACK', 86);
  }

  describe(): string {
    return `${this.game.title}. ${this.game.help.join(' ')}. Press B to start.`;
  }
}

class GameScene implements Scene {
  readonly busy = true;
  private readonly session: GameSession;
  private overFor = 0;

  constructor(private readonly app: App, private readonly game: MiniGame, private readonly back: () => void) {
    this.session = game.start({
      rng: makeRng(Math.floor(Math.random() * 2 ** 31)),
      beep: app.beep,
      pet: app.pet,
    });
  }

  press(button: Button): void {
    this.session.press(button);
  }

  tick(ms: number): void {
    const { result } = this.session;
    if (!result) return this.session.tick(ms);
    // Hold the final frame briefly so you can see what happened.
    if ((this.overFor += ms) < 700) return;
    const record = this.app.recordScore(this.game.id, result.score);
    this.app.setPet(rewardPlay(this.app.pet, result.won));
    this.app.beep(result.won ? 'good' : 'bad');
    this.app.go(new ResultScene(this.app, result.score, result.won, record, this.back));
  }

  draw(s: Screen): void {
    this.session.draw(s);
  }

  describe(): string {
    return `Playing ${this.game.title}.`;
  }
}

class ResultScene implements Scene {
  private time = 0;
  constructor(
    private readonly app: App,
    private readonly score: number,
    private readonly won: boolean,
    private readonly record: boolean,
    private readonly back: () => void,
  ) {}

  press(): void {
    // Ignore leftover button mashing from the game.
    if (this.time > 500) this.back();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  draw(s: Screen): void {
    s.centered(this.won ? 'YOU WIN!' : 'YOU LOSE', 10, 2);
    s.centered(`SCORE ${this.score}`, 27);
    if (this.record && Math.floor(this.time / 300) % 2 === 0) s.centered('NEW BEST!', 36);
    const bounce = this.won && Math.floor(this.time / 250) % 2 ? 4 : 0;
    drawPet(s, this.app.pet, 48, 78 - bounce, { mood: this.won ? 'happy' : 'sad', scale: 2 });
    if (this.time > 500) s.centered('PRESS A BUTTON', 86);
  }

  describe(): string {
    return `${this.won ? 'You win' : 'You lose'}. Score ${this.score}.${this.record ? ' New best!' : ''}`;
  }
}
