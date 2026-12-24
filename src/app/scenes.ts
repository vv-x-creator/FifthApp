import { LANGUAGE_NAMES, t, type GameId } from '../i18n';
import { burstAt, countedScore, departsAt, FAREWELL, HATCH, LEAP, RECORD, STAND, type Moment } from '../display/moments';
import { drawPet, petPixels } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { CROWN, ICONS, MEAL, SHELF_SPRITES, SNACK } from '../display/sprites';
import { drawFall } from '../display/weather';
import { TOWNS, TRICKS } from '../family/protocol';
import { knownTricks } from '../tricks';
import { openTricks } from './tricks';
import { openSitters } from '../family/stay';
import { thumbnail } from '../art';
import { openShortcuts } from './shortcuts';
import type { BoardId } from '../family/protocol';
import { openFamily } from '../family/scenes';
import { boardTitle, GAMES, isUnlocked } from '../games';
import type { Button, GameSession, MiniGame } from '../games/types';
import { drawRoom } from '../display/room';
import { LOSS_COINS, WIN_COINS } from '../sim/config';
import { ageInDays, drunkenness, inheritanceOfTwo, isAlive, isHungover, minutesToNextStage, needsAttention, newEgg, rewardPlay, stageAtAge, TEEN_FORMS, type AdultForm, type Pet, type TeenForm } from '../sim/pet';
import { makeRng } from '../sim/rng';
import { BOOK_ITEMS } from '../book';
import { openBook } from './book';
import { drawFeast, drawLife, drawWinter } from './antics';
import { CleanScene, EatScene, MedicineScene, ScoldScene, SleepScene } from './care';
import { CareScene } from '../family/stay';
import { DailyScene } from './daily';
import { openHome } from './home';
import { birthdayText } from '../family/feast';
import { YearScene, yearToReview } from './year';
import { WhatsNewScene } from './whats-new';
import { IntroScene } from './intro';
import { PhotosScene } from './photos';
import { HolidayHelpScene } from './holiday';
import { barIsOpen, openBar } from './bar';
import { morning } from './adult-life';
import { BigMoment } from './interlude';
import { seasonalFood, seasonAt } from './seasons';
import { treats } from './party';
import { guestPet } from '../family/guest';
import { GiftsScene } from './gifts';
import { TreeScene } from './tree';
import { tuneOfDay, type TuneName } from './music';
import { isChristmas, WardrobeScene } from './wardrobe';
import type { App } from './app';
import type { AwayReport } from './away';
import { formName } from './forms';
import { ALBUM, SHELLS } from './save';
import type { SoundName } from './sound';

export interface Scene {
  /** The melody that goes with it, null for silence. Without this, whatever is playing goes on. */
  readonly tune?: TuneName | null;
  /** True while interrupting would spoil something, such as a game. */
  readonly busy?: boolean;
  /** Set while the page around the toy should join in. */
  readonly moment?: Moment;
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

  get tune(): TuneName | null {
    const { pet } = this.app;
    if (pet.sleep !== 'awake' || pet.sick || pet.stage === 'dead') return null;
    return tuneOfDay(seasonAt(this.app.now()), isChristmas(this.app.now()));
  }

  /** How long the pet has been left to itself here, in milliseconds. */
  get lingered(): number {
    return this.time;
  }

  /** True while the player is going through the icons. */
  get choosing(): boolean {
    return this.selected >= 0;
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
    } else if (app.pet.stage !== 'egg') {
      openShortcuts(app, this, () => app.home());
    }
  }

  choose(item: MenuItem): void {
    const { app } = this;
    const back = () => app.go(new HomeScene(app, this.selected));
    switch (item) {
      case 'feed': {
        app.beep('confirm');
        const feast = seasonalFood(app.now());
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
          ...(feast && isAlive(app.pet) ? [{ label: t().list[feast.word], run: () => { if (app.do('feast')) app.go(new EatScene(app, feast.plate, back)); } }] : []),
          ...treats(app, back),
        ]));
      }
      case 'play': {
        app.beep('confirm');
        return app.go(new ListScene(app, t().list.play, back, [...GAMES.map((game) =>
          isUnlocked(game, app.pet.stage)
            ? {
                label: t().games[game.id].title,
                note: () => String(app.save.highScores[game.id] ?? 0),
                run: () => app.go(new HelpScene(app, game, back)),
              }
            : { label: '????', run: () => { app.say(t().notices.whenOlder); app.beep('refuse'); } },
        ), ...(barIsOpen(app) ? [{ label: t().bar.title, run: () => { app.beep('confirm'); openBar(app, back); } }] : [])]));
      }
      case 'clean': {
        const { poops } = app.pet;
        if (app.do('clean')) app.go(new CleanScene(app, poops, back));
        return;
      }
      case 'sleep':
      case 'medicine': {
        const wasAsleep = app.pet.sleep !== 'awake';
        if (app.do(item)) app.go(item === 'medicine' ? new MedicineScene(app, back) : new SleepScene(app, wasAsleep, back));
        return;
      }
      case 'scold': {
        const deserved = app.pet.tantrum > 0;
        if (app.do('scold')) app.go(new ScoldScene(app, deserved, back));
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
      s.centered(words.line(ageInDays(pet), this.app.save.generation), 69);
      const [trait] = inheritanceOfTwo(pet, this.app.save.egg.nest);
      if (trait) s.centered(t().tree.passes(t().tree.traits[trait]), 78);
      if (beat % 2 === 0) s.centered(words.newEgg, 88);
      return;
    }

    drawIcons(s, this.app, this.selected);
    s.rect(0, FLOOR, WIDTH, 1);
    const winter = isChristmas(this.app.now());
    const guests = this.app.family?.guests ?? [];
    const guest = guests.find(({ pet }) => needsAttention(pet)) ?? guests[0];
    const visitors = this.app.family?.visitors ?? [];
    // The right-hand corner holds one thing at a time. The tree gives way to what the player has put there.
    const free = pet.poops === 0 && !guest && !visitors.length;
    const { placed } = this.app.save.home;
    const { sky } = this.app;
    // Seen through the window. A home without one, or any wallpaper, is out in the open.
    if (sky && !placed.some((item) => ['window', 'stripes', 'dots', 'stars', 'bricks'].includes(item)) && !(winter && sky.kind === 'snow')) drawFall(s, sky.kind, this.time, 0, WIDTH, 17, FLOOR);
    drawRoom(s, placed, FLOOR, this.time, this.app.now(), free, sky);
    const { shown } = this.app.save;
    if (shown) {
      if (shown.art) {
        s.frame(1, 17, 18, 18);
        s.sprite(thumbnail(shown.art), 2, 18);
      } else {
        s.rect(1, 25, 13, 9, false);
        s.sprite(SHELF_SPRITES[shown.kind], 3, 25);
        s.rect(1, 34, 13, 2);
      }
    }
    s.rect(0, FLOOR, WIDTH, 1);
    const feast = seasonAt(this.app.now());
    if (feast) drawFeast(s, feast, this.time, FLOOR, !placed.some((item) => ['bookshelf', 'sofa', 'bed', 'piano', 'fireplace'].includes(item)));
    if (winter) drawWinter(s, this.time, FLOOR, free && !placed.some((item) => ['plant', 'lamp', 'aquarium', 'tv'].includes(item)), !sky || sky.kind === 'snow');
    if (pet.stage === 'egg') {
      drawPet(s, pet, 48 + [0, 1, 0, -1][beat % 4]!, FLOOR, { scale: 2 });
      return;
    }

    // Visitors and a pet in care take turns in the corner.
    const turn = Math.floor(this.time / 6000) % (visitors.length + (guest ? 1 : 0) || 1);
    const visitor = visitors[turn];
    if (visitor) {
      const here = this.app.now() - visitor.since;
      const arrived = Math.min(1, here / 1500);
      drawPet(s, guestPet(visitor.member), 85 + Math.round((1 - arrived) * 24), FLOOR - (arrived < 1 ? Math.floor(here / 160) % 2 * 2 : (beat + 1) % 2), { mood: 'happy', look: -1 });
    } else if (guest && pet.poops === 0) {
      // A relative's pet in the corner, calling if it needs something.
      drawPet(s, guest.pet, 85, FLOOR);
      if (needsAttention(guest.pet) && beat % 2) s.sprite(ICONS.attention, 80, 45);
    }
    drawLife(s, pet, this.time, FLOOR, winter, morning(this.app));
    if (visitor && (this.time % 6000 < 3500 || this.selected < 0)) {
      // Their name, and which button does something with them.
      const nick = this.time % 6000 < 3500 ? visitor.member.nick : t().acts.hint;
      const x = WIDTH - nick.length * 4;
      s.rect(x - 1, 49, WIDTH - x + 1, 7, false);
      s.text(nick, x, 50);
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
      drunkenness(pet) !== 'sober' && words[drunkenness(pet) === 'tipsy' ? 'tipsy' : 'drunk'],
      isHungover(pet) && words.hungover,
      pet.hunger < 25 && words.hungry,
      pet.happy < 25 && words.unhappy,
      pet.energy < 15 && words.tired,
      pet.poops > 0 && words.poops(pet.poops),
    ].filter(Boolean);
    const visitors = (this.app.family?.visitors ?? []).map(({ member }) => ` ${t().family.here(member.nick)}.`).join('');
    return words.pet(t().stages[pet.stage], pet.name, facts.join(', ')) + visitors + selected;
  }
}

export function openMore(app: App, back: () => void, index = 0): void {
  const words = t().list;
  const guests = app.family?.guests ?? [];
  // Pets in the player's care come first, and move the rest down.
  const openAt = (row: number) => () => openMore(app, back, row + guests.length);
  const { daily } = app.save;
  app.go(new ListScene(app, words.more, back, [
    ...guests.map(({ id, nick, pet }, i) => ({
      label: t().stay.guest(pet.name || nick),
      run: () => { app.beep('confirm'); app.go(new CareScene(app, app.family!, id, () => openMore(app, back, i))); },
    })),
    {
      label: t().daily.menu,
      note: () => (daily.day === app.today && daily.tasks.length ? `${daily.done.length}/${daily.tasks.length}` : ''),
      run: () => { app.beep('confirm'); app.go(new DailyScene(app, openAt(0))); },
    },
    ...(app.family ? [{ label: t().family.title, run: () => openFamily(app, app.family!, openAt(1)) }] : []),
    ...(app.onHoliday ? [] : [{
      label: t().home.title,
      run: () => { app.beep('confirm'); openHome(app, openAt(app.family ? 2 : 1)); },
    }]),
    { label: words.own, run: () => { app.beep('confirm'); openOwn(app, openAt((app.family ? 2 : 1) + (app.onHoliday ? 0 : 1))); } },
    { label: words.settings, run: () => { app.beep('confirm'); openSettings(app, openAt((app.family ? 3 : 2) + (app.onHoliday ? 0 : 1))); } },
  ], index));
}

/** The pet itself: what it wears, what it's called, and what there is to remember. */
function openOwn(app: App, back: () => void, index = 0): void {
  const words = t().list;
  const openAt = (row: number) => () => openOwn(app, back, row);
  const refuseEgg = () => {
    app.say(t().refusals['STILL AN EGG']);
    app.beep('refuse');
  };
  app.go(new ListScene(app, words.own, back, [
    {
      label: t().wardrobe.title,
      run: () => {
        if (!isAlive(app.pet)) return refuseEgg();
        app.beep('confirm');
        app.go(new WardrobeScene(app, openAt(0)));
      },
    },
    { label: t().tricks.title, note: () => (isAlive(app.pet) ? `${knownTricks(app.pet).length}/${TRICKS.length}` : ''), run: () => { if (!isAlive(app.pet)) return refuseEgg(); app.beep('confirm'); openTricks(app, openAt(1)); } },
    { label: words.album, run: () => { app.beep('confirm'); openAlbum(app, openAt(2)); } },
    { label: words.name, run: () => (app.pet.stage === 'egg' ? refuseEgg() : app.openName()) },
    ...(app.onHoliday ? [] : [{ label: t().holiday.title, run: () => { app.beep('confirm'); app.go(new HolidayHelpScene(app, openAt(4))); } }]),
    ...(app.save.family && app.family ? [{ label: t().stay.menu, run: () => openSitters(app, app.family!, openAt(app.onHoliday ? 4 : 5)) }] : []),
  ], index));
}

/** Everything there is to look back on. */
function openAlbum(app: App, back: () => void, index = 0): void {
  const again = (at: number) => () => openAlbum(app, back, at);
  const show = (make: (done: () => void) => Scene, at: number) => () => { app.beep('confirm'); app.go(make(again(at))); };
  const review = yearToReview(app.save, app.now());
  app.go(new ListScene(app, t().list.album, back, [
    { label: t().photos.title, note: () => String(app.save.photos.length || ''), run: show((done) => new PhotosScene(app, done), 0) },
    { label: t().album.forms, note: () => `${app.save.forms.length}/${ALBUM.length}`, run: show((done) => new AlbumScene(app, done), 1) },
    { label: t().book.title, note: () => `${BOOK_ITEMS.filter((item) => app.save.book[item]).length}/${BOOK_ITEMS.length}`, run: () => { app.beep('confirm'); openBook(app, again(2)); } },
    { label: t().shelf.title, note: () => String(app.save.gifts.length || ''), run: show((done) => new GiftsScene(app, done), 3) },
    { label: t().tree.title, run: show((done) => new TreeScene(app, done), 4) },
    ...(review ? [{ label: t().year.title(review.of), run: show((done) => new YearScene(app, review, done), 5) }] : []),
    { label: t().list.share, run: () => app.openShare() },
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
      label: words.music,
      note: () => (app.save.music ? words.on : words.off),
      run: () => { app.update({ music: !app.save.music }); app.beep('confirm'); },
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
        openSettings(app, back, 3); // again, in the new language
      },
    },
    ...(app.weather ? [{
      label: t().weather.title,
      note: () => (app.save.town ? t().weather.towns[app.save.town] : words.off),
      run: () => {
        const town = [...TOWNS, null][app.save.town ? TOWNS.indexOf(app.save.town) + 1 : 0]!;
        app.update({ town });
        void app.weather!.update();
        if (town) app.say(t().weather.source);
        app.beep('confirm');
      },
    }] : []),
    { label: words.backup, run: () => app.openBackup() },
    ...(app.notifier ? [{
      label: words.notify,
      note: () => (app.notifier!.on ? words.on : words.off),
      run: () => app.openNotify(),
    }] : []),
    // Looks the same whatever the answer was, so that nobody learns there's something to gain.
    { label: words.age, run: () => app.openAge() },
    { label: words.help, run: () => { app.beep('confirm'); app.go(new IntroScene(app, () => openSettings(app, back, 6 + (app.notifier ? 1 : 0) + (app.weather ? 1 : 0)))); } },
    { label: t().whatsNew.menu, run: () => { app.beep('confirm'); app.go(new WhatsNewScene(app, () => openSettings(app, back, 7 + (app.notifier ? 1 : 0) + (app.weather ? 1 : 0)))); } },
    { label: t().feast.mine, note: () => (app.save.birthday ? birthdayText(app.save.birthday) : ''), run: () => app.openBirthday() },
  ], index));
}

export interface ListItem { label: string; note?: () => string; run: () => void }

/** How many items fit; longer lists scroll. */
const LIST_ROWS = 5;

export class ListScene implements Scene {
  constructor(
    private readonly app: App,
    private readonly title: string,
    private readonly back: () => void,
    private readonly items: ListItem[],
    private index = 0,
  ) {
    this.index = Math.min(index, items.length - 1);
  }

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
    return t().say.menu(this.title, [label, note?.()].filter(Boolean).join(' '));
  }
}

/** The empty screen while the pet is out over the page. */
export function drawAbsence(s: Screen, time: number): void {
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + 0.2;
    const from = 8 + ((time / 40 + i * 5) % 34);
    for (let d = 0; d < 6; d++) s.set(48 + Math.cos(angle) * (from + d), 48 + Math.sin(angle) * (from + d));
  }
}

/** Hatching or growing up: the pet leaps out of the screen and comes back changed. */
export class GrowScene extends BigMoment {
  private readonly kind: 'hatch' | 'grow';
  private readonly burst: number;

  constructor(app: App, private readonly before: Pet, private readonly after: Pet, done: () => void) {
    const kind = before.stage === 'egg' ? 'hatch' : 'grow';
    const burst = burstAt(kind);
    super(app, burst + LEAP.end, [
      ...(kind === 'hatch' ? HATCH.cracks.map((at): [number, SoundName] => [at, 'crack']) : [[0, 'charge'] as [number, SoundName]]),
      [burst, 'burst'],
      [burst + LEAP.up, 'grow'],
      [burst + LEAP.landed, 'land'],
    ], done);
    this.kind = kind;
    this.burst = burst;
  }

  get moment(): Moment {
    return { kind: this.kind, time: this.time, before: this.before, after: this.after };
  }

  draw(s: Screen): void {
    const { time, before, after, app } = this;
    const { x, floor, scale } = STAND;
    const since = time - this.burst;
    if (since < 0) {
      if (this.kind === 'hatch') {
        const cracks = HATCH.cracks.filter((at) => time >= at).length;
        drawPet(s, before, x + (Math.floor(time / 180) % 2 ? cracks : -cracks) / 2, floor, { scale });
        // A zigzag that gets longer with every crack.
        for (let i = 0; i < cracks * 9; i++) s.rect(x - 13 + i, floor - 16 + Math.abs((i % 6) - 3), 1, 2);
      } else {
        // Only a shadow of what's coming, to keep it a surprise.
        if (Math.floor(time / 200) % 3 === 2) for (const p of petPixels(after)) s.rect(x + p.x * scale, floor + p.y * scale, scale, scale);
        else drawPet(s, before, x, floor, { mood: 'neutral', scale });
      }
      return;
    }
    if (app.bigMoments && since < LEAP.landed) {
      return drawAbsence(s, since);
    }
    const landed = since - LEAP.landed;
    const hop = landed > 300 && Math.floor(landed / 200) % 2 ? 2 : 0;
    drawPet(s, after, x, floor - hop, { mood: 'happy', scale });
    s.centered(this.describe().toUpperCase(), 72);
    if (after.stage !== 'baby') s.centered(formName(after), 82);
  }

  describe(): string {
    return this.kind === 'hatch' ? t().say.hatched : t().say.grew;
  }
}

/** Celebrates beating a high score, before the usual result. */
export class RecordScene extends BigMoment {
  readonly busy = true;

  constructor(
    app: App,
    private readonly id: GameId | BoardId,
    private readonly previous: number,
    private readonly score: number,
    /** Also the best in the family. */
    private readonly first: boolean,
    done: () => void,
  ) {
    // One tick per point, but never so many that they blur together.
    const ticks = Math.min(10, score - previous);
    const counting = RECORD.counted - RECORD.count;
    super(app, RECORD.end, [
      [0, 'burst'],
      ...Array.from({ length: ticks }, (_, i): [number, SoundName] => [RECORD.count + (counting * i) / ticks, 'click']),
      [RECORD.counted, 'fanfare'],
      [RECORD.landed, 'land'],
    ], done);
  }

  get moment(): Moment {
    const { time, previous, score } = this;
    return { kind: 'record', time, pet: this.app.pet, previous, score, title: boardTitle(this.id), words: this.words };
  }

  private get words(): string {
    return this.first ? t().result.first : t().result.best;
  }

  draw(s: Screen): void {
    if (this.app.bigMoments && this.time < RECORD.landed) return drawAbsence(s, this.time);
    s.centered(this.words, 8);
    s.centered(String(countedScore(this.time, this.previous, this.score)), 18, 3);
    const hop = Math.floor(this.time / 200) % 2 ? 3 : 0;
    drawPet(s, this.app.pet, 48, 86 - hop, { mood: 'happy', scale: 2 });
    const top = Math.min(...petPixels(this.app.pet).map((p) => p.y));
    if (this.time > RECORD.crowned) s.sprite(CROWN, 39, 86 - hop + top * 2 - CROWN.length * 2, 2);
  }

  describe(): string {
    return t().say.record(boardTitle(this.id), this.score) + (this.first ? ` ${t().result.first}` : '');
  }
}

/** The pet's last sleep, after which it drifts away. */
export class FarewellScene extends BigMoment {
  private readonly pet: Pet;

  constructor(app: App, dead: Pet, done: () => void) {
    super(app, FAREWELL.end, [[FAREWELL.leaves, 'farewell']], done);
    this.pet = { ...dead, stage: stageAtAge(dead) };
  }

  get moment(): Moment {
    return { kind: 'farewell', time: this.time, pet: this.pet };
  }

  draw(s: Screen): void {
    const { x, floor, scale } = STAND;
    drawPet(s, this.pet, x, floor, { mood: 'asleep', scale });
    if (this.time > FAREWELL.leaves) {
      for (let py = 0; py < floor; py++) {
        for (let px = 0; px < WIDTH; px++) if (this.time > departsAt(px, py)) s.set(px, py, false);
      }
    }
    s.rect(24, floor, 48, 1);
    if (this.time > FAREWELL.words) {
      s.centered(t().farewell, 36);
      s.centered(this.pet.name, 46);
    }
  }

  describe(): string {
    return t().say.dead;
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
    if (button !== 'A') return this.back();
    this.page = (this.page + 1) % (ALBUM.length + this.app.save.past.length);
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
      model: { ...model, stage: pet.stage, teenForm: pet.teenForm, form: pet.form, traits: pet.traits },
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
    s.centered(t().keys.album2, 86);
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
        [words.trait, pet.stage !== 'egg' && pet.traits[0] ? t().tree.traits[pet.traits[0]] : '-'],
        [words.hobby, pet.hobby ? t().hobby.names[pet.hobby] : '-'],
      ];
      rows.forEach(([label, value], i) => {
        s.text(label!, 8, 16 + i * 10);
        s.text(value!, 48, 16 + i * 10);
      });
    }
    s.centered(t().keys.stats, 86);
  }

  describe(): string {
    if (this.page === 1) {
      const { name, stage, hobby, skill } = this.app.pet;
      return t().say.about(name, t().stages[stage], this.age(), this.nextStage()) + (hobby ? ` ${t().stats.rows.hobby}: ${t().hobby.names[hobby]}, ${t().hobby.levels[skill - 1]}.` : '');
    }
    return this.bars().map(([label, value]) => `${label} ${Math.round(value)}`).join(', ');
  }
}

/** A game played for a contest: who to tell the score, and where to go after the result. */
export interface Contest { done: (score: number) => void; next: () => void }

export class HelpScene implements Scene {
  constructor(private readonly app: App, private readonly game: MiniGame, private readonly back: () => void, private readonly contest?: Contest) {}

  /** A contest is about one round, so endless modes are out. */
  private get streak(): MiniGame['streak'] {
    return this.contest ? undefined : this.game.streak;
  }

  press(button: Button): void {
    const { app, game, back } = this;
    if (button === 'C') {
      app.beep('click');
      return back();
    }
    const mode = button === 'B' ? game : this.streak;
    if (mode && app.do('play')) app.go(new GameScene(app, mode, back, this.contest));
  }

  tick(): void {}

  draw(s: Screen): void {
    const { title, help } = t().games[this.game.id];
    const { streak } = this;
    s.centered(title, 8);
    s.rect(4, 17, WIDTH - 8, 1);
    help.forEach((line, i) => s.centered(line, 26 + i * 11));
    if (streak) s.centered(t().keys.streakBest(this.app.save.highScores[streak.id] ?? 0), 73);
    s.centered(streak ? t().keys.helpStreak : t().keys.help, 87);
  }

  describe(): string {
    const { title, help } = t().games[this.game.id];
    return t().say.help(title, help.join(' ')) + (this.streak ? t().say.helpStreak : '');
  }
}

/** A game or its endless version. */
interface Mode { id: GameId | BoardId; start: MiniGame['start']; pays?: number }

class GameScene implements Scene {
  readonly busy = true;
  /** Some games are about listening. */
  get tune(): TuneName | null {
    return this.mode.id === 'memory' || this.mode.id === 'rhythm' ? null : 'game';
  }

  private readonly session: GameSession;
  private overFor = 0;

  constructor(private readonly app: App, private readonly mode: Mode, private readonly back: () => void, private readonly contest?: Contest) {
    this.session = mode.start({
      rng: makeRng(Math.floor(Math.random() * 2 ** 31)),
      beep: app.beep,
      pet: app.pet,
      now: app.now(),
      caught: (fish) => app.collect(fish),
    });
  }

  press(button: Button): void {
    this.session.press(button);
  }

  tick(ms: number): void {
    const { result } = this.session;
    if (!result) {
      this.session.tick(ms);
      // Everything goes too fast for a drunk.
      const rush = { sober: 0, tipsy: 0.2, drunk: 0.5, out: 0.5 }[drunkenness(this.app.pet)];
      if (rush && !this.session.result) this.session.tick(ms * rush);
      return;
    }
    // Hold the final frame briefly so you can see what happened.
    if ((this.overFor += ms) < 700) return;
    const previous = this.app.save.highScores[this.mode.id] ?? 0;
    const first = this.app.isFamilyBest(this.mode.id, result.score);
    const record = this.app.recordScore(this.mode.id, result.score, result.won);
    this.app.setPet(rewardPlay(this.app.pet, result.won));
    const paid = result.won ? this.mode.pays ?? WIN_COINS : LOSS_COINS;
    this.app.update({ coins: this.app.save.coins + paid });
    this.contest?.done(result.score);
    const showResult = () => this.app.go(new ResultScene(this.app, result.score, result.won, record, this.contest?.next ?? this.back, paid));
    // A first try is always a record, so it has to be a win to count as one worth celebrating.
    if (record && (previous > 0 || result.won)) {
      this.app.go(new RecordScene(this.app, this.mode.id, previous, result.score, first, showResult));
    } else {
      this.app.beep(result.won ? 'good' : 'bad');
      showResult();
    }
  }

  draw(s: Screen): void {
    this.session.draw(s);
  }

  describe(): string {
    return t().say.playing(boardTitle(this.mode.id));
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
    private readonly paid: number,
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
    else {
      // The family's progress takes turns with what the game paid.
      const coins = t().life.coins(this.paid);
      s.centered(this.progress && Math.floor(this.time / 1500) % 2 ? this.progress : coins, 36);
    }
    const bounce = this.won && Math.floor(this.time / 250) % 2 ? 4 : 0;
    drawPet(s, this.app.pet, 48, 78 - bounce, { mood: this.won ? 'happy' : 'sad', scale: 2 });
    if (this.time > 500) s.centered(t().keys.any, 86);
  }

  /** Every win takes the family closer to its goal. */
  private get progress(): string {
    const challenge = this.won ? this.app.family?.challenge : null;
    return challenge ? t().challenge.progress(challenge.total, challenge.goal) : '';
  }

  describe(): string {
    return t().say.result(this.won, this.score, this.record) + ` ${t().life.coins(this.paid)}.` + (this.progress && ` ${this.progress}`);
  }
}
