import type { App } from '../app/app';
import { addScore, cleanName, type Save, type Store } from '../app/save';
import {
  BOARDS, isView, weekOf,
  type BoardId, type FamilyError, type FamilyView, type JoinReply, type JoinRequest, type Mail, type Member, type PetCard,
  type SyncRequest, type VisitKind, type WinReport,
} from './protocol';

export type Trouble = FamilyError | 'offline';

const TIMEOUT_MS = 12_000;

export const cardOf = ({ pet, holiday }: Save): PetCard =>
  ({ name: pet.name, stage: pet.stage, teenForm: pet.teenForm, form: pet.form, ...(holiday !== null && { away: true }), ...(pet.worn.length && { worn: pet.worn }) });

/**
 * Keeps in touch with the family server. The game never waits for it: scores and visits are kept in
 * the save until they have been delivered, and the last known state of the family stays on the device.
 */
export class FamilyClient {
  /** What we last heard about the family. */
  view: FamilyView | null = null;
  /** True if the last attempt to reach the server failed. */
  offline = false;
  private syncing = false;
  private again = false;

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
    const request: JoinRequest = { nick, card: cardOf(save), scores, ...(code !== null && { code }) };
    const reply = await this.post<JoinReply>(code === null ? '/create' : '/join', request);
    if ('error' in reply) return reply.error;
    if (!isView(reply.view)) return 'offline';
    this.app.update({ family: { id: reply.view.me, token: reply.token, nick, scores: [], visits: [], taken: [], visited: {}, wins: [], since: firstWeek(reply.view) } });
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
    this.app.update({ family: null });
    this.keep(null);
  }

  /** Delivers what's waiting and fetches the latest. Safe to call often. */
  async sync(): Promise<void> {
    if (this.syncing) {
      this.again = true;
      return;
    }
    const sent = this.app.save.family;
    if (!sent) return;
    this.syncing = true;
    const { scores, visits, taken, wins } = sent;
    const request: SyncRequest = { card: cardOf(this.app.save), scores, visits, taken, wins };
    const reply = await this.post<{ view: FamilyView }>('/sync', request, sent.token);
    this.syncing = false;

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
          },
        });
        this.keep(reply.view);
      }
    }
    if (this.again) {
      this.again = false;
      if (!this.offline) await this.sync();
    }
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

  get code(): string {
    return this.current?.code ?? '';
  }

  /** The next visitor to greet, if anyone has come by. */
  nextMail(): { mail: Mail; from: Member } | null {
    for (const mail of this.current?.inbox ?? []) {
      const from = this.members.find((m) => m.id === mail.from);
      if (from && !this.app.save.family!.taken.includes(mail.id)) return { mail, from };
    }
    return null;
  }

  take(mail: Mail): void {
    const family = this.app.save.family!;
    this.app.update({ family: { ...family, taken: [...family.taken, mail.id] } });
    void this.sync();
  }

  /** Reports a finished game, best or not: it may still be this week's best, or a win for the challenge. */
  played(board: BoardId | null, score: number, won: boolean): void {
    const { family } = this.app.save;
    const listed = board !== null && score > 0;
    if (!family || (!listed && !won)) return;
    const at = this.app.now();
    const scores = listed ? addScore(family.scores, { board, score, at }) : family.scores;
    this.app.update({ family: { ...family, scores, wins: won ? addWin(family.wins, weekOf(at)) : family.wins } });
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
    const rows = view.members.map((member) => {
      const mine = member.id === view.me;
      const known = wins.find((w) => w.member === member.id)?.count ?? 0;
      // Count what hasn't been delivered yet.
      const waiting = mine ? this.app.save.family!.wins.find((w) => w.week === week)?.count ?? 0 : 0;
      return { nick: member.nick, count: Math.max(known, waiting), mine };
    }).sort((a, b) => b.count - a.count);
    return { goal, total: rows.reduce((sum, row) => sum + row.count, 0), done: won.includes(week), rows };
  }

  /** A week won by the family that hasn't been celebrated here yet. */
  nextTriumph(): number | null {
    const { family, wonWeeks } = this.app.save;
    return this.current?.challenge?.won.find((week) => week >= family!.since && !wonWeeks.includes(week)) ?? null;
  }

  /** Each relative's pet can be played with and given something once a day. */
  canVisit(to: Member, kind: VisitKind): boolean {
    return this.app.save.family?.visited[visitKey(to, kind)] !== today(this.app.now());
  }

  visit(to: Member, kind: VisitKind): void {
    const family = this.app.save.family!;
    const day = today(this.app.now());
    const recent = Object.entries(family.visited).filter(([, when]) => when === day);
    this.app.update({
      family: {
        ...family,
        visits: [...family.visits, { id: newId(), to: to.id, kind }],
        visited: { ...Object.fromEntries(recent), [visitKey(to, kind)]: day },
      },
    });
    void this.sync();
  }
}

/** A week already won before joining is the others' doing. */
const firstWeek = ({ week, challenge }: FamilyView) => (challenge?.won.includes(week) ? week + 1 : week);
function addWin(wins: WinReport[], week: number): WinReport[] {
  const count = (wins.find((w) => w.week === week)?.count ?? 0) + 1;
  return [...wins.filter((w) => w.week !== week).slice(-3), { week, count }];
}
const visitKey = (to: Member, kind: VisitKind) => `${to.id}:${kind === 'play' ? 'play' : 'gift'}`;
/** Changes at midnight, wherever the phone is. */
const today = (now: number) => Math.floor((now - new Date(now).getTimezoneOffset() * 60_000) / 86_400_000);
/** Not a secret, only unlikely to repeat. */
const newId = () => Array.from({ length: 3 }, () => Math.random().toString(36).slice(2, 10).padEnd(8, '0')).join('');
