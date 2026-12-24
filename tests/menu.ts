import type { App } from '../src/app/app';

/** Goes through menus by name, as they are written on the screen: first an icon of the home screen, then rows of lists. */
export function choose(app: App, icon: 'feed' | 'play' | 'stats' | 'more', ...rows: string[]): void {
  const at = ['feed', 'play', 'clean', 'sleep', 'medicine', 'scold', 'stats', 'more'].indexOf(icon) + 1;
  for (let i = 0; i < at; i++) app.press('A');
  app.press('B');
  pick(app, ...rows);
}

/** The same from a list that's already open. */
export function pick(app: App, ...rows: string[]): void {
  for (const row of rows) {
    const here = () => app.describe().replace(/^.*?(menu| [^:]+): /, '');
    const seen: string[] = [];
    while (here() !== row && !here().startsWith(`${row} `)) {
      if (seen.includes(here())) throw new Error(`No ${row} among ${seen.join(', ')}`);
      seen.push(here());
      app.press('A');
    }
    app.press('B');
  }
}
