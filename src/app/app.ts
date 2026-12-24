import { setLanguage, t, type GameId } from '../i18n';
import type { FamilyClient } from '../family/client';
import type { Vault } from './vault';
import type { WeatherClient } from '../weather';
import type { Weather } from '../family/protocol';
import { ActScene } from '../family/acts';
import { PresentScene } from '../family/present';
import { DrawingScene } from '../family/drawing';
import { turnYear, YearScene, yearToTell } from './year';
import type { YearReview } from './year-log';
import { FeastScene, nextFeast } from '../family/feast';
import { FrameScene } from '../family/contest';
import { LATEST_NEWS } from './releases';
import { WhatsNewScene } from './whats-new';
import { springNews } from '../family/spring-news';
import type { StoryBook } from '../family/story-book';
import type { Purpose, Sender } from '../family/wall-window';
import { CodeScene } from './remind';
import type { Notifier } from '../notify/client';
import { BOARDS, weekOf, type BoardId, type Stay } from '../family/protocol';
import { DuelScene, VerdictScene } from '../family/duel';
import { TriumphScene } from '../family/challenge';
import { TreasureScene } from './book';
import { AskScene, StayScene, ThanksScene } from '../family/stay';
import { FriendScene } from '../family/friends';
import { CupScene, PodiumScene } from '../family/cup';
import { favourScene } from '../family/news';
import { BallScene } from '../family/ball';
import { ReadScene } from '../family/cards';
import { MailScene } from '../family/scenes';
import { BuiltScene, WeekendScene } from '../family/weekend';
import type { WeekendKind } from '../family/protocol';
import { addTo, isFull, pageOf, type BookItem, type Place } from '../book';
import { nextSkill, practise } from '../hobby';
import { addPhoto, posing, type Photo, type PhotoKind } from '../photo';
import { sway } from '../display/dizzy';
import type { Screen } from '../display/screen';
import type { Button } from '../games/types';
import { act, advance, advanceInCare, drunkenness, isAlive, needsAttention, resume, withoutTreats, type Action, type HourOf, type Pet } from '../sim/pet';
import { nextTrouble } from './adult-life';
import { awayReport } from './away';
import { SkillScene } from './hobbies';
import { HolidayScene } from './holiday';
import type { TuneName } from './music';
import { TRIP_MS, TripScene } from './trip';
import { Interlude } from './interlude';
import { NewOutfitScene, nextOutfit } from './wardrobe';
import { nextTasks, DAILY_BONUS, DAILY_COINS } from './daily';
import { nextGeneration, remember, type Save, type TaskId } from './save';
import { AwayScene, FarewellScene, GrowScene, HomeScene, type Scene } from './scenes';
import type { SoundName } from './sound';
import { nextSurprise } from './surprises';

export interface AppDeps {
  save: Save;
  now: () => number;
  persist: (save: Save) => void;
  beep: (name: SoundName) => void;
  hourOf?: HourOf;
  /** Whether big moments may leave the pixel screen and use the whole page. */
  bigMoments?: () => boolean;
  /** Opens the window for joining or inviting family. */
  openFamily?: () => void;
  /** Opens the window for turning notifications on or off. */
  openNotify?: () => void;
  /** Opens the backup window, which needs real text fields. */
  openBackup?: () => void;
  /** Opens the window for naming the pet. */
  openName?: () => void;
  /** Opens the window that asks the player's age. */
  openAge?: () => void;
  /** Opens the window for telling the player's birthday. */
  openBirthday?: () => void;
  /** Opens the window for sharing a picture of the pet, one from the album, or a year. */
  openShare?: (what?: Photo | YearReview | StoryBook) => void;
  /** Opens the window for writing a message. */
  openWrite?: (send: Sender, purpose?: 'story') => void;
  /** Opens the window for drawing. */
  openDraw?: (purpose: Purpose, send: Sender) => void;
}

/** Owns the save and the current scene. All input, time and drawing pass through here. */
/** For filling a page of the collection book. */
const PAGE_COINS = 50;

export class App {
  private current!: Save;
  scene: Scene;
  /** Set where there is a family server to talk to. */
  family: FamilyClient | null = null;
  /** Set where there is a server to send notifications. */
  notifier: Notifier | null = null;
  /** Keeps the backup, unless there's no server. */
  vault: Vault | null = null;
  weather: WeatherClient | null = null;
  /** The real weather, if the player wants it and it's known. */
  get sky(): Weather | null {
    return this.weather?.current ?? null;
  }
  private notice: { text: string; ms: number } | null = null;
  /** News that needs no answer, along the bottom of the screen. */
  private banner: { text: string; ms: number } | null = null;
  private wasCalling = false;
  /** The melody last asked for, which goes on through scenes that don't mind. */
  private melody: TuneName | null = null;
  private time = 0;
  /** The pet as it was before growing up during a game, until that has been shown. */
  private grewFrom: Pet | null = null;

  constructor(private readonly deps: AppDeps) {
    this.save = deps.save;
    this.scene = new HomeScene(this);
    if (this.onHoliday) this.home();
    this.catchUp();
  }

  get save(): Save {
    return this.current;
  }

  /** The screen always speaks the save's language. */
  private set save(save: Save) {
    this.current = save;
    setLanguage(save.language);
  }

  get pet(): Pet {
    return this.save.pet;
  }

  get bigMoments(): boolean {
    return this.deps.bigMoments?.() ?? false;
  }

  /** How much the picture sways, in pixels. Only in adult mode. */
  get dizziness(): number {
    if (!this.save.adult || this.onHoliday || !isAlive(this.pet)) return 0;
    if (this.pet.sick) return 1.6;
    return { sober: 0, tipsy: 0.8, drunk: 2.4, out: 1.6 }[drunkenness(this.pet)];
  }

  /** The number of the calendar day where the phone is. */
  get today(): number {
    const d = new Date(this.now());
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  }

  now(): number {
    return this.deps.now();
  }

  beep = (name: SoundName): void => {
    if (!this.save.muted) this.deps.beep(name);
  };

  /** What should be playing just now. */
  get tune(): TuneName | null {
    const { tune } = this.scene;
    if (tune !== undefined) this.melody = tune;
    return this.save.muted || !this.save.music ? null : this.melody;
  }

  press(button: Button): void {
    this.catchUp();
    if (this.notice) {
      this.notice = null; // the first press only dismisses the message
      return;
    }
    this.scene.press(button);
  }

  tick(ms: number): void {
    this.time += ms;
    this.catchUp();
    if (this.notice && (this.notice.ms -= ms) <= 0) this.notice = null;
    if (this.banner && (this.banner.ms -= ms) <= 0) this.banner = null;
    this.planDay();
    const year = turnYear(this.save, this.now());
    if (year) this.update({ year });
    this.scene.tick(ms);
    this.showNews();
    if (this.grewFrom && this.scene instanceof HomeScene) this.showGrowth(this.grewFrom, () => this.home());
  }

  draw(screen: Screen): void {
    screen.clear();
    this.scene.draw(screen);
    // Menus stay still, so that they can be read.
    const lively = this.scene instanceof HomeScene || this.scene instanceof Interlude || this.scene.busy;
    if (lively && this.bigMoments) sway(screen, this.time, this.dizziness);
    if (this.banner) {
      screen.rect(0, 84, 96, 12, false);
      screen.centered(this.banner.text, 88);
      screen.invert(0, 85, 96, 11);
    }
    if (this.notice) {
      screen.frame(4, 38, 88, 17);
      screen.centered(this.notice.text, 44);
    }
  }

  /** A sentence describing the screen, for screen readers. */
  describe(): string {
    return this.notice?.text ?? this.scene.describe() + (this.banner ? ` ${this.banner.text}` : '');
  }

  go(scene: Scene): void {
    this.scene = scene;
  }

  /** On the home screen with nothing going on, so a window may open without interrupting. */
  get idle(): boolean {
    return this.scene instanceof HomeScene && !this.scene.choosing && !this.notice && !this.grewFrom;
  }

  home(): void {
    this.go(this.save.stay ? new StayScene(this) : this.save.trip ? new TripScene(this) : this.onHoliday ? new HolidayScene(this) : new HomeScene(this));
  }

  get onHoliday(): boolean {
    return this.save.holiday !== null;
  }

  startHoliday(): void {
    this.update({ holiday: this.now() });
    this.tellServer();
  }

  /** Away for a few hours, like a short holiday. Once a day, and it comes home by itself. */
  startTrip(to: Place): void {
    this.update({ holiday: this.now(), trip: { to, until: this.now() + TRIP_MS, card: false }, tripped: this.today });
    this.tellServer();
  }

  /** After a stay with a relative the pet's needs are as they left them. Everything else is as it was. */
  endHoliday(stay: Stay | null = null): void {
    if (!this.onHoliday) return;
    const now = this.now();
    let { pet } = this;
    if (stay?.status === 'returned' || stay?.status === 'ended') {
      // It slept off any party there.
      pet = { ...withoutTreats(pet), toy: pet.toy, ...stay.needs, upset: stay.needs.sick ? pet.upset : 0 };
      if (stay.status === 'ended') pet = { ...advanceInCare(pet, Math.min(now, stay.at), this.deps.hourOf), tantrum: this.pet.tantrum };
    }
    this.update({ pet: resume(pet, now), holiday: null, stay: null, trip: null });
    this.home();
    this.tellServer();
  }

  /** Relatives see what the pet looks like now. */
  tellFamily(): void {
    void this.family?.sync();
  }

  /** Relatives see who is away, and reminders stop or start again. */
  private tellServer(): void {
    void this.family?.sync();
    void this.notifier?.update();
  }

  say(text: string): void {
    this.notice = { text, ms: 1600 };
  }

  setPet(pet: Pet): void {
    this.update({ pet });
  }

  update(changes: Partial<Save>): void {
    this.save = { ...this.save, ...changes };
    this.deps.persist(this.save);
  }

  /** Names the pet, also in the photos taken before it had one. */
  rename(name: string): void {
    const { pet, generation, photos } = this.save;
    this.update({ pet: { ...pet, name }, photos: photos.map((p) => (p.generation === generation ? { ...p, pet: { ...p.pet, name } } : p)) });
  }

  /** Puts a big moment in the album. */
  photograph(kind: PhotoKind, guests: Pet[] = [], thing?: WeekendKind): void {
    const { photos, generation, pet } = this.save;
    // A visitor may have been replaced by an egg since it came by.
    const there = ({ stage }: Pet) => stage !== 'egg' && stage !== 'dead';
    if (!there(pet)) return;
    this.update({ photos: addPhoto(photos, { kind, day: this.today, generation, pet: posing(pet), guests: guests.filter(there).map(posing), ...(thing && { thing }) }) });
  }

  /** Gives a hatched pet its tasks for the day. Yesterday's are forgotten, done or not. */
  private planDay(): void {
    const { pet, daily } = this.save;
    if (daily.day === this.today || pet.stage === 'egg' || !isAlive(pet) || this.onHoliday) return;
    this.update({ daily: { day: this.today, tasks: nextTasks(this), done: [] } });
  }

  /** Puts something in the collection. True if it's the first of its kind. */
  collect(item: BookItem): boolean {
    const { book } = this.save;
    const page = pageOf(item);
    const after = addTo(book, item);
    const done = isFull(after, page) && !isFull(book, page);
    this.update({ book: after, ...(done && { coins: this.save.coins + PAGE_COINS }) });
    if (done) {
      this.banner = { text: t().book.full(PAGE_COINS), ms: 5000 };
      this.beep('fanfare');
    }
    return !book[item];
  }

  /** Ticks off a task, if this was one of today's. */
  did(deed: TaskId | 'throw'): void {
    const learned = practise(this.pet, deed);
    if (learned !== this.pet) this.setPet(learned);
    const { daily, coins } = this.save;
    if (daily.day !== this.today || !daily.tasks.includes(deed as TaskId) || daily.done.includes(deed as TaskId)) return;
    const done = [...daily.done, deed as TaskId];
    const all = done.length === daily.tasks.length;
    const paid = DAILY_COINS + (all ? DAILY_BONUS : 0);
    this.update({ daily: { ...daily, done }, coins: coins + paid });
    this.banner = { text: (all ? t().daily.allDone : t().daily.oneDone)(paid), ms: 3000 };
    this.beep('good');
  }

  openShare(what?: Photo | YearReview | StoryBook): void {
    this.deps.openShare?.(what);
  }

  openBirthday(): void {
    this.deps.openBirthday?.();
  }

  openWrite(send: Sender, purpose?: 'story'): void {
    this.deps.openWrite?.(send, purpose);
  }

  openDraw(purpose: Purpose, send: Sender): void {
    this.deps.openDraw?.(purpose, send);
  }

  openAge(): void {
    this.deps.openAge?.();
  }

  /** Turns adult mode on or off, without a word: children shouldn't learn that it exists. Off, it leaves no trace. */
  setAdult(adult: boolean): void {
    const pet = adult ? this.pet : withoutTreats(this.pet);
    // Adult life starts over, and not at once.
    this.update({ adult, pet, life: { day: 0, month: 0 } });
  }

  openName(): void {
    this.deps.openName?.();
  }

  openFamily(): void {
    this.deps.openFamily?.();
  }

  openNotify(): void {
    this.deps.openNotify?.();
  }

  openBackup(): void {
    this.deps.openBackup?.();
  }

  /** Replaces everything with a backup. The pet then catches up on the time since. */
  restore(save: Save): void {
    this.grewFrom = null;
    // Whose phone this is decides about adult mode.
    const adult = this.save.adult ?? save.adult;
    this.update({ ...save, language: this.save.language, adult, pet: adult ? save.pet : withoutTreats(save.pet) });
    this.home();
  }

  /** Takes over a save written by another tab. */
  adopt(save: Save): void {
    this.grewFrom = null;
    this.save = save;
    this.home();
  }

  /** Tries an action; says why if the pet refuses. */
  do(action: Action): boolean {
    const { pet, refused } = act(this.pet, action);
    if (refused) {
      this.say(t().refusals[refused]);
      this.beep('refuse');
      return false;
    }
    this.setPet(pet);
    this.beep('confirm');
    if (action === 'meal' || action === 'clean' || action === 'sauna') this.did(action);
    return true;
  }

  /** Whether this score puts the player ahead of the whole family. */
  isFamilyBest(id: string, score: number): boolean {
    return this.family?.isFirst(id as BoardId, score) ?? false;
  }

  recordScore(gameId: string, score: number, won = false): boolean {
    // An endless version counts as its game.
    const game = gameId.replace('-streak', '') as GameId;
    this.did(`play:${game}`);
    if (won) this.did(`win:${game}`);
    this.family?.played(BOARDS.includes(gameId as BoardId) ? gameId as BoardId : null, score, won);
    this.update({ year: { ...this.save.year, games: this.save.year.games + 1 } });
    const best = this.save.highScores[gameId] ?? 0;
    if (score <= best) return false;
    this.update({ highScores: { ...this.save.highScores, [gameId]: score } });
    return true;
  }

  newEgg(): void {
    this.update(nextGeneration(this.save, this.now()));
    this.home();
  }

  /** Relatives who came by, a goal reached together and new outfits are shown one at a time, when nothing else is going on. */
  private showNews(): void {
    // The beach is a fine place to put on sunglasses, but visitors wait at home.
    const relaxing = this.scene instanceof HolidayScene && this.scene.settled && !this.notice;
    if ((!this.idle && !relaxing) || !isAlive(this.pet)) return;
    // After an update, before anything else.
    if (this.save.introduced && this.save.caughtUp < LATEST_NEWS) return this.go(new WhatsNewScene(this, () => this.home(), this.save.caughtUp));
    const arrival = relaxing ? null : this.family?.nextArrival();
    if (arrival) {
      this.say(t().family.here(arrival.nick));
      return this.beep('good');
    }
    const act = relaxing || this.pet.sleep !== 'awake' ? null : this.family?.nextAct();
    if (act) return this.go(new ActScene(this, act.member, act.kind, false));
    const next = relaxing ? null : this.family?.nextMail();
    if (next) return this.go(new MailScene(this, this.family!, next.mail, next.from));
    const card = relaxing ? null : this.family?.nextCard();
    if (card) return this.go(new ReadScene(this, this.family!, card.id, card.from, card.text));
    const present = relaxing ? null : this.family?.nextPresent();
    if (present) return this.go(new PresentScene(this, this.family!, present.id, present.from, present.present, present.note));
    const drawing = relaxing ? null : this.family?.nextDrawing();
    if (drawing) return this.go(new DrawingScene(this, this.family!, drawing.id, drawing.from, drawing.art));
    const treasure = relaxing ? null : this.family?.nextTreasure();
    if (treasure) return this.go(new TreasureScene(this, this.family!, treasure.id, treasure.from, treasure.item));
    const post = relaxing ? null : this.family?.nextFavour();
    if (post) {
      const scene = favourScene(this, this.family!, post.id, post.favour, post.from);
      if (scene) this.go(scene);
      return;
    }
    if (this.family?.nextWallNews()) {
      this.say(t().wall.fresh);
      return this.beep('good');
    }
    if (this.family?.nextStoryNews()) {
      this.banner = { text: t().story.fresh, ms: 4000 };
      return this.beep('good');
    }
    const asking = relaxing ? undefined : this.family?.asking[0];
    if (asking) return this.go(new AskScene(this, this.family!, asking));
    const leaving = relaxing ? undefined : this.family?.leaving[0];
    if (leaving) return this.go(new ThanksScene(this, this.family!, leaving));
    const awake = this.pet.sleep === 'awake';
    const verdict = relaxing ? null : this.family?.nextVerdict();
    if (verdict) {
      this.family!.verdictSeen(verdict.duel);
      return this.go(new VerdictScene(this, verdict.from, verdict.duel.score, verdict.duel.answer!));
    }
    const duel = relaxing || !awake || this.pet.sick ? null : this.family?.nextDuel();
    if (duel) return this.go(new DuelScene(this, this.family!, duel.duel, duel.from));
    const thrower = relaxing || !awake || this.pet.sick ? null : this.family?.nextBall();
    if (thrower) return this.go(new BallScene(this, this.family!, thrower, () => this.home()));
    const won = relaxing ? null : this.family?.nextTriumph() ?? null;
    if (won !== null) return this.go(new TriumphScene(this, this.family!, won));
    const friend = relaxing || !awake ? null : this.family?.nextFriend();
    if (friend) return this.go(new FriendScene(this, this.family!, friend.member, friend.bond));
    const built = relaxing ? null : this.family?.nextBuilt() ?? null;
    if (built !== null) return this.go(new BuiltScene(this, this.family!, built));
    const result = relaxing ? null : this.family?.nextCup();
    if (result) return this.go(new PodiumScene(this, result));
    const review = yearToTell(this.save, this.now());
    if (review) return this.go(new YearScene(this, review, () => this.home()));
    const feast = relaxing || !awake ? undefined : nextFeast(this);
    if (feast !== undefined) return this.go(new FeastScene(this, this.family, feast));
    const frame = relaxing ? null : this.family?.nextFrame();
    if (frame) return this.go(new FrameScene(this, this.family!, frame));
    const cup = relaxing ? null : this.family?.cup;
    if (cup?.running && this.family!.relatives.length && this.save.cups.told < cup.week) {
      this.update({ cups: { ...this.save.cups, told: cup.week } });
      return this.go(new CupScene(this, this.family!, () => this.home(), true));
    }
    const work = relaxing ? null : this.family?.weekend;
    if (work && !work.done && this.save.weekends.told !== work.week) {
      this.update({ weekends: { ...this.save.weekends, told: work.week } });
      return this.go(new WeekendScene(this, this.family!, () => this.home()));
    }
    const week = relaxing || !this.family?.relatives.length ? 0 : weekOf(this.now());
    if (week > this.save.contests.told) {
      this.update({ contests: { ...this.save.contests, told: week } });
      // Nothing to press: it mustn't get in the way.
      this.banner = { text: t().contest.fresh, ms: 4000 };
      return this.beep('good');
    }
    const season = relaxing || !this.save.family ? null : springNews(this);
    if (season) {
      this.banner = { text: season, ms: 5000 };
      return this.beep('good');
    }
    const item = nextOutfit(this.save, this.now());
    if (item) return this.go(new NewOutfitScene(this, item));
    const learned = relaxing || !awake || this.pet.sick ? null : nextSkill(this.pet);
    if (learned) return this.go(new SkillScene(this, learned));
    const trouble = relaxing ? null : nextTrouble(this);
    if (trouble) return this.go(trouble);
    // Once there's a copy to get back, and the player isn't on the way to something else.
    if (this.scene instanceof HomeScene && this.scene.lingered > 3000 && this.vault?.unseen) return this.go(new CodeScene(this));
    const surprise = this.scene instanceof HomeScene ? nextSurprise(this, this.scene.lingered) : null;
    if (surprise) this.go(surprise);
  }

  private showGrowth(before: Pet, done: () => void): void {
    this.grewFrom = null;
    this.photograph(before.stage === 'egg' ? 'hatch' : 'grow');
    this.go(new GrowScene(this, before, this.pet, done));
  }

  private catchUp(): void {
    if (this.onHoliday) return;
    const before = this.pet;
    const after = advance(before, this.now(), this.deps.hourOf);
    if (after === before) return;
    const { forms } = this.save;
    const found = [after.teenForm, after.form].filter((f) => f !== null && !forms.includes(f)) as typeof forms;
    this.update({ pet: after, forms: found.length ? [...forms, ...found] : forms });

    const report = isAlive(before) && isAlive(after) ? awayReport(before, after) : null;
    const greet = () => {
      if (report) this.go(new AwayScene(this, report));
      else this.home();
      if (before.stage === 'egg' && isAlive(this.pet) && !this.pet.name) this.openName();
    };
    if (after.stage !== before.stage) {
      // A game and its result finish first, unless the pet has died.
      if (after.stage === 'dead') {
        this.update(remember(this.save));
        this.grewFrom = null;
        this.go(new FarewellScene(this, after, () => this.home()));
      } else if (this.scene.busy) {
        this.grewFrom ??= before;
      } else {
        this.showGrowth(this.grewFrom ?? before, greet);
      }
    } else if (report && !this.scene.busy) {
      greet();
    }
    const calling = isAlive(after) && needsAttention(after);
    if (calling && !this.wasCalling && !this.scene.busy) this.beep('alert');
    this.wasCalling = calling;
  }
}
