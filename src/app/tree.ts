import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import type { Button } from '../games/types';
import { t } from '../i18n';
import { newEgg, type Pet, type Trait } from '../sim/pet';
import type { App } from './app';
import type { Scene } from './scenes';

const ROWS = 3;
const HEIGHT = 23;

interface Relation { pet: Pet; label: string; traits: Trait[] | null; heir: boolean }

/** The generations, youngest first, each above its parent. An unbroken line means that something was passed on. */
export class TreeScene implements Scene {
  private page = 0;
  private readonly line: Relation[];

  constructor(private readonly app: App, private readonly back: () => void) {
    const { pet, past, generation } = app.save;
    const model = { ...newEgg(0, 0), happy: 80 };
    const label = (name: string, n: number) => `${n}. ${name || '-'}`;
    this.line = [
      // Remembered already, if it has died.
      ...(pet.stage === 'dead' ? [] : [{ pet: { ...pet, worn: [] }, label: label(pet.name, generation), traits: pet.stage === 'egg' ? null : pet.traits, heir: pet.traits.length > 0 }]),
      ...past.map((p) => ({ pet: { ...model, stage: p.stage, teenForm: p.teenForm, form: p.form, traits: p.traits }, label: label(p.name, p.generation), traits: p.traits, heir: p.traits.length > 0 })),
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

  draw(s: Screen): void {
    s.centered(t().tree.title, 3);
    s.rect(4, 10, WIDTH - 8, 1);
    this.rows.forEach(({ row, parent }, i) => {
      const floor = 13 + HEIGHT * (i + 1) - 3;
      drawPet(s, row.pet, 14, floor, { mood: 'happy' });
      if (parent) for (let y = 0; y < 4; y++) if (row.heir || y % 2) s.rect(13, floor + 1 + y, 2, 1);
      s.text(row.label, 27, floor - 14);
      s.text(this.traits(row), 27, floor - 6);
    });
    s.centered(this.pages > 1 ? t().keys.album2 : t().keys.back, 88);
  }

  describe(): string {
    return `${t().tree.title}: ${this.rows.map(({ row }) => `${row.label} (${this.traits(row)})`).join('; ')}`;
  }
}
