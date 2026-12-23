import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Beeper } from '../src/app/sound';

/** Mimics the parts of AudioContext we use, including an iPhone's "running" but dead state. */
class FakeAudio {
  static all: FakeAudio[] = [];
  state = 'running';
  dead = false;
  closed = false;
  tones = 0;
  destination = {};
  private readonly born = performance.now();
  private frozenAt = 0;
  constructor() {
    FakeAudio.all.push(this);
  }
  get currentTime() {
    return this.dead ? this.frozenAt : (performance.now() - this.born) / 1000;
  }
  die() {
    this.frozenAt = this.currentTime;
    this.dead = true;
  }
  resume = async () => {};
  close = async () => { this.closed = true; };
  createGain = () => ({ gain: { value: 0 }, connect() {} });
  createOscillator = () => ({ type: '', frequency: { value: 0 }, connect() {}, start: () => { this.tones++; }, stop() {} });
}

/** The game asks for the sound when a tap starts; browsers allow audio when it ends. */
function tap(beeper: Beeper) {
  beeper.play('click');
  beeper.unlock();
  vi.advanceTimersByTime(1000);
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeAudio.all = [];
  vi.stubGlobal('AudioContext', FakeAudio);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('plays every tap once, on one audio context', () => {
  const beeper = new Beeper();
  for (let i = 0; i < 5; i++) tap(beeper);
  expect(FakeAudio.all.map((a) => a.tones)).toEqual([5]);
});

it('starts afresh after a spell in the background', () => {
  const beeper = new Beeper();
  tap(beeper);
  beeper.release();
  vi.advanceTimersByTime(3_600_000);
  tap(beeper);
  expect(FakeAudio.all.map((a) => [a.closed, a.tones])).toEqual([[true, 1], [false, 1]]);
});

it('recovers within two taps if audio dies without warning', () => {
  const beeper = new Beeper();
  tap(beeper);
  FakeAudio.all[0]!.die();
  tap(beeper);
  tap(beeper);
  tap(beeper);
  const [dead, fresh] = FakeAudio.all;
  expect(dead!.closed).toBe(true);
  expect(fresh!.tones).toBe(2);
  expect(FakeAudio.all).toHaveLength(2);
});
