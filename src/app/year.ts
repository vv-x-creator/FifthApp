import { BOOK_ITEMS } from '../book';
import { noise, type Moment } from '../display/moments';
import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { BOOK_SPRITES } from '../display/finds';
import { FLAG, SHELF_SPRITES, TROPHY } from '../display/sprites';
import { weekEnd } from '../family/protocol';
import { GAMES } from '../games';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { posing, type PhotoKind, type PhotoPet } from '../photo';
import { ageInDays, newEgg, type Pet } from '../sim/pet';
import type { App } from './app';
import { drawPhoto, photoDate, photoTitle } from './photos';
import type { Save } from './save';
import type { Scene } from './scenes';
import type { YearLog, YearReview } from './year-log';

const DAY = 86_400_000;
const MOST_PETS = 5;

const yearOfDay = (day: number) => new Date(day * DAY).getUTCFullYear();
/** The rarest moments first. */
const BEST: readonly PhotoKind[] = ['feast', 'triumph', 'weekend', 'bestie', 'friend', 'birthday', 'party', 'duel', 'grow', 'hatch'];

export function reviewOf(save: Save): YearReview {
  const { year, pet, past, generation } = save;
  const { of } = year;
  // An egg isn't raised yet, and a pet that has died is among the past ones.
  const now = pet.stage === 'egg' || pet.stage === 'dead' ? [] : [posing(pet)];
  const raised = Math.max(0, generation - year.first + (pet.stage === 'egg' ? 0 : 1));
  const before = past.filter((p) => p.generation >= year.first).map((p): PhotoPet => ({ name: p.name, stage: p.stage, teenForm: p.teenForm, form: p.form, worn: [], traits: p.traits }));
  const photos = save.photos.filter(({ day }) => yearOfDay(day) === of);
  const inYear = (week: number) => new Date(weekEnd(week) - 1).getFullYear() === of;
  return {
    of, raised, pets: [...now, ...before].slice(0, MOST_PETS),
    gifts: save.gifts.filter(({ day }) => yearOfDay(day) === of).length,
    goals: [...save.wonWeeks, ...save.weekends.won].filter(inYear).length,
    games: year.whole ? year.games : null, visits: year.whole ? year.visits : null,
    finds: BOOK_ITEMS.filter((item) => save.book[item]).length,
    photo: [...photos].reverse().sort((a, b) => BEST.indexOf(a.kind) - BEST.indexOf(b.kind))[0] ?? null,
  };
}

/** When a new year has begun, puts the old one away and starts counting again. Null if there's nothing to do. */
export function turnYear(save: Save, now: number): YearLog | null {
  const date = new Date(now);
  const of = date.getFullYear();
  let { year } = save;
  if (year.of >= of) return null;
  // From before any of this was counted. In January it's still last year that is of interest.
  if (!year.of) year = { ...year, of: date.getMonth() === 0 ? of - 1 : of, whole: false, first: 1 };
  if (year.of === of) return year;
  const { pet, generation } = save;
  const last = year.of === of - 1 ? reviewOf({ ...save, year }) : null;
  return { of, whole: true, first: pet.stage === 'dead' ? generation + 1 : generation, games: 0, visits: 0, told: year.told, last };
}

/** The year to look back on just now: this one in its last days, and otherwise the one before. */
export function yearToReview(save: Save, now: number): YearReview | null {
  const date = new Date(now);
  return date.getMonth() === 11 && date.getDate() >= 26 && save.year.of === date.getFullYear() ? reviewOf(save) : save.year.last;
}

/** Shows by itself from the 30th of December until the end of January, if there's something to tell. */
export function yearToTell(save: Save, now: number): YearReview | null {
  const date = new Date(now);
  if (!(date.getMonth() === 0 || (date.getMonth() === 11 && date.getDate() >= 30))) return null;
  const review = yearToReview(save, now);
  // A pet of a day or two has nothing to look back on yet.
  const lived = save.generation > 1 || ageInDays(save.pet) >= 3;
  return review && lived && review.of > save.year.told && review.of >= date.getFullYear() - 1 && review.raised > 0 ? review : null;
}

const FLOOR = 62;
const modelOf = (pet: PhotoPet): Pet => ({ ...newEgg(0, 0), ...pet, happy: 80 });

/** Everything in numbers. */
function figures(review: YearReview): [string, number][] {
  const words = t().year.figures;
  return ([
    [words.pets, review.raised], [words.games, review.games], [words.visits, review.visits],
    [words.goals, review.goals], [words.gifts, review.gifts], [words.finds, review.finds],
  ] as [string, number | null][]).filter((row): row is [string, number] => Boolean(row[1]));
}

/** For sharing: the year on one card. */
export function drawYearCard(s: Screen, review: YearReview): void {
  s.clear();
  s.centered(t().year.title(review.of), 5);
  s.rect(4, 13, WIDTH - 8, 1);
  const rows = figures(review).slice(0, 5);
  const floor = 86 - rows.length * 8;
  review.pets.slice(0, 3).forEach((pet, i, all) => drawPet(s, modelOf(pet), 48 + (i === 0 ? 0 : i === 1 ? -30 : 30), floor - 3, { mood: 'happy', scale: i === 0 && floor > 50 ? 2 : 1, look: all.length > 1 && i ? (i === 1 ? 1 : -1) : 0 }));
  s.rect(8, floor - 2, WIDTH - 16, 1);
  rows.forEach(([label, n], i) => { s.text(label, 10, floor + 3 + i * 8); s.text(String(n), 87 - String(n).length * 4, floor + 3 + i * 8); });
}
export const yearStory = (review: YearReview): string => t().shareText.year(review.of, review.raised);

type Page = 'cover' | 'pets' | 'games' | 'together' | 'finds' | 'photo' | 'end';

/** A look back at a year, page by page. */
export class YearScene implements Scene {
  readonly busy = true;
  private at = 0;
  private time = 0;
  private readonly pages: Page[];

  constructor(private readonly app: App, private readonly review: YearReview, private readonly done: () => void) {
    this.pages = ['cover', 'pets', ...(this.records.length ? ['games' as const] : []),
      ...(review.goals || review.gifts || review.visits ? ['together' as const] : []), ...(review.finds ? ['finds' as const] : []), ...(review.photo ? ['photo' as const] : []), 'end'];
    app.update({ year: { ...app.save.year, told: Math.max(app.save.year.told, review.of) } });
    app.beep('fanfare');
  }

  private get page(): Page {
    return this.pages[this.at]!;
  }

  /** The best scores ever, with nothing but what everyone can play. */
  private get records(): [string, number][] {
    const { highScores } = this.app.save;
    return GAMES.filter(({ id }) => highScores[id]).map(({ id }): [string, number] => [t().games[id].title, highScores[id]!]).slice(0, 5);
  }

  get moment(): Moment | undefined {
    return this.app.bigMoments && this.page === 'cover' && this.time < 5000 ? { kind: 'fireworks', time: this.time } : undefined;
  }

  press(button: Button): void {
    const { app } = this;
    if (this.at === 0 && this.time < 800) return; // a leftover tap
    app.beep('click');
    if (button === 'C') return this.done();
    if (button === 'A') {
      if (!this.at) return;
      this.at--;
    } else if (this.page === 'end') return app.openShare(this.review);
    else this.at++;
    this.time = 0;
  }

  tick(ms: number): void {
    this.time += ms;
  }

  private get title(): string {
    const { titles, title } = t().year;
    return this.page === 'cover' || this.page === 'end' ? title(this.review.of) : titles[this.page];
  }

  private get lines(): string[] {
    const words = t().year;
    const { raised, goals, gifts, visits, games, finds, photo } = this.review;
    switch (this.page) {
      case 'cover': return words.cover;
      case 'pets': return [words.raised(raised)];
      case 'games': return games ? [words.played(games)] : [];
      case 'together': return [goals ? words.goals(goals) : '', gifts ? words.gifts(gifts) : '', visits ? words.visits(visits) : ''].filter(Boolean);
      case 'finds': return [words.finds(finds, BOOK_ITEMS.length)];
      case 'photo': return [photoTitle(photo!), photoDate(photo!)];
      case 'end': return words.thanks;
    }
  }

  private get keys(): string {
    const { keys } = t().year;
    return this.at === 0 ? keys.first : this.page === 'end' ? keys.last : keys.middle;
  }

  draw(s: Screen): void {
    const { page, time, review, lines } = this;
    const hop = (n: number) => Math.abs(Math.sin(time / 200 + n)) * 4;
    const happy = { mood: 'happy' as const };
    const [first] = review.pets;
    if (page === 'photo') drawPhoto(s, review.photo!, time);
    else {
      s.centered(this.title, 4);
      s.invert(0, 0, WIDTH, 11);
    }
    switch (page) {
      case 'cover':
        // The year's digits drop in one after another.
        [...String(review.of)].forEach((digit, i) => {
          const fall = Math.min(1, Math.max(0, (time - i * 220) / 450));
          s.text(digit, 17 + i * 16, 17 - (1 - fall) ** 2 * 45, 4);
        });
        s.rect(0, 0, WIDTH, 11);
        s.centered(this.title, 4); s.rect(0, 0, WIDTH, 11, false); s.centered(this.title, 4); s.invert(0, 0, WIDTH, 11);
        if (first) drawPet(s, modelOf(first), 48, FLOOR - hop(0), happy);
        break;
      case 'pets': {
        const shown = [...review.pets].reverse();
        shown.forEach((pet, i) => {
          if (time < i * 350) return;
          const x = WIDTH * (i + 0.5) / shown.length;
          // In two rows, so that there's room for all.
          drawPet(s, modelOf(pet), x, (shown.length > 3 && i % 2 ? 38 : FLOOR) - (time < i * 350 + 500 ? hop(0) : 0), { ...happy, scale: shown.length < 3 ? 2 : 1 });
        });
        break;
      }
      case 'games':
        s.sprite(TROPHY, 6, 34);
        this.records.forEach(([label, best], i) => {
          if (time < i * 250) return;
          s.text(label, 22, 16 + i * 9);
          s.text(String(best), 93 - String(best).length * 4, 16 + i * 9);
        });
        break;
      case 'together':
        if (review.goals) s.sprite(FLAG, 42, FLOOR - FLAG.length * 2, 2);
        else s.sprite(SHELF_SPRITES.teddy, 39, FLOOR - 27, 2);
        if (first) drawPet(s, modelOf(first), 18, FLOOR - hop(0), { ...happy, look: 1 });
        if (this.app.family?.relatives[0]) drawPet(s, { ...modelOf({ ...posing(newEgg(0, 0)), ...this.app.family.relatives[0].card, worn: [], traits: [] }) }, 80, FLOOR - hop(1.5), { ...happy, look: -1 });
        break;
      case 'finds': {
        const found = BOOK_ITEMS.filter((item) => this.app.save.book[item]);
        for (let i = 0; i < Math.min(12, found.length); i++) {
          if (time < i * 120) break;
          const sprite = BOOK_SPRITES[found[(i + Math.floor(time / 3000) * 12) % found.length]!];
          s.sprite(sprite, Math.round(4 + (i % 4) * 23 + (20 - sprite[0]!.length) / 2), Math.round(14 + Math.floor(i / 4) * 16 + (15 - sprite.length) / 2));
        }
        break;
      }
      case 'end':
        for (let i = 0; i < 14; i++) s.rect(noise(i + 5) * WIDTH, 13 + ((time / (28 + (i % 3) * 9) + noise(i) * 60) % 48), 1 + (i % 2), 2);
        if (first) drawPet(s, modelOf(first), 48, FLOOR - hop(0), { ...happy, scale: 2 });
    }
    if (page !== 'photo' && page !== 'games' && page !== 'finds') s.rect(4, FLOOR, WIDTH - 8, 1);
    if (page === 'photo') return s.centered(photoDate(review.photo!), 82), s.centered(this.keys, 90);
    // Three lines fit, two look better a little lower.
    lines.forEach((line, i) => s.centered(line, (lines.length > 2 ? 65 : 68) + i * (lines.length > 2 ? 7 : 8)));
    s.centered(this.keys, 88);
  }

  describe(): string {
    return `${this.title}. ${this.lines.join(' ')} ${this.page === 'games' ? this.records.map((r) => r.join(' ')).join(', ') : ''} ${this.keys}`.replace(/ +/g, ' ');
  }
}
