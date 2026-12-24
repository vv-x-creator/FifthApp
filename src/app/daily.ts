import { noise } from '../display/moments';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { GAMES, isUnlocked } from '../games';
import type { Button } from '../games/types';
import { t, type GameId } from '../i18n';
import type { App } from './app';
import type { TaskId } from './save';
import type { Scene } from './scenes';

export const DAILY_COINS = 3;
/** On top, for doing all three. */
export const DAILY_BONUS = 5;

/** Three easy things for today: a game to win, something for the pet, and something else to do. */
export function nextTasks(app: App): TaskId[] {
  const { pet, generation, patch } = app.save;
  const pick = <T>(items: readonly T[], n: number): T => items[Math.floor(noise(app.today * 1.31 + generation * 7 + n * 3.7) * items.length)]!;
  const games = GAMES.filter((game) => isUnlocked(game, pet.stage));
  const toWin = pick(games, 1);
  const others = games.filter((game) => game !== toWin);
  const company = app.family?.company.length;
  const relatives = app.family?.relatives.length;
  return [
    `win:${toWin.id}`,
    pick<TaskId>(['meal', 'clean', ...others.slice(0, 1).map((game): TaskId => `play:${pick(others, 4)?.id ?? game.id}`)], 2),
    pick<TaskId>(['garden', 'sauna', ...(patch ? ['water' as const] : []), ...(company ? ['visit' as const, 'gift' as const] : []), ...(relatives ? ['yard' as const] : [])], 3),
  ];
}

export function taskText(task: TaskId): string {
  const words = t().daily;
  const [kind, game] = task.split(':') as [string, GameId?];
  if (game) return (kind === 'win' ? words.win : words.play)(t().games[game].title);
  return words.deeds[task as keyof typeof words.deeds];
}

/** Today's tasks. Nothing happens to anyone who doesn't do them. */
export class DailyScene implements Scene {
  private time = 0;
  constructor(private readonly app: App, private readonly back: () => void) {}

  press(button: Button): void {
    this.app.beep('click');
    if (button !== 'A') this.back();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  /** None for an egg, or while on holiday. */
  private get tasks(): TaskId[] {
    const { daily } = this.app.save;
    return daily.day === this.app.today && !this.app.onHoliday ? daily.tasks : [];
  }

  draw(s: Screen): void {
    const words = t().daily;
    const { app, tasks, time } = this;
    const { done } = app.save.daily;
    s.centered(words.title, 5);
    s.rect(4, 13, WIDTH - 8, 1);
    tasks.forEach((task, i) => {
      const y = 19 + i * 11;
      s.frame(4, y - 1, 7, 7);
      if (done.includes(task)) for (const [x, dy] of [[5, 2], [6, 3], [7, 4], [8, 2], [9, 0], [10, -2]] as const) { s.set(x, y + dy); s.set(x, y + dy - 1); }
      s.text(taskText(task), 14, y);
    });
    const all = tasks.length > 0 && done.length === tasks.length;
    s.centered(!tasks.length ? words.none : all ? words.finished : words.pays(DAILY_COINS, DAILY_BONUS), tasks.length ? 53 : 32);
    if (app.pet.stage !== 'dead') drawPet(s, app.pet, 48, 83 - (all ? Math.abs(Math.sin(time / 180)) * 4 : 0), { ...(all && { mood: 'happy' }), scale: 1 });
    s.centered(t().keys.back, 88);
  }

  describe(): string {
    const { done } = this.app.save.daily;
    const words = t().daily;
    return `${words.title}: ${this.tasks.map((task) => taskText(task) + (done.includes(task) ? ` (${words.done})` : '')).join(', ') || words.none}`;
  }
}
