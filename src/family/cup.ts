import type { App } from '../app/app';
import { HelpScene, ListScene, type Scene } from '../app/scenes';
import { noise } from '../display/moments';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { TROPHY } from '../display/sprites';
import { GAMES } from '../games';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { CUP_COINS, CUP_PART_COINS } from '../sim/config';
import type { CupState, FamilyClient } from './client';
import { guestPet } from './guest';
import { cupStart, isCupWeek, weekEnd, weekOf } from './protocol';

const ROWS = 4;
const DAY = 86_400_000;

export function nextCupStart(now: number): Date {
  let week = weekOf(now) + 1;
  while (!isCupWeek(week)) week++;
  return cupStart(week);
}

/** How the tournament stands, or stood. `fresh` when it comes up by itself on its first day. */
export class CupScene implements Scene {
  private time = 0;
  private listing = false;
  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly back: () => void, private readonly fresh = false) {}

  press(button: Button): void {
    const { app, family } = this;
    if (this.time < 500) return;
    if (button === 'B' && family.cup?.running) return openCupGames(app, family, () => app.go(new CupScene(app, family, this.back)));
    app.beep('click');
    if (button === 'C') return this.back();
    if (button === 'A') this.listing = !this.listing;
  }

  tick(ms: number): void {
    this.time += ms;
  }

  private get note(): string {
    const words = t().cup;
    const now = this.app.now();
    if (this.family.cup?.running) return words.left(Math.ceil((weekEnd(weekOf(now)) - now) / DAY));
    const start = nextCupStart(now);
    return words.next(`${start.getUTCDate()}.${start.getUTCMonth() + 1}.`);
  }

  /** The best few, always with one's own row among them. */
  private rows(cup: CupState) {
    const all = cup.rows.map((row) => ({ ...row, place: 1 + cup.rows.filter((r) => r.points > row.points).length }));
    const mine = all.findIndex((row) => row.mine);
    return mine >= ROWS ? [...all.slice(0, ROWS - 1), all[mine]!] : all.slice(0, ROWS);
  }

  private get shows(): 'games' | 'table' {
    const { cup } = this.family;
    return cup?.running && (this.listing || !cup.rows.length) ? 'games' : 'table';
  }

  draw(s: Screen): void {
    const words = t().cup;
    const { cup } = this.family;
    s.centered(this.fresh ? words.started : words.title, 4);
    s.centered(this.note, 13);
    s.rect(4, 20, WIDTH - 8, 1);
    if (cup && this.shows === 'games') {
      cup.games.forEach((game, i) => s.centered(t().games[game].title, 26 + i * 10));
      words.rules.forEach((line, i) => s.centered(line, 60 + i * 9));
    } else if (cup) {
      this.rows(cup).forEach(({ nick, points, mine, place }, i) => {
        const y = 26 + i * 11;
        s.text(`${place}.`, 8, y);
        s.text(nick, 22, y);
        s.text(String(points), 88 - String(points).length * 4, y);
        if (mine) s.invert(5, y - 3, WIDTH - 10, 10);
      });
      if (!cup.rows.length) s.centered(words.nobody, 32);
      s.sprite(TROPHY, 48 - TROPHY[0]!.length / 2, 84 - TROPHY.length);
    }
    s.centered(this.keys, 88);
  }

  private get keys(): string {
    const { keys } = t().cup;
    return this.family.cup?.running ? keys.running : t().keys.back;
  }

  describe(): string {
    const words = t().cup;
    const { cup } = this.family;
    const what = !cup ? '' : this.shows === 'games' ? `${cup.games.map((game) => t().games[game].title).join(', ')}. ${words.rules.join(' ')}`
      : this.rows(cup).map((r) => `${r.place}. ${r.nick} ${r.points}`).join(', ') || words.nobody;
    return `${this.fresh ? words.started : words.title}: ${this.note}. ${what}. ${this.keys}`;
  }
}

/** The three games, which any pet may play here whatever its age. */
function openCupGames(app: App, family: FamilyClient, back: () => void, index = 0): void {
  const { cup } = family;
  if (!cup?.running) return back(); // the week changed during a game
  const refuse = (text: string) => { app.say(text); app.beep('refuse'); };
  if (app.onHoliday) return refuse(t().holiday.away);
  if (app.pet.stage === 'egg') return refuse(t().refusals['STILL AN EGG']);
  if (app.pet.stage === 'dead') return refuse(t().refusals.GONE);
  app.beep('confirm');
  const mine = cup.rows.find((row) => row.mine);
  app.go(new ListScene(app, t().cup.title, back, cup.games.map((id, i) => ({
    label: t().games[id].title,
    note: () => String(mine?.scores[i] ?? 0),
    run: () => {
      app.beep('confirm');
      app.go(new HelpScene(app, GAMES.find((game) => game.id === id)!, () => openCupGames(app, family, back, i)));
    },
  })), index));
}

/** The best three on their steps. */
export class PodiumScene implements Scene {
  private time = 0;
  private readonly won: boolean;
  private readonly coins: number;

  constructor(private readonly app: App, private readonly cup: CupState) {
    const mine = cup.rows.find((row) => row.mine);
    this.won = mine !== undefined && cup.winners.includes(mine.member.id);
    this.coins = this.won ? CUP_COINS : mine ? CUP_PART_COINS : 0;
    // Noted at once, so that it's celebrated and paid only once.
    app.update({ cups: { ...app.save.cups, seen: cup.week }, coins: app.save.coins + this.coins });
    app.beep('fanfare');
  }

  press(): void {
    if (this.time < 1000) return;
    this.app.beep('click');
    this.app.home();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  private get lines(): [string, string] {
    const words = t().cup;
    const { rows, winners } = this.cup;
    const best = rows.filter((row) => winners.includes(row.member.id));
    return [this.won ? words.youWon : best.length > 1 ? words.shared : words.won(best[0]!.nick), this.coins ? t().life.coins(this.coins) : words.over];
  }

  draw(s: Screen): void {
    const { app, cup, time } = this;
    const floor = 84;
    this.lines.forEach((line, i) => s.centered(line, 3 + i * 8));
    // Third, second and first come up one after another.
    ([[48, 22, 0], [18, 14, 1], [78, 8, 2]] as const).forEach(([x, high, i]) => {
      const row = cup.rows[i];
      s.frame(x - 14, floor - high, 29, high + 1);
      if (!row) return;
      // Equal points are an equal place, whoever stands where.
      const place = 1 + cup.rows.filter((r) => r.points > row.points).length;
      s.text(String(place), x - 1, floor - high + 2);
      if (time < (2 - i) * 500) return;
      const pet = row.mine ? { ...app.pet, sleep: 'awake' as const } : guestPet(row.member);
      drawPet(s, pet.stage === 'dead' ? { ...pet, stage: 'egg' } : pet, x, floor - high - (place === 1 ? Math.abs(Math.sin(time / 170)) * 5 : 0), { mood: 'happy' });
      if (place === 1 && i === 0) s.sprite(TROPHY, x + 9, floor - high - TROPHY.length);
    });
    for (let i = 0; i < 14; i++) s.rect(noise(i + 5) * WIDTH, 18 + ((time / (28 + (i % 3) * 9) + noise(i) * 60) % 44), 1 + (i % 2), 2);
    if (time > 1000) { s.rect(0, 86, WIDTH, 10, false); s.centered(t().keys.any, 88); }
  }

  describe(): string {
    return `${t().cup.title}: ${this.lines.join('. ')}`;
  }
}
