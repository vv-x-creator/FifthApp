import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { newEgg, type Pet, type Trait } from '../sim/pet';
import type { App } from './app';
import type { Parent } from './save';
import type { Scene } from './scenes';

const ROWS = 3;
/** Up from the floor to each line of text next to a pet, when there are three of them. */
const THREE = [20, 13, 6];
const HEIGHT = 23;

interface Relation { pet: Pet; label: string; traits: Trait[] | null; heir: boolean; other?: Parent | null }

/** The generations, youngest first, each above its parent. An unbroken line means that something was passed on. */
export class TreeScene implements Scene {
  private page = 0;
  private readonly line: Relation[];

  constructor(private readonly app: App, private readonly back: () => void) {
    const { pet, past, generation, parent, egg } = app.save;
    const model = { ...newEgg(0, 0), happy: 80 };
    const label = (name: string, n: number) => `${n}. ${name || '-'}`;
    this.line = [
      // An egg that's been promised, waiting for its turn.
      ...(egg.nest ? [{ pet: newEgg(0, 0), label: t().egg.next, traits: null, heir: true, other: egg.nest }] : []),
      // Remembered already, if it has died.
      ...(pet.stage === 'dead' ? [] : [{ pet: { ...pet, worn: [] }, label: label(pet.name, generation), traits: pet.stage === 'egg' ? null : pet.traits, heir: pet.traits.length > 0, other: parent }]),
      ...past.map((p) => ({ pet: { ...model, stage: p.stage, teenForm: p.teenForm, form: p.form, traits: p.traits }, label: label(p.name, p.generation), traits: p.traits, heir: p.traits.length > 0, other: p.other })),
    ];
  }

  private get pages(): number {
    return Math.max(1, Math.ceil(this.line.length / ROWS));
  }

  press(button: Button): void {
    this.app.beep('click');
    if (button === 'A') this.page = (this.page + 1) % this.pages;
    else this.back();
  }

  tick(): void {}

  private get rows(): { row: Relation; parent: boolean }[] {
    const from = this.page * ROWS;
    return this.line.slice(from, from + ROWS).map((row, i) => ({ row, parent: from + i + 1 < this.line.length }));
  }

  private traits({ traits }: Relation): string {
    const words = t().tree;
    return traits === null ? '???' : traits.map((trait) => words.traits[trait]).join(', ') || words.none;
  }

  /** The one from another family, or another corner of this one. */
  private other({ name, nick }: Parent): string {
    return `+ ${name || nick}`;
  }

  draw(s: Screen): void {
    s.centered(t().tree.title, 3);
    s.rect(4, 10, WIDTH - 8, 1);
    this.rows.forEach(({ row, parent }, i) => {
      const floor = 13 + HEIGHT * (i + 1) - 3;
      drawPet(s, row.pet, 14, floor, { mood: 'happy' });
      if (parent) for (let y = 0; y < 4; y++) if (row.heir || y % 2) s.rect(13, floor + 1 + y, 2, 1);
      const lines = [row.label, ...(row.other ? [this.other(row.other)] : []), this.traits(row)];
      lines.forEach((line, n) => s.text(line, 27, floor - (lines.length === 3 ? THREE[n]! : [14, 6][n]!)));
    });
    s.centered(this.pages > 1 ? t().keys.album2 : t().keys.back, 88);
  }

  describe(): string {
    return `${t().tree.title}: ${this.rows.map(({ row }) => `${row.label}${row.other ? ` ${this.other(row.other)}` : ''} (${this.traits(row)})`).join('; ')}`;
  }
}
