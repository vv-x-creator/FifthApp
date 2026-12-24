import { scoreOf, TUNES, type TuneName } from './music';

type Note = [frequency: number, ms: number];

const SOUNDS = {
  click: [[1800, 30]],
  confirm: [[1400, 50], [2100, 70]],
  refuse: [[400, 90], [300, 140]],
  good: [[1200, 60], [1600, 60], [2400, 110]],
  bad: [[700, 100], [500, 180]],
  alert: [[2000, 90], [0, 60], [2000, 90], [0, 60], [2000, 90]],
  grow: [[1000, 90], [1300, 90], [1600, 90], [2100, 220]],
  crack: [[300, 20], [900, 15], [200, 30]],
  charge: [[300, 260], [360, 240], [430, 220], [520, 200], [620, 180], [740, 160], [880, 140], [1050, 120], [1250, 100], [1500, 90], [1800, 80]],
  burst: [[2600, 40], [2000, 40], [1500, 50], [1000, 60], [600, 90]],
  land: [[260, 60], [180, 90], [0, 120], [1600, 70], [2100, 160]],
  fanfare: [[1050, 110], [1050, 60], [1050, 60], [1400, 170], [1175, 130], [1400, 90], [1760, 420], [0, 60], [2100, 90], [2640, 260]],
  farewell: [[1050, 420], [880, 420], [1320, 620], [0, 200], [1050, 420], [1760, 900]],
  hiss: [[3900, 40], [3100, 30], [4200, 50], [3500, 40], [4000, 60], [3300, 50], [4300, 80]],
  toneA: [[900, 220]],
  toneB: [[1300, 220]],
  toneC: [[1800, 220]],
} satisfies Record<string, Note[]>;

export type SoundName = keyof typeof SOUNDS;
export type Beep = (name: SoundName) => void;

/** Audio that hasn't advanced for this long between taps is dead, whatever it claims. */
const STUCK_MS = 400;
const VOLUME = 0.25; // square waves are loud for their level, but phone speakers are small

/** Music stays in the background, and is softer than the beeps. */
const MUSIC_VOLUME = 0.09;
const MUSIC_WAVE = 'triangle';
/** How far ahead notes are handed over, in seconds, so that a slow moment doesn't break the melody. */
const AHEAD = 0.5;

export class Beeper {
  /** The melody going on: which note comes next, and when. */
  private song: { name: TuneName; notes: ReturnType<typeof scoreOf>; next: number; at: number; gain: GainNode; audio: AudioContext } | null = null;

  private audio: AudioContext | null = null;
  /** The latest sound asked for before audio was running. */
  private waiting: SoundName | null = null;
  /** The sound of the current tap, replayed if audio turns out to be dead. */
  private latest: SoundName | null = null;
  /** The audio clock at an earlier tap, to notice when it has stopped. */
  private lastSeen = { at: 0, clock: 0 };

  /**
   * Browsers only allow audio after a completed tap or a key press, so call this from those.
   * Safe to call often: it also revives audio after a phone call or other interruption.
   */
  unlock(): void {
    try {
      if (this.isStuck()) {
        const current = this.latest;
        this.release();
        this.waiting = current;
      }
      if (!this.audio) {
        // Without this, iPhones in silent mode mute the game. It has its own sound setting instead.
        const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
        if (audioSession) audioSession.type = 'playback';
        this.audio = new AudioContext();
        this.lastSeen = { at: performance.now(), clock: this.audio.currentTime };
      }
      if (this.audio.state === 'running') this.playWaiting();
      else void this.audio.resume().then(this.playWaiting, () => {});
    } catch {
      // No audio available: the game is fully playable without it.
    }
  }

  /**
   * Call when the app goes to the background. iPhones can kill its audio there while still
   * reporting it as running, so it's safer to start afresh on the next tap.
   */
  release(): void {
    const { audio } = this;
    this.audio = null;
    this.waiting = null;
    this.song = null;
    void audio?.close().catch(() => {});
  }

  private isStuck(): boolean {
    const now = performance.now();
    if (!this.audio || now - this.lastSeen.at < STUCK_MS) return false;
    const stuck = this.audio.currentTime === this.lastSeen.clock;
    this.lastSeen = { at: now, clock: this.audio.currentTime };
    return stuck;
  }

  private playWaiting = (): void => {
    const name = this.waiting;
    this.waiting = null;
    if (name) this.play(name);
  };

  /** Keeps a melody going, or silence. Call it all the time: it does something only when a note is due. */
  hum(name: TuneName | null): void {
    const { audio } = this;
    if (this.song && (this.song.name !== name || this.song.audio !== audio)) {
      // Notes already handed over must not be heard either.
      this.song.gain.gain.value = 0;
      this.song = null;
    }
    if (!name || audio?.state !== 'running') return;
    if (!this.song) {
      const gain = audio.createGain();
      gain.gain.value = MUSIC_VOLUME;
      gain.connect(audio.destination);
      this.song = { name, notes: scoreOf(name), next: 0, at: audio.currentTime + 0.3, gain, audio };
    }
    const { song } = this;
    // After a pause it goes on from here, without catching up.
    song.at = Math.max(song.at, audio.currentTime);
    while (song.at < audio.currentTime + AHEAD) {
      const [frequency, ms] = song.notes[song.next]!;
      if (frequency > 0) {
        const tone = audio.createOscillator();
        tone.type = MUSIC_WAVE;
        tone.frequency.value = frequency;
        tone.connect(song.gain);
        tone.start(song.at);
        // A little apart, so that repeated notes are heard as such.
        tone.stop(song.at + (ms / 1000) * 0.85);
      }
      song.at += ms / 1000;
      song.next++;
      if (song.next === song.notes.length) {
        song.next = 0;
        song.at += TUNES[song.name].rest;
      }
    }
  }

  play: Beep = (name) => {
    const { audio } = this;
    this.latest = name;
    if (audio?.state !== 'running') {
      this.waiting = name;
      return;
    }
    const gain = audio.createGain();
    gain.gain.value = VOLUME;
    gain.connect(audio.destination);
    let at = audio.currentTime;
    for (const [frequency, ms] of SOUNDS[name]) {
      const end = at + ms / 1000;
      if (frequency > 0) {
        const tone = audio.createOscillator();
        tone.type = 'square';
        tone.frequency.value = frequency;
        tone.connect(gain);
        tone.start(at);
        tone.stop(end);
      }
      at = end;
    }
  };
}
