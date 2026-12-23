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

export class Beeper {
  muted = false;
  private audio: AudioContext | null = null;

  /** Browsers only allow audio after a tap or key press, so call this from one. */
  unlock(): void {
    try {
      this.audio ??= new AudioContext();
      if (this.audio.state !== 'running') void this.audio.resume().catch(() => {});
    } catch {
      // No audio available: the game is fully playable without it.
    }
  }

  play: Beep = (name) => {
    if (this.muted || this.audio?.state !== 'running') return;
    const { audio } = this;
    const gain = audio.createGain();
    gain.gain.value = 0.05;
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
