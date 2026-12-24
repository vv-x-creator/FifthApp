import { drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { t } from '../i18n';
import type { Button } from '../games/types';
import type { App } from './app';
import type { Scene } from './scenes';

const FLOOR = 79;

/** Tells once that there's a backup code, and that it should be kept somewhere else than on this phone. */
export class CodeScene implements Scene {
  private time = 0;

  constructor(private readonly app: App) {
    app.beep('alert');
  }

  press(button: Button): void {
    // Not a leftover tap from whatever was on the screen before.
    if (this.time < 800 || button === 'A') return;
    this.app.vault?.seen();
    this.app.beep('click');
    this.app.home();
    if (button === 'B') this.app.openBackup();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  draw(s: Screen): void {
    const { title, lines, keys } = t().codeReminder;
    s.centered(title, 4);
    lines.forEach((line, i) => s.centered(line, 15 + i * 8));
    s.rect(0, FLOOR, WIDTH, 1);
    drawPet(s, this.app.pet, 34, FLOOR, { mood: 'happy', scale: 2 });
    // A note with four words on it.
    const y = 52 + Math.round(Math.sin(this.time / 300));
    s.frame(58, y, 24, 22);
    [12, 16, 9, 14].forEach((width, i) => s.rect(61, y + 4 + i * 4, width, 1));
    if (this.time >= 800) s.centered(keys, 87);
  }

  describe(): string {
    const { title, lines, keys } = t().codeReminder;
    return `${title} ${lines.join(' ')} ${keys}`;
  }
}
