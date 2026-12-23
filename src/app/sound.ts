type Note = [frequency: number, ms: number];

const SOUNDS = {
  click: [[1800, 30]],
  confirm: [[1400, 50], [2100, 70]],
  refuse: [[400, 90], [300, 140]],
  good: [[1200, 60], [1600, 60], [2400, 110]],
  bad: [[700, 100], [500, 180]],
  alert: [[2000, 90], [0, 60], [2000, 90], [0, 60], [2000, 90]],
  grow: [[1000, 90], [1300, 90], [1600, 90], [2100, 220]],
  death: [[900, 250], [700, 250], [500, 500]],
  toneA: [[900, 220]],
  toneB: [[1300, 220]],
  toneC: [[1800, 220]],
} satisfies Record<string, Note[]>;

export type SoundName = keyof typeof SOUNDS;
export type Beep = (name: SoundName) => void;

const VOLUME = 0.25; // square waves are loud for their level, but phone speakers are small

export class Beeper {
  private audio: AudioContext | null = null;
  /** The latest sound asked for before audio was running. */
  private waiting: SoundName | null = null;

  /**
   * Browsers only allow audio after a completed tap or a key press, so call this from those.
   * Safe to call often: it also revives audio after a phone call or a spell in the background.
   */
  unlock(): void {
    try {
      if (!this.audio) {
        // Without this, iPhones in silent mode mute the game. It has its own sound setting instead.
        const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
        if (audioSession) audioSession.type = 'playback';
        this.audio = new AudioContext();
      }
      if (this.audio.state === 'running') this.playWaiting();
      else void this.audio.resume().then(this.playWaiting, () => {});
    } catch {
      // No audio available: the game is fully playable without it.
    }
  }

  private playWaiting = (): void => {
    const name = this.waiting;
    this.waiting = null;
    if (name) this.play(name);
  };

  play: Beep = (name) => {
    const { audio } = this;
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
