import type { Moment } from '../display/moments';
import type { Screen } from '../display/screen';
import type { App } from './app';
import type { Scene } from './scenes';
import type { SoundName } from './sound';

/** A short animation that then moves on. Any press skips it. */
export abstract class Interlude implements Scene {
  protected time = 0;
  constructor(private readonly length: number, private readonly done: () => void) {}
  press(): void {
    this.done();
  }
  tick(ms: number): void {
    this.time += ms;
    if (this.time >= this.length) this.done();
  }
  abstract draw(s: Screen): void;
  abstract describe(): string;
}

export type Cue = [ms: number, sound: SoundName];

/** Plays each sound of an animation once, when its time comes. */
export class Cues {
  private next = 0;
  constructor(private readonly cues: Cue[]) {}
  reach(time: number, beep: (name: SoundName) => void): void {
    while (this.next < this.cues.length && time >= this.cues[this.next]![0]) beep(this.cues[this.next++]![1]);
  }
}

/** A big event, which the page around the toy joins in on. */
export abstract class BigMoment extends Interlude {
  private readonly cues: Cues;
  constructor(protected readonly app: App, length: number, cues: Cue[], done: () => void) {
    super(length, done);
    this.cues = new Cues(cues);
  }

  /** What the page should show, on top of the pixel screen. */
  abstract readonly moment: Moment;

  override press(): void {
    // Leftover taps shouldn't skip something this rare.
    if (this.time > 800) super.press();
  }

  override tick(ms: number): void {
    this.cues.reach(this.time + ms, this.app.beep);
    super.tick(ms);
  }
}
