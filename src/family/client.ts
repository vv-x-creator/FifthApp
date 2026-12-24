import type { App } from '../app/app';
import { asPresent, presentIn, PRESENTS, type Present } from '../gifts';
import { ACTS, DRAWING, isArt, isNewsItem, wallIn, storyIn, isYardReply, yardDay, type HuntReport, type YardReply, STORY_TURN_MS, type StoryPage, type StoryReply, type WallPost, type WallReport, type Act, type ActKind, type ActReport, type NewsItem } from './protocol';
import { addScore, cleanName, SEEDS, type Guest, type Membership, type Save, type Seed, type Store } from '../app/save';
import { advanceInCare, needsOf, resume, tidyTraits, type Pet } from '../sim/pet';
import { isUnlocked } from '../games';
import { duelGame } from './duel';
import { guestPet } from './guest';
import { ownAct } from './circus';
import { PLANTS } from '../app/patch';
import { asWater, EGG_ASK, EGG_NO, EGG_YES, favourIn, type Favour } from './favours';
import { asGift, giftIn, type BookItem } from '../book';
import { HELLO, isGreeting, type Greeting } from './greetings';
import {
  BOARDS, cupGames, cupPoints, cupWinners, isCupWeek, isHere, GAME_VERSION, isView, isWeekend, weekendOf, weekOf,
  type Ball, type BoardId, type FamilyError, type CareLog, type Duel, type DuelReport, type FamilyView, type FriendCode, type HereReply, type JoinReply, type JoinRequest, type Mail, type Member, type PetCard,
  type Stay, type StayReport, type SyncRequest, type VisitKind, type WeekendKind, type WinReport,
} from './protocol';

/** The best drawing of last week's contest. */
export interface Frame { week: number; art: string; member: Member }
/** Late: the family's story went on without this page. */
export type Trouble = FamilyError | 'offline' | 'late';

/** A relative's pet that is, or may come to be, in this player's care. */
export interface GuestPet { id: string; nick: string; pet: Pet; log: CareLog }
const NO_CARE: CareLog = { meal: 0, play: 0, clean: 0, medicine: 0 };

/** Visits either way before two pets are friends, and then best friends. */
const FRIENDS_AT = 4;
const BEST_FRIENDS_AT = 12;
/** How close two pets are: 1 for friends, 2 for best friends. */
export type Bond = 0 | 1 | 2;
const bondAfter = (met: number): Bond => (met >= BEST_FRIENDS_AT ? 2 : met >= FRIENDS_AT ? 1 : 0);

const TIMEOUT_MS = 12_000;

/** Only a pet that knows a trick has something to show in the circus. */
const actOf = (pet: Pet, act: Save['act']) => { const trick = ownAct({ pet, act }); return trick && { act: trick }; };
export const cardOf = ({ pet, holiday, home, yard, patch, act }: Save): PetCard =>
  ({ name: pet.name, stage: pet.stage, teenForm: pet.teenForm, form: pet.form, ...(holiday !== null && { away: true }), ...(pet.worn.length && { worn: pet.worn }), ...(home.placed.length && { home: home.placed }), ...(pet.traits.length && pet.stage !== 'egg' && { traits: pet.traits }), ...(pet.hobby && { hobby: pet.hobby }), ...actOf(pet, act), ...(yard.placed.length && { yard: yard.placed }), ...(patch && { plant: { seed: patch.seed, growth: patch.growth, day: patch.day } }) });

/**
 * Keeps in touch with the family server. The game never waits for it: scores and visits are kept in
 * the save until they have been delivered, and the last known state of the family stays on the device.
 */
export class FamilyClient {
  /** What we last heard about the family. */
  view: FamilyView | null = null;
  /** True if the last attempt to reach the server failed. */
  offline = false;
  private running: Promise<void> | null = null;
  private again = false;
  /** Guests as they are right now, worked out from what's in the save. */
  private readonly living = new Map<string, { from: Guest; pet: Pet }>();

  constructor(
    private readonly app: App,
    private readonly url: string,
    private readonly store: Store,
    private readonly viewKey: string,
    private readonly send: typeof fetch = (...args) => fetch(...args),
  ) {
    try {
      const saved: unknown = JSON.parse(store.getItem(viewKey) ?? 'null');
      if (isView(saved)) this.view = saved;
    } catch {
      // Unreadable: the next sync brings a new one.
    }
  }

  private async post<T>(path: string, body: object, token?: string): Promise<T | { error: Trouble }> {
    try {
      const reply = await this.send(this.url + path, {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const answer = await reply.json() as T & { error?: string };
      this.offline = answer.error === 'server';
      return this.offline ? { error: 'offline' } : answer;
    } catch {
      this.offline = true;
      return { error: 'offline' };
    }
  }

  private keep(view: FamilyView | null): void {
    this.view = view;
    try {
      this.store.setItem(this.viewKey, JSON.stringify(view));
    } catch {
      // Storage full or blocked: it will be fetched again.
    }
  }

  /** Creates a family, or joins one if there is a code. Returns what went wrong, if anything. */
  async join(nickText: string, code: string | null): Promise<Trouble | null> {
    const nick = cleanName(nickText);
    if (!nick) return 'bad-nick';
    const { save } = this.app;
    const scores = BOARDS.filter((board) => save.highScores[board]! > 0).map((board) => ({ board, score: save.highScores[board]!, at: null }));
    const request: JoinRequest = { nick, card: cardOf(save), scores, version: GAME_VERSION, ...(code !== null && { code }) };
    const reply = await this.post<JoinReply>(code === null ? '/create' : '/join', request);
    if ('error' in reply) return reply.error;
    if (!isView(reply.view)) return 'offline';
    this.app.update({ family: { id: reply.view.me, token: reply.token, nick, scores: [], visits: [], taken: [], visited: {}, wins: [], since: firstWeek(reply.view), stays: [], guests: {}, duels: [], parts: [], friends: {}, cards: [], throws: [] } });
    this.keep(reply.view);
    return null;
  }

  /** Asks for a new code that makes whoever types it a friend. */
  async friendCode(): Promise<{ code: string } | { error: Trouble }> {
    return this.post<FriendCode>('/friend/code', {}, this.app.save.family?.token);
  }

  /** Becomes friends with whoever gave the code. */
  async befriend(code: string): Promise<Trouble | null> {
    const reply = await this.post<{ view: FamilyView; friend: string }>('/friend/add', { code, version: GAME_VERSION }, this.app.save.family?.token);
    if ('error' in reply) return reply.error;
    if (!isView(reply.view)) return 'offline';
    this.keep(reply.view);
    // Lets the other one know.
    const friend = this.friends.find((m) => m.id === reply.friend);
    if (friend) this.mail(friend, HELLO);
    return null;
  }

  /** Without a family of one's own, a friend's code first makes one, with nobody else in it. */
  async joinFriend(nick: string, code: string): Promise<Trouble | null> {
    const problem = await this.join(nick, null) ?? await this.befriend(code);
    if (problem && this.app.save.family) await this.leave();
    return problem;
  }

  async unfriend(id: string): Promise<Trouble | null> {
    const reply = await this.post<{ view: FamilyView }>('/friend/drop', { id, version: GAME_VERSION }, this.app.save.family?.token);
    if ('error' in reply) return reply.error;
    if (!isView(reply.view)) return 'offline';
    this.keep(reply.view);
    return null;
  }

  async leave(): Promise<Trouble | null> {
    const { family } = this.app.save;
    if (!family) return null;
    const reply = await this.post<{ ok: true }>('/leave', {}, family.token);
    if ('error' in reply && reply.error !== 'gone') return reply.error;
    this.forget();
    return null;
  }

  private forget(): void {
    const { app } = this;
    app.update({ family: null });
    this.keep(null);
    // Nothing on the family's pages makes sense any more. A game may be finished first.
    if (!app.idle && !app.scene.busy) app.home();
  }

  /** Delivers what's waiting and fetches the latest. Safe to call often. */
  sync(): Promise<void> {
    this.again = true;
    return (this.running ??= this.deliver());
  }

  private async deliver(): Promise<void> {
    try {
      while (this.again) {
        this.again = false;
        await this.deliverOnce();
        if (this.offline) this.again = false;
      }
    } finally {
      this.running = null;
    }
  }

  private async deliverOnce(): Promise<void> {
    const sent = this.app.save.family;
    if (!sent) return;
    const { scores, visits, taken, wins, stays, duels, parts, cards, throws } = sent;
    const request: SyncRequest = { card: cardOf(this.app.save), scores, visits, taken, wins, stays, duels, parts, cards, throws, parties: true, birthday: this.app.save.birthday, version: GAME_VERSION };
    const reply = await this.post<{ view: FamilyView }>('/sync', request, sent.token);

    const { family } = this.app.save;
    // The player may have left, or restored another pet, in the meantime.
    if (family?.id === sent.id) {
      if ('error' in reply) {
        if (reply.error === 'gone') this.forget();
      } else if (isView(reply.view)) {
        // Keep whatever was added while the request was on its way.
        this.app.update({
          family: {
            ...family,
            scores: family.scores.filter((s) => !scores.includes(s)),
            visits: family.visits.filter((v) => !visits.includes(v)),
            taken: family.taken.filter((id) => !taken.includes(id)),
            // This week's count goes on growing. Older ones are done with once a server that knows them has them.
            wins: family.wins.filter((w) => !reply.view.challenge || w.week >= reply.view.week || !wins.includes(w)),
            parts: family.parts.filter((w) => !reply.view.weekend || w.week >= reply.view.week || !parts.includes(w)),
            stays: family.stays.filter((s) => !reply.view.stays || !stays.includes(s)),
            duels: family.duels.filter((d) => !reply.view.duels || !duels.includes(d)),
            cards: family.cards.filter((c) => !reply.view.cards || !cards.includes(c)),
            throws: family.throws.filter((b) => !reply.view.balls || !throws.includes(b)),
            guests: Object.fromEntries(Object.entries(family.guests).filter(([id]) => !reply.view.stays || reply.view.stays.some((s) => s.id === id))),
          },
        });
        this.keep(reply.view);
      }
    }
  }

  // --- Who is where ---------------------------------------------------------

  /** Whose home the pet is visiting, until the server has been told. */
  private host: string | null = null;
  private seen: { id: string; since: number; until: number }[] = [];
  /** Visitors the player has been told of. */
  private greeted = new Set<string>();
  /** Mail the server has mentioned, whether or not this version can show it. */
  private heard = new Set<string>();

  /** Waves and the like that the server hasn't been told of, and those from others not shown yet. */
  private doing: { report: ActReport; at: number }[] = [];
  private done: Act[] = [];
  private met = new Set<string>();
  private beating = false;
  private lastBeat = -Infinity;

  act(to: Member, kind: ActKind): void {
    this.doing.push({ report: { id: newId(), to: to.id, kind }, at: this.app.now() });
    void this.beat();
  }

  /** What somebody here, or the one being visited, has just done. */
  nextAct(from?: Member): { member: Member; kind: ActKind } | null {
    const index = this.done.findIndex((act) => (from ? act.from === from.id : this.visitors.some((v) => v.member.id === act.from)));
    if (index < 0) return null;
    const [act] = this.done.splice(index, 1);
    const member = this.company.find((m) => m.id === act!.from);
    return member ? { member, kind: act!.kind } : null;
  }

  /** The day's first moment with them. */
  firstToday(member: Member): boolean {
    const { family } = this.app.save;
    const key = `${member.id}:act`;
    const day = today(this.app.now());
    if (!family || family.visited[key] === day) return false;
    this.app.update({ family: { ...family, visited: { ...this.todaysVisits(), [key]: day } } });
    return true;
  }

  /** Called every few seconds. Asks often only while two players are together. */
  pulse(): void {
    const together = this.host !== null || this.visitors.length > 0;
    if (!this.beating && (together || this.app.now() - this.lastBeat >= BEAT_MS)) void this.beat();
  }

  /** Tells right away that the pet has come to see somebody. */
  arrive(member: Member): void {
    this.host = member.id;
    void this.beat();
  }

  remain(member: Member): void {
    this.host = member.id;
  }

  /** A light question asked often while the game is open: who is here, and is there any mail? */
  async beat(): Promise<void> {
    const { family } = this.app.save;
    if (!family || !this.company.length) return;
    const { host } = this;
    this.host = null;
    this.lastBeat = this.app.now();
    // A wave that's a minute late is no use any more.
    this.doing = this.doing.filter(({ at }) => this.lastBeat - at < 60_000);
    const sending = this.doing;
    this.beating = true;
    const reply = await this.post<HereReply>('/here', { host, ...(sending.length && { acts: sending.map(({ report }) => report) }) }, family.token);
    this.beating = false;
    if (this.app.save.family?.id !== family.id || !isHere(reply)) return;
    const now = this.app.now();
    this.doing = this.doing.filter((act) => !sending.includes(act));
    if (typeof reply.wall === 'number') this.wallAt = reply.wall;
    if (typeof reply.story === 'number') this.storyAt = reply.story;
    for (const act of reply.acts ?? []) {
      if (this.met.has(act.id) || !ACTS.includes(act.kind)) continue;
      this.met.add(act.id);
      this.done = [...this.done, act].slice(-3);
    }
    this.seen = reply.guests.map((id) => ({ id, since: this.seen.find((v) => v.id === id)?.since ?? now, until: now + VISITOR_MS }));
    for (const id of this.greeted) if (!reply.guests.includes(id)) this.greeted.delete(id);
    const news = reply.mail.filter((id) => !this.heard.has(id));
    news.forEach((id) => this.heard.add(id));
    if (news.length) await this.sync();
  }

  /** Those whose pets are here just now, in the order they came. */
  get visitors(): { member: Member; since: number }[] {
    const now = this.app.now();
    return this.seen.filter((v) => v.until > now).sort((a, b) => a.since - b.since).flatMap(({ id, since }) => {
      const member = this.company.find((m) => m.id === id);
      return member && member.card.stage !== 'egg' && member.card.stage !== 'dead' ? [{ member, since }] : [];
    });
  }

  /** Someone who has just come, once. */
  nextArrival(): Member | null {
    const visitor = this.visitors.find(({ member }) => !this.greeted.has(member.id));
    if (visitor) this.greeted.add(visitor.member.id);
    return visitor?.member ?? null;
  }

  /** The family's state, if it belongs to the membership in the save. */
  private get current(): FamilyView | null {
    return this.view && this.view.me === this.app.save.family?.id ? this.view : null;
  }

  get members(): Member[] {
    return this.current?.members ?? [];
  }

  /** Everyone else. */
  get relatives(): Member[] {
    return this.members.filter((m) => m.id !== this.current?.me);
  }

  /** Friends from other families. */
  get friends(): Member[] {
    return this.current?.friends ?? [];
  }

  /** Everyone there is to visit, write to and play with. */
  get company(): Member[] {
    return [...this.relatives, ...this.friends];
  }

  private get everyone(): Member[] {
    return [...this.members, ...this.friends];
  }

  get code(): string {
    return this.current?.code ?? '';
  }

  /** The next visitor to greet, if anyone has come by. */
  nextMail(): { mail: Mail; from: Member } | null {
    for (const mail of this.current?.inbox ?? []) {
      const from = this.everyone.find((m) => m.id === mail.from);
      if (from && !this.app.save.family!.taken.includes(mail.id)) return { mail, from };
    }
    return null;
  }

  take(mail: Mail): void {
    const family = this.app.save.family!;
    this.app.update({ family: { ...family, taken: [...family.taken, mail.id], friends: met(family.friends, mail.from) } });
    void this.sync();
  }

  /** The next greeting to read. One that this version can't show waits for a newer one. */
  nextCard(): { id: string; text: Greeting; from: Member } | null {
    for (const { id, from: sender, text } of this.current?.cards ?? []) {
      const from = this.everyone.find((m) => m.id === sender);
      if (from && isGreeting(text) && !this.app.save.family!.taken.includes(id)) return { id, text, from };
    }
    return null;
  }

  /** Whoever sent it can be answered at once, even if they've been greeted today. */
  takeCard(id: string, from: Member): void {
    const family = this.app.save.family!;
    const { [cardKey(from)]: _, ...visited } = family.visited;
    this.app.update({ family: { ...family, taken: [...family.taken, id], visited } });
    void this.sync();
  }

  /** Something for the collection that a relative has given. */
  nextTreasure(): { id: string; item: BookItem; from: Member } | null {
    for (const { id, from: sender, text } of this.current?.cards ?? []) {
      const from = this.everyone.find((m) => m.id === sender);
      const item = giftIn(text);
      if (from && item && !this.app.save.family!.taken.includes(id)) return { id, item, from };
    }
    return null;
  }

  takeTreasure(id: string): void {
    const family = this.app.save.family!;
    this.app.update({ family: { ...family, taken: [...family.taken, id] } });
    void this.sync();
  }

  // --- Favours --------------------------------------------------------------

  /** Sends a few words that the other phone understands. */
  private mail(to: Member, text: string): void {
    const { family } = this.app.save;
    if (!family) return;
    this.app.update({ family: { ...family, cards: [...family.cards, { id: newId(), to: to.id, text }] } });
    void this.sync();
  }

  /** Something other than a greeting or a gift that has come by post. */
  nextFavour(): { id: string; favour: Favour; from: Member } | null {
    for (const { id, from: sender, text } of this.current?.cards ?? []) {
      const from = this.everyone.find((m) => m.id === sender);
      const favour = favourIn(text);
      if (from && favour && !this.app.save.family!.taken.includes(id)) return { id, favour, from };
    }
    return null;
  }

  /** What grows in a relative's garden, if it could do with water. */
  thirsty({ id, card: { plant } }: Member): Seed | null {
    const seed = SEEDS.find((s) => s === plant?.seed);
    if (!seed || plant!.growth >= PLANTS[seed].days || plant!.day >= today(this.app.now())) return null;
    return this.app.save.family?.visited[`${id}:water`] === today(this.app.now()) ? null : seed;
  }

  water(to: Member): void {
    const seed = this.thirsty(to);
    if (!seed) return;
    this.app.update({ family: { ...this.app.save.family!, visited: { ...this.todaysVisits(), [`${to.id}:water`]: today(this.app.now()) } } });
    this.mail(to, asWater(seed));
  }

  /** Whether to suggest sharing an egg: both must be grown up, and the best of friends. */
  canShareEgg(member: Member): boolean {
    const { pet, egg } = this.app.save;
    return pet.stage === 'adult' && member.card.stage === 'adult' && member.card.form !== null && !egg.nest && this.bondWith(member) === 2;
  }

  askForEgg(to: Member): void {
    const { egg } = this.app.save;
    this.app.update({ egg: { ...egg, asked: [...egg.asked.filter((id) => id !== to.id), to.id] } });
    this.mail(to, EGG_ASK);
  }

  answerEgg(to: Member, yes: boolean): void {
    this.mail(to, yes ? EGG_YES : EGG_NO);
  }

  /** Remembers the other parent as it is now. False if one of the pets is no longer there to share an egg. */
  promiseEgg({ nick, card }: Member): boolean {
    const { pet, egg } = this.app.save;
    if (pet.stage !== 'adult' || egg.nest || !card.form) return false;
    this.app.update({ egg: { asked: [], nest: { name: card.name, nick, form: card.form, traits: tidyTraits(card.traits) } } });
    return true;
  }

  // --- The tournament -------------------------------------------------------

  /** The latest tournament: who has how many points. Null if there's no telling. */
  get cup(): CupState | null {
    const view = this.current;
    const week = weekOf(this.app.now());
    if (!view?.cup || (isCupWeek(week) && view.cup.week !== week)) return null;
    const running = view.cup.week === week;
    const games = cupGames(view.cup.week);
    let { scores } = view.cup;
    // Count what hasn't been delivered yet.
    for (const { board, score, at } of this.app.save.family!.scores) {
      if (at === null || weekOf(at) !== view.cup.week || !(games as string[]).includes(board)) continue;
      const known = scores.find((s) => s.member === view.me && s.board === board)?.score ?? 0;
      if (score > known) scores = [...scores.filter((s) => s.member !== view.me || s.board !== board), { member: view.me, board, score }];
    }
    const here = scores.filter((s) => view.members.some((m) => m.id === s.member));
    const points = cupPoints(here, view.cup.week);
    const rows = view.members.map((member) => ({
      member, nick: member.nick, mine: member.id === view.me, points: points.get(member.id) ?? 0,
      scores: games.map((game) => here.find((s) => s.member === member.id && s.board === game)?.score ?? 0),
    })).filter((row) => row.points > 0).sort((a, b) => b.points - a.points);
    return { week: view.cup.week, running, games, rows, winners: cupWinners(here, view.cup.week) };
  }

  /** A tournament that has ended, and whose winner hasn't been celebrated here. */
  nextCup(): CupState | null {
    const { cup } = this;
    return cup && !cup.running && this.current!.week > cup.week && cup.winners.length && cup.week >= this.app.save.family!.since && cup.week > this.app.save.cups.seen ? cup : null;
  }

  /** One thing a day to each relative. */
  canGive = (to: Member): boolean => this.app.save.family?.visited[giftKey(to)] !== today(this.app.now());

  /** Gives away one of something. False if there's nothing to spare. */
  give(to: Member, item: BookItem): boolean {
    const { family, book } = this.app.save;
    const many = book[item] ?? 0;
    if (!family || many < 2 || !this.canGive(to)) return false;
    this.app.update({
      book: { ...book, [item]: many - 1 },
      family: { ...family, cards: [...family.cards, { id: newId(), to: to.id, text: asGift(item) }], visited: { ...this.todaysVisits(), [giftKey(to)]: today(this.app.now()) } },
    });
    void this.sync();
    return true;
  }

  /** One bought gift a day to each. */
  canPresent = (to: Member): boolean => this.app.save.family?.visited[presentKey(to)] !== today(this.app.now());

  /** Buys a gift and sends it. False if that can't be done. */
  present(to: Member, present: Present, note: Greeting | null): boolean {
    const { family, coins } = this.app.save;
    const { price } = PRESENTS[present];
    if (!family || coins < price || !this.canPresent(to)) return false;
    this.app.update({
      coins: coins - price,
      family: { ...family, cards: [...family.cards, { id: newId(), to: to.id, text: asPresent(present, note) }], visited: { ...this.todaysVisits(), [presentKey(to)]: today(this.app.now()) } },
    });
    void this.sync();
    return true;
  }

  nextPresent(): { id: string; present: Present; note: Greeting | null; from: Member } | null {
    for (const { id, from: sender, text } of this.current?.cards ?? []) {
      const from = this.everyone.find((m) => m.id === sender);
      const found = presentIn(text);
      if (from && found && !this.app.save.family!.taken.includes(id)) return { id, from, ...found };
    }
    return null;
  }

  // --- The family's news ----------------------------------------------------

  private latest: { family: string; items: NewsItem[] } | null = null;

  /** The newest first. Empty until it has been asked for. */
  get news(): NewsItem[] {
    return this.latest && this.latest.family === this.app.save.family?.id ? this.latest.items : [];
  }

  /** Whether others have been up to something since the news was last read. */
  get unread(): boolean {
    return this.news.some(({ at, who }) => at > this.app.save.newsSeen && who !== this.current?.me);
  }

  nameOf = (id: string): string => this.everyone.find((m) => m.id === id)?.nick ?? '?';

  async readNews(): Promise<void> {
    const { family } = this.app.save;
    if (!family) return;
    const reply = await this.post<{ news: unknown }>('/news', {}, family.token);
    if ('news' in reply && Array.isArray(reply.news)) this.latest = { family: family.id, items: reply.news.filter(isNewsItem) };
  }

  /** One drawing a day to each. */
  canDraw = (to: Member): boolean => this.app.save.family?.visited[drawKey(to)] !== today(this.app.now());

  sendDrawing(to: Member, art: string): boolean {
    const { family } = this.app.save;
    if (!family || !this.canDraw(to)) return false;
    this.app.update({ family: { ...family, cards: [...family.cards, { id: newId(), to: to.id, text: DRAWING, art }], visited: { ...this.todaysVisits(), [drawKey(to)]: today(this.app.now()) } } });
    void this.sync();
    return true;
  }

  nextDrawing(): { id: string; art: string; from: Member } | null {
    for (const { id, from: sender, text, art } of this.current?.cards ?? []) {
      const from = this.everyone.find((m) => m.id === sender);
      if (from && text === DRAWING && isArt(art) && !this.app.save.family!.taken.includes(id)) return { id, art, from };
    }
    return null;
  }

  // --- The family's wall ----------------------------------------------------

  private posts: { family: string; posts: WallPost[] } | null = null;
  /** When someone else last wrote, as far as is known, and the time up to which the player has been told. */
  private wallAt = 0;
  private wallTold = 0;
  private reading = false;

  /** The newest first. Empty until it has been asked for. */
  get wall(): WallPost[] {
    return this.posts && this.posts.family === this.app.save.family?.id ? this.posts.posts : [];
  }

  get wallUnread(): boolean {
    return this.wallAt > this.app.save.wallSeen;
  }

  /** Whether there's something new to tell of, once. */
  nextWallNews(): boolean {
    if (!this.wallUnread || this.wallAt <= this.wallTold) return false;
    this.wallTold = this.wallAt;
    return true;
  }

  /** What's on the wall is on the screen now. */
  wallSeen(): void {
    const latest = this.wall.find((post) => !this.isMe(post.from))?.at ?? 0;
    if (latest > this.app.save.wallSeen) this.app.update({ wallSeen: latest });
    this.wallTold = Math.max(this.wallTold, latest);
  }

  isMe = (id: string): boolean => id === this.app.save.family?.id;
  hasHeart = (post: WallPost): boolean => post.hearts.some(this.isMe);
  memberOf = (id: string): Member | undefined => this.everyone.find((m) => m.id === id);

  async readWall(): Promise<void> {
    if (this.reading) return;
    this.reading = true;
    await this.askWall({});
    this.reading = false;
  }

  /** With a week, a drawing also takes part in its contest. */
  toWall = (kind: WallReport['kind'], body: string, contest?: number): Promise<Trouble | null> => this.askWall({ post: { id: newId(), kind, body }, ...(contest && { contest }) });
  heart = ({ id }: WallPost, on: boolean): Promise<Trouble | null> => this.askWall({ heart: { id, on } });
  offWall = ({ id }: WallPost): Promise<Trouble | null> => this.askWall({ remove: id });

  private wallAsks = 0;
  private async askWall(change: object): Promise<Trouble | null> {
    const { family } = this.app.save;
    if (!family) return 'gone';
    const ask = ++this.wallAsks;
    const reply = await this.post<unknown>('/wall', change, family.token);
    const posts = wallIn(reply);
    if (!posts) return (reply as { error?: Trouble }).error ?? 'offline';
    // An answer that was overtaken by a newer one is out of date.
    if (ask === this.wallAsks && this.app.save.family?.id === family.id) this.posts = { family: family.id, posts };
    return null;
  }

  // --- What is done together in the yard -------------------------------------

  private yard: { family: string; reply: YardReply } | null = null;

  private get plot(): YardReply | null {
    return this.yard && this.yard.family === this.app.save.family?.id ? this.yard.reply : null;
  }

  get yardKnown(): boolean {
    return this.plot !== null;
  }

  get waterings(): YardReply['water'] {
    return this.plot?.water ?? [];
  }

  get eggs(): YardReply['eggs'] {
    return this.plot?.eggs ?? [];
  }

  get wateredToday(): boolean {
    return this.waterings.some(({ member, day }) => this.isMe(member) && day >= yardDay(this.app.now()));
  }

  async askYard(change: { water?: true; eggs?: HuntReport }): Promise<Trouble | null> {
    const { family } = this.app.save;
    if (!family) return 'gone';
    const reply = await this.post<unknown>('/yard', change, family.token);
    if (!isYardReply(reply)) return (reply as { error?: Trouble }).error ?? 'offline';
    if (this.app.save.family?.id === family.id) this.yard = { family: family.id, reply };
    return null;
  }

  // --- The family's story ---------------------------------------------------

  private stories: { family: string; reply: StoryReply } | null = null;
  private storyAt = 0;
  private storyTold = 0;
  private storyAsks = 0;
  private storyReading = false;
  /** A sentence that's still without its picture. */
  storyDraft = '';

  private get tale(): StoryReply | null {
    return this.stories && this.stories.family === this.app.save.family?.id ? this.stories.reply : null;
  }

  get storyKnown(): boolean {
    return this.tale !== null;
  }

  /** The number of the one being written. */
  get storyNow(): number {
    return this.tale?.now ?? 1;
  }

  storyPages = (n: number): StoryPage[] => this.tale?.pages.filter(({ story }) => story === n) ?? [];

  /** The newest first. */
  get oldStories(): number[] {
    return [...new Set(this.tale?.pages.map(({ story }) => story).filter((n) => n < this.storyNow))].sort((a, b) => b - a);
  }

  get myTurn(): boolean {
    const last = this.storyPages(this.storyNow).at(-1);
    return !last || !this.isMe(last.from) || this.app.now() - last.at >= STORY_TURN_MS;
  }

  get storyUnread(): boolean {
    return this.storyAt > this.app.save.storySeen;
  }

  /** Whether the story has gone on, once. */
  nextStoryNews(): boolean {
    if (!this.storyUnread || this.storyAt <= this.storyTold) return false;
    this.storyTold = this.storyAt;
    return true;
  }

  storySeen(): void {
    const latest = this.tale?.pages.reduce((at, page) => (this.isMe(page.from) ? at : Math.max(at, page.at)), 0) ?? 0;
    if (latest > this.app.save.storySeen) this.app.update({ storySeen: latest });
    this.storyTold = Math.max(this.storyTold, latest);
  }

  async readStory(): Promise<void> {
    if (this.storyReading) return;
    this.storyReading = true;
    await this.askStory({});
    this.storyReading = false;
  }

  toStory = (story: number, text: string, art: string | null): Promise<Trouble | null> => this.askStory({ page: { id: newId(), story, text, art } });
  offStory = ({ id }: StoryPage): Promise<Trouble | null> => this.askStory({ remove: id });

  private async askStory(change: object): Promise<Trouble | null> {
    const { family } = this.app.save;
    if (!family) return 'gone';
    const ask = ++this.storyAsks;
    const answer = await this.post<unknown>('/story', change, family.token);
    const reply = storyIn(answer);
    if (!reply) return (answer as { error?: Trouble }).error ?? 'offline';
    if (ask === this.storyAsks && this.app.save.family?.id === family.id) this.stories = { family: family.id, reply };
    return reply.late ? 'late' : null;
  }

  /** False with a server from before greetings and balls. */
  get knowsCards(): boolean {
    return this.current?.cards !== undefined;
  }

  canGreet = (to: Member): boolean => this.app.save.family?.visited[cardKey(to)] !== today(this.app.now());

  greet(to: Member, text: Greeting): void {
    const { family } = this.app.save;
    if (!family) return;
    this.app.update({ family: { ...family, cards: [...family.cards, { id: newId(), to: to.id, text }], visited: { ...this.todaysVisits(), [cardKey(to)]: today(this.app.now()) } } });
    void this.sync();
  }

  // --- The ball ------------------------------------------------------------

  get knowsBalls(): boolean {
    return this.current?.balls !== undefined;
  }

  /** The ball between the player and a relative, counting a throw that hasn't been delivered yet. */
  ballWith(member: Member): Ball {
    const ball = this.current?.balls?.find((b) => b.with === member.id) ?? { with: member.id, mine: true, count: 0, best: 0, moves: 0 };
    const thrown = this.app.save.family?.throws.find((b) => b.to === member.id && b.moves === ball.moves);
    if (!thrown) return ball;
    const count = thrown.hit ? ball.count + 1 : 1;
    return { ...ball, mine: false, count, best: Math.max(ball.best, count), moves: ball.moves + 1 };
  }

  throwTo(member: Member, hit: boolean): void {
    const { family } = this.app.save;
    const { mine, moves } = this.ballWith(member);
    if (!family || !mine) return;
    this.app.update({ family: { ...family, throws: [...family.throws.filter((b) => b.to !== member.id), { to: member.id, moves, hit }] } });
    this.app.did('throw');
    void this.sync();
  }

  /** Balls the player has seen coming but left for later. */
  private readonly leftBalls = new Set<string>();
  leaveBall(member: Member): void {
    this.leftBalls.add(`${member.id}:${this.ballWith(member).moves}`);
  }

  /** Relatives whose ball is on its way to the player, and who are there to get it back. */
  get throwers(): Member[] {
    return this.company.filter((member) => canPlayBall(member) && this.ballWith(member).moves > 0 && this.ballWith(member).mine);
  }

  /** The next one to bring up by itself. */
  nextBall(): Member | null {
    return this.throwers.find((member) => !this.leftBalls.has(`${member.id}:${this.ballWith(member).moves}`)) ?? null;
  }

  /** Reports a finished game, best or not: it may still be this week's best, a win for the challenge, or part of the weekend's work. */
  played(board: BoardId | null, score: number, won: boolean): void {
    const { family } = this.app.save;
    const listed = board !== null && score > 0;
    const at = this.app.now();
    const working = isWeekend(at) && weekendOf(weekOf(at)) !== null;
    if (!family || (!listed && !won && !working)) return;
    const scores = listed ? addScore(family.scores, { board, score, at }) : family.scores;
    this.app.update({ family: { ...family, scores, wins: won ? addWin(family.wins, weekOf(at)) : family.wins, parts: working ? addWin(family.parts, weekOf(at)) : family.parts } });
    void this.sync();
  }

  /** Whether this score beats everyone else's, given that someone else has played. */
  isFirst(board: BoardId, score: number): boolean {
    const others = this.ranking(board, false).filter((row) => !row.mine);
    return others.length > 0 && others.every((row) => row.score < score);
  }

  ranking(board: BoardId, weekly: boolean): { nick: string; score: number; mine: boolean }[] {
    const view = this.current;
    if (!view) return [];
    const { family, highScores } = this.app.save;
    const now = weekOf(this.app.now());
    const rows = view.members.map((member) => {
      const mine = member.id === view.me;
      const entry = view.scores.find((s) => s.member === member.id && s.board === board);
      // Last week's list must not pass for this week's while offline.
      let score = (weekly ? (view.week === now ? entry?.week : 0) : entry?.best) ?? 0;
      if (mine) {
        // Count what hasn't been delivered yet.
        const waiting = family!.scores.filter((s) => s.board === board && (!weekly || (s.at !== null && weekOf(s.at) === now)));
        score = Math.max(score, ...waiting.map((s) => s.score), weekly ? 0 : highScores[board] ?? 0);
      }
      return { nick: member.nick, score, mine };
    });
    return rows.filter((row) => row.score > 0).sort((a, b) => b.score - a.score);
  }

  /** How the family is doing this week, or null if there's no telling. */
  get challenge(): { goal: number; total: number; done: boolean; rows: { nick: string; count: number; mine: boolean }[] } | null {
    const view = this.current;
    const week = weekOf(this.app.now());
    if (!view?.challenge || view.week !== week) return null;
    const { goal, wins, won } = view.challenge;
    return { goal, done: won.includes(week), ...this.tally(view, wins, this.app.save.family!.wins) };
  }

  /** Who has done how much this week. */
  private tally({ members, me }: FamilyView, known: { member: string; count: number }[], waiting: WinReport[]): { total: number; rows: { nick: string; count: number; mine: boolean }[] } {
    const week = weekOf(this.app.now());
    const rows = members.map(({ id, nick }) => {
      const mine = id === me;
      // Count what hasn't been delivered yet.
      const count = Math.max(known.find((w) => w.member === id)?.count ?? 0, (mine && waiting.find((w) => w.week === week)?.count) || 0);
      return { nick, count, mine };
    }).sort((a, b) => b.count - a.count);
    return { total: rows.reduce((sum, row) => sum + row.count, 0), rows };
  }

  /** The weekend's work, while there is any and its goal is known. */
  get weekend(): { week: number; kind: WeekendKind; goal: number; total: number; done: boolean; rows: { nick: string; count: number; mine: boolean }[] } | null {
    const view = this.current;
    const now = this.app.now();
    const week = weekOf(now);
    const kind = weekendOf(week);
    if (!view?.weekend?.goal || view.week !== week || !kind || !isWeekend(now)) return null;
    const { goal, parts, won } = view.weekend;
    return { week, kind, goal, done: won.includes(week), ...this.tally(view, parts, this.app.save.family!.parts) };
  }

  /** Something finished together that hasn't been celebrated here yet. */
  nextBuilt(): number | null {
    const { family, weekends } = this.app.save;
    return this.current?.weekend?.won.find((week) => week >= family!.since && weekendOf(week) && !weekends.won.includes(week)) ?? null;
  }

  // --- Friendships ---------------------------------------------------------

  bondWith(member: Member): Bond {
    return bondAfter(this.app.save.family?.friends[member.id]?.met ?? 0);
  }

  /** A friendship that has just grown closer, and hasn't been celebrated yet. */
  nextFriend(): { member: Member; bond: Bond } | null {
    const friends = this.app.save.family?.friends ?? {};
    const member = this.company.find(({ id, card }) => friends[id] && bondAfter(friends[id].met) > friends[id].told && !['egg', 'dead'].includes(card.stage));
    return member ? { member, bond: this.bondWith(member) } : null;
  }

  friendsNoted(member: Member): void {
    const family = this.app.save.family!;
    const friend = family.friends[member.id]!;
    this.app.update({ family: { ...family, friends: { ...family.friends, [member.id]: { ...friend, told: bondAfter(friend.met) } } } });
  }

  /** A week won by the family that hasn't been celebrated here yet. */
  nextTriumph(): number | null {
    const { family, wonWeeks } = this.app.save;
    return this.current?.challenge?.won.find((week) => week >= family!.since && !wonWeeks.includes(week)) ?? null;
  }

  /** What hangs in the family's yard this week. */
  get frame(): Frame | null {
    const frame = this.current?.frame;
    const member = frame && this.members.find((m) => m.id === frame.member);
    return member && frame.week === weekOf(this.app.now()) - 1 ? { week: frame.week, art: frame.art, member } : null;
  }

  /** A winner who hasn't been celebrated here. */
  nextFrame(): Frame | null {
    const { frame } = this;
    return frame && frame.week >= this.app.save.family!.since && frame.week > this.app.save.contests.seen ? frame : null;
  }

  // --- Contests ------------------------------------------------------------

  /** False with a server from before these. */
  get knowsDuels(): boolean {
    return this.current?.duels !== undefined;
  }

  /** Contests the player doesn't want to hear about until the game is opened again. */
  private readonly postponed = new Set<string>();
  postpone(duel: Duel): void {
    this.postponed.add(duel.id);
  }

  private report(report: DuelReport): void {
    const { family } = this.app.save;
    if (!family) return; // it ended during the game
    this.app.update({ family: { ...family, duels: [...family.duels, report] } });
    void this.sync();
  }

  /** Contests between the player and those relatives that are still there. */
  private duelsWith(side: 'from' | 'to'): { duel: Duel; from: Member }[] {
    const { current } = this;
    const waiting = this.app.save.family?.duels ?? [];
    return (current?.duels ?? []).flatMap((duel) => {
      const from = this.everyone.find((m) => m.id === duel[side]);
      const mine = duel[side === 'from' ? 'to' : 'from'] === current!.me;
      return from && mine && !waiting.some((d) => d.id === duel.id && d.kind !== 'ask') ? [{ duel, from }] : [];
    });
  }

  /** What relatives have dared the player to beat, in games this version knows. */
  get duels(): { duel: Duel; from: Member }[] {
    return this.duelsWith('from').filter(({ duel }) => duel.answer === null && duelGame(duel));
  }

  /** The next one to bring up by itself. */
  nextDuel(): { duel: Duel; from: Member } | null {
    const { stage } = this.app.pet;
    return this.duels.find(({ duel }) => !this.postponed.has(duel.id) && isUnlocked(duelGame(duel)!, stage)) ?? null;
  }

  /** One of the player's own that has been answered. */
  nextVerdict(): { duel: Duel; from: Member } | null {
    return this.duelsWith('to').find(({ duel }) => duel.answer !== null) ?? null;
  }

  /** Whether the relative still has the player's last one to answer. */
  isDuelling(member: Member): boolean {
    return this.duelsWith('to').some(({ duel, from }) => from.id === member.id && duel.answer === null)
      || (this.app.save.family?.duels ?? []).some((d) => d.kind === 'ask' && d.to === member.id);
  }

  challengeTo(member: Member, game: BoardId, score: number): void {
    this.report({ id: newId(), kind: 'ask', to: member.id, game, score });
  }

  answerDuel({ id }: Duel, score: number): void {
    this.report({ id, kind: 'answer', score });
  }

  verdictSeen({ id }: Duel): void {
    this.report({ id, kind: 'seen' });
  }

  // --- Looking after each other's pets -------------------------------------

  /** False with a server from before this was possible. */
  get knowsStays(): boolean {
    return this.current?.stays !== undefined;
  }

  private queue(report: StayReport, changes: { guests?: Record<string, Guest> } = {}): void {
    const { family } = this.app.save;
    if (!family) return;
    // Only the latest state of a pet matters.
    const waiting = family.stays.filter((s) => !(s.kind === 'care' && s.id === report.id));
    this.app.update({ family: { ...family, ...changes, stays: [...waiting, report] } });
    void this.sync();
  }

  /** What the server knows about this player's own pet's stay. */
  get myStay(): Stay | null {
    return this.current?.stays?.find((s) => s.id === this.app.save.stay?.id) ?? null;
  }

  askToSit(carer: Member): void {
    const id = newId();
    this.app.update({ holiday: this.app.now(), stay: { id, nick: carer.nick } });
    this.queue({ id, kind: 'ask', to: carer.id, needs: needsOf(this.app.pet) });
    void this.app.notifier?.update();
  }

  /** Fetches the pet home. Returns how the stay ended, or null if that couldn't be found out. */
  async endStay(): Promise<Stay | null> {
    const { stay, family } = this.app.save;
    if (!stay || !family) return null;
    this.queue({ id: stay.id, kind: 'end' });
    await this.sync();
    const { myStay } = this;
    return myStay && myStay.status !== 'asked' && myStay.status !== 'caring' ? myStay : null;
  }

  private staysAs(status: Stay['status']): Stay[] {
    const { current } = this;
    const waiting = this.app.save.family?.stays ?? [];
    const settled = (id: string) => waiting.some((s) => s.id === id && ['decline', 'return', 'seen'].includes(s.kind));
    return current?.stays?.filter((s) => s.carer === current.me && s.status === status && !settled(s.id)) ?? [];
  }

  private asGuest(stay: Stay, pet: (owner: Member) => Pet, log = stay.log): GuestPet[] {
    const owner = this.members.find((m) => m.id === stay.owner);
    return owner ? [{ id: stay.id, nick: owner.nick, pet: pet(owner), log }] : [];
  }

  /** Pets whose owners wait for an answer. */
  get asking(): GuestPet[] {
    const guests = this.app.save.family?.guests ?? {};
    return this.staysAs('asked').filter((s) => !guests[s.id]).flatMap((s) => this.asGuest(s, guestPet));
  }

  /** Pets fetched home, whose owners haven't been heard thanking yet. */
  get leaving(): GuestPet[] {
    return this.staysAs('ended').flatMap((s) => this.asGuest(s, guestPet));
  }

  /** Pets in this player's care, as they are now. */
  get guests(): GuestPet[] {
    const guests = this.app.save.family?.guests ?? {};
    return [...this.staysAs('caring'), ...this.staysAs('asked').filter((s) => guests[s.id])].flatMap((stay) => {
      // Another phone of the same player's may only know what the server says.
      const from = guests[stay.id] ?? stay;
      return this.asGuest(stay, (owner) => {
        const known = this.living.get(stay.id);
        const start = known && known.from.needs === from.needs ? known.pet : from.needs;
        const pet = advanceInCare({ ...guestPet(owner), ...needsOf({ ...guestPet(owner), ...start }) }, this.app.now());
        this.living.set(stay.id, { from, pet });
        return pet;
      }, from.log);
    });
  }

  answer(id: string, yes: boolean): void {
    if (!yes) return this.queue({ id, kind: 'decline' });
    const guest = this.asking.find((g) => g.id === id);
    const stay = this.current?.stays?.find((s) => s.id === id);
    if (!guest || !stay) return;
    // Its time has stood still since it was asked about.
    const needs = needsOf(resume({ ...guest.pet, ...stay.needs }, this.app.now()));
    this.queue({ id, kind: 'accept', needs }, { guests: { ...this.app.save.family!.guests, [id]: { needs, log: NO_CARE } } });
    void this.app.notifier?.update();
  }

  caredFor(id: string, pet: Pet, did: keyof CareLog): void {
    const guest = this.guests.find((g) => g.id === id);
    if (!guest) return;
    const now: Guest = { needs: needsOf(pet), log: { ...guest.log, [did]: guest.log[did] + 1 } };
    this.queue({ id, kind: 'care', ...now }, { guests: { ...this.app.save.family!.guests, [id]: now } });
  }

  /** Sends a pet home before its owner asks for it. */
  giveBack(id: string): void {
    const guest = this.guests.find((g) => g.id === id);
    if (!guest) return;
    if (Object.values(guest.log).some((n) => n > 0)) this.app.update({ cared: true });
    this.queue({ id, kind: 'return', needs: needsOf(guest.pet), log: guest.log });
    void this.app.notifier?.update();
  }

  thanked(id: string): void {
    this.queue({ id, kind: 'seen' });
  }

  /** Each relative's pet can be played with and given something once a day. */
  canVisit(to: Member, kind: VisitKind): boolean {
    return this.app.save.family?.visited[visitKey(to, kind)] !== today(this.app.now());
  }

  /** Older days don't matter any more. */
  private todaysVisits(): Record<string, number> {
    const day = today(this.app.now());
    return Object.fromEntries(Object.entries(this.app.save.family?.visited ?? {}).filter(([, when]) => when === day));
  }

  visit(to: Member, kind: VisitKind): void {
    const { family } = this.app.save;
    if (!family) return;
    this.app.update({
      family: {
        ...family,
        visits: [...family.visits, { id: newId(), to: to.id, kind }],
        visited: { ...this.todaysVisits(), [visitKey(to, kind)]: today(this.app.now()) },
        friends: met(family.friends, to.id),
      },
    });
    if (kind === 'play' || kind === 'party') this.app.update({ year: { ...this.app.save.year, visits: this.app.save.year.visits + 1 } });
    this.app.did(kind === 'play' || kind === 'party' ? 'visit' : 'gift');
    void this.sync();
  }
}

type Friends = Membership['friends'];
function met(friends: Friends, id: string): Friends {
  const friend = friends[id] ?? { met: 0, told: 0 };
  return { ...friends, [id]: { ...friend, met: friend.met + 1 } };
}
/** A week already won before joining is the others' doing. */
const firstWeek = ({ week, challenge }: FamilyView) => (challenge?.won.includes(week) ? week + 1 : week);
function addWin(wins: WinReport[], week: number): WinReport[] {
  const count = (wins.find((w) => w.week === week)?.count ?? 0) + 1;
  return [...wins.filter((w) => w.week !== week).slice(-3), { week, count }];
}
/** A pet that's an egg, gone or on holiday can't catch. */
export const canPlayBall = ({ card: { stage, away } }: Member) => stage !== 'egg' && stage !== 'dead' && !away;
/** A visitor is forgotten this soon after the connection breaks. */
const VISITOR_MS = 35_000;
const BEAT_MS = 10_000;
export interface CupState {
  week: number;
  running: boolean;
  games: ReturnType<typeof cupGames>;
  /** Everyone who has played, the best first. */
  rows: { member: Member; nick: string; mine: boolean; points: number; scores: number[] }[];
  winners: string[];
}
const giftKey = (to: Member) => `${to.id}:gift`;
const drawKey = (to: Member) => `${to.id}:draw`;
const presentKey = (to: Member) => `${to.id}:present`;
const cardKey = (to: Member) => `${to.id}:card`;
const visitKey = (to: Member, kind: VisitKind) => `${to.id}:${kind === 'play' || kind === 'party' ? kind : 'gift'}`;
/** Changes at midnight, wherever the phone is. */
const today = (now: number) => Math.floor((now - new Date(now).getTimezoneOffset() * 60_000) / 86_400_000);
/** Not a secret, only unlikely to repeat. */
const newId = () => Array.from({ length: 3 }, () => Math.random().toString(36).slice(2, 10).padEnd(8, '0')).join('');
