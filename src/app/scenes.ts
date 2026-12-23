import { LANGUAGE_NAMES, t } from '../i18n';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen, type Sprite } from '../display/screen';
import { HEART, ICONS, MEAL, POOP, SKULL, SNACK, ZED } from '../display/sprites';
import { GAMES, isUnlocked } from '../games';
import type { Button, GameSession, MiniGame } from '../games/types';
import { ageInDays, minutesToNextStage, needsAttention, newEgg, rewardPlay, TEEN_FORMS, type AdultForm, type Pet, type TeenForm } from '../sim/pet';
import { makeRng } from '../sim/rng';
import type { App } from './app';
import type { AwayReport } from './away';
import { formName } from './forms';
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
        return app.go(new ListScene(app, t().list.feed, back, [
          { label: t().list.meal, run: () => app.do('meal') && app.go(new EatScene(app, MEAL, back)) },
          {
            label: t().list.snack,
            run: () => {
              const fussing = app.pet.tantrum > 0;
              if (!app.do('snack')) return;
              app.go(new EatScene(app, SNACK, back));
              if (fussing) app.say(t().notices.spoiled);
            },
          },
        ]));
      case 'play': {
        app.beep('confirm');
        return app.go(new ListScene(app, t().list.play, back, GAMES.map((game) =>
          isUnlocked(game, app.pet.stage)
            ? {
                label: t().games[game.id].title,
                note: () => String(app.save.highScores[game.id] ?? 0),
                run: () => app.go(new HelpScene(app, game, back)),
              }
            : { label: '????', run: () => { app.say(t().notices.whenOlder); app.beep('refuse'); } },
        )));
      }
      case 'clean':
        if (app.do('clean')) app.go(new CleanScene(back));
        return;
      case 'sleep':
      case 'medicine': {
        const wasAsleep = app.pet.sleep !== 'awake';
        if (app.do(item)) app.say(item === 'medicine' ? t().notices.better : wasAsleep ? t().notices.wake : t().notices.night);
        return;
      }
      case 'scold': {
        const deserved = app.pet.tantrum > 0;
        if (app.do('scold')) app.say(deserved ? t().notices.lesson : t().notices.unfair);
        return;
      }
      case 'stats':
        app.beep('confirm');
        return app.go(new StatsScene(app, back));
      case 'more':
        app.beep('confirm');
        return openMore(app, back);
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
      const words = t().dead;
      s.centered(pet.name, 52);
      s.centered(words[pet.causeOfDeath ?? 'age'], 61);
      s.centered(words.line(ageInDays(pet), this.app.save.generation), 70);
      if (beat % 2 === 0) s.centered(words.newEgg, 83);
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
    const words = t().say;
    if (pet.stage === 'dead') return words.dead;
    const selected = this.selected >= 0 ? words.selected(t().menu[MENU[this.selected]!]) : '';
    if (pet.stage === 'egg') return words.egg + selected;
    const facts = [
      pet.sleep !== 'awake' && words.asleep,
      pet.sick && words.sick,
      pet.tantrum > 0 && words.tantrum,
      pet.hunger < 25 && words.hungry,
      pet.happy < 25 && words.unhappy,
      pet.energy < 15 && words.tired,
      pet.poops > 0 && words.poops(pet.poops),
    ].filter(Boolean);
    return words.pet(t().stages[pet.stage], pet.name, facts.join(', ')) + selected;
  }
}

function openMore(app: App, back: () => void, index = 0): void {
  const words = t().list;
  app.go(new ListScene(app, words.more, back, [
    { label: words.album, run: () => app.go(new AlbumScene(app, () => openMore(app, back, 0))) },
    {
      label: words.name,
      run: () => {
        if (app.pet.stage !== 'egg') return app.openName();
        app.say(t().refusals['STILL AN EGG']);
        app.beep('refuse');
      },
    },
    { label: words.share, run: () => app.openShare() },
    { label: words.settings, run: () => { app.beep('confirm'); openSettings(app, () => openMore(app, back, 3)); } },
  ], index));
}

function openSettings(app: App, back: () => void, index = 0): void {
  const words = t().list;
  app.go(new ListScene(app, words.settings, back, [
    {
      label: words.sound,
      note: () => (app.save.muted ? words.off : words.on),
      run: () => { app.update({ muted: !app.save.muted }); app.beep('confirm'); },
    },
    {
      label: words.shell,
      note: () => t().shells[app.save.shell],
      run: () => {
        const next = (SHELLS.indexOf(app.save.shell) + 1) % SHELLS.length;
        app.update({ shell: SHELLS[next]! });
        app.beep('confirm');
      },
    },
    {
      label: words.language,
      note: () => LANGUAGE_NAMES[app.save.language],
      run: () => {
        app.update({ language: app.save.language === 'fi' ? 'en' : 'fi' });
        app.beep('confirm');
        openSettings(app, back, 2); // again, in the new language
      },
    },
    { label: words.backup, run: () => app.openBackup() },
  ], index));
}

interface ListItem { label: string; note?: () => string; run: () => void }

/** How many items fit; longer lists scroll. */
const LIST_ROWS = 5;

class ListScene implements Scene {
  constructor(
    private readonly app: App,
    private readonly title: string,
    private readonly back: () => void,
    private readonly items: ListItem[],
    private index = 0,
  ) {}

  press(button: Button): void {
    if (button === 'B') return this.items[this.index]!.run();
    this.app.beep('click');
    if (button === 'C') return this.back();
    this.index = (this.index + 1) % this.items.length;
  }

  tick(): void {}

  draw(s: Screen): void {
    const scrolls = this.items.length > LIST_ROWS;
    s.centered(scrolls ? `${this.title} ${this.index + 1}/${this.items.length}` : this.title, 6);
    s.rect(4, 14, WIDTH - 8, 1);
    const first = Math.max(0, this.index - LIST_ROWS + 1);
    this.items.slice(first, first + LIST_ROWS).forEach((item, i) => {
      const y = 22 + i * 13;
      s.text(item.label, 14, y);
      const note = item.note?.() ?? '';
      s.text(note, 90 - note.length * 4, y);
      if (first + i === this.index) s.invert(6, y - 3, WIDTH - 12, 11);
    });
    s.centered(t().keys.list, 87);
  }

  describe(): string {
    const { label, note } = this.items[this.index]!;
    return t().say.menu(this.title, `${label}${note ? ` ${note()}` : ''}`);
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
    return t().say.eating;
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
    s.centered(t().swish, 40);
  }
  describe(): string {
    return t().say.cleaning;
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
    return this.before.stage === 'egg' ? t().say.hatched : t().say.grew;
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
    s.centered(t().away.title, 6);
    s.centered(this.report.duration, 15);
    s.rect(4, 23, WIDTH - 8, 1);
    this.report.lines.forEach((line, i) => s.text(line, 40, 32 + i * 10));
    drawPet(s, this.app.pet, 19, 76, { scale: 2 });
    s.centered(t().keys.any, 86);
  }

  describe(): string {
    return t().say.away(this.report.duration, this.report.lines.join(', '));
  }
}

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
    const words = t().album;
    const model = { ...newEgg(0, 0), happy: 80 };
    const form = ALBUM[this.page];
    if (form) {
      const known = forms.includes(form);
      return {
        title: `${words.title} ${this.page + 1}/${ALBUM.length}`,
        model: known ? { ...model, ...stageOf(form) } : null,
        lines: [known ? t().forms[form].name : '???', t().forms[form].hint],
      };
    }
    const pet = past[this.page - ALBUM.length]!;
    return {
      title: pet.name ? words.named(pet.name, pet.generation) : words.past(pet.generation),
      model: { ...model, stage: pet.stage, teenForm: pet.teenForm, form: pet.form },
      lines: [
        formName(pet),
        words.end(pet.days, pet.cause),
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
    s.centered(t().keys.album, 86);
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
    const keys = ['hunger', 'happy', 'energy', 'hygiene', 'health', 'discipline'] as const;
    return keys.map((key) => [t().stats.bars[key], this.app.pet[key]]);
  }

  /** Whole days only: an exact age would give away when it grows. */
  private age(): string {
    return t().days(ageInDays(this.app.pet));
  }

  /** Deliberately vague, so growing up stays a surprise. */
  private nextStage(): string {
    const words = t().stats;
    const minutes = minutesToNextStage(this.app.pet);
    if (minutes === null) return words.grown;
    if (minutes > 24 * 60) return words.notSoon;
    if (minutes > 6 * 60) return words.inAWhile;
    return minutes > 60 ? words.soon : words.anyMoment;
  }

  draw(s: Screen): void {
    const { pet, save } = this.app;
    if (this.page === 0) {
      s.centered(t().stats.title, 5);
      this.bars().forEach(([label, value], i) => {
        const y = 16 + i * 11;
        s.text(label, 5, y + 1);
        s.frame(33, y, 58, 7);
        s.rect(35, y + 2, Math.round((value / 100) * 54), 3);
      });
    } else {
      s.centered(t().stats.about, 5);
      const { rows: words } = t().stats;
      const rows = [
        [words.name, pet.name || '-'],
        [words.stage, t().stages[pet.stage]],
        [words.age, this.age()],
        [words.grows, this.nextStage()],
        [words.number, `${save.generation}`],
      ];
      rows.forEach(([label, value], i) => {
        s.text(label!, 8, 20 + i * 12);
        s.text(value!, 48, 20 + i * 12);
      });
    }
    s.centered(t().keys.stats, 86);
  }

  describe(): string {
    if (this.page === 1) {
      const { name, stage } = this.app.pet;
      return t().say.about(name, t().stages[stage], this.age(), this.nextStage());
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
    s.centered(t().games[this.game.id].title, 8);
    s.rect(4, 17, WIDTH - 8, 1);
    t().games[this.game.id].help.forEach((line, i) => s.centered(line, 28 + i * 11));
    s.centered(t().keys.help, 86);
  }

  describe(): string {
    const { title, help } = t().games[this.game.id];
    return t().say.help(title, help.join(' '));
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
    return t().say.playing(t().games[this.game.id].title);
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
    s.centered(this.won ? t().result.win : t().result.lose, 10, 2);
    s.centered(t().result.score(this.score), 27);
    if (this.record && Math.floor(this.time / 300) % 2 === 0) s.centered(t().result.best, 36);
    const bounce = this.won && Math.floor(this.time / 250) % 2 ? 4 : 0;
    drawPet(s, this.app.pet, 48, 78 - bounce, { mood: this.won ? 'happy' : 'sad', scale: 2 });
    if (this.time > 500) s.centered(t().keys.any, 86);
  }

  describe(): string {
    return t().say.result(this.won, this.score, this.record);
  }
}
