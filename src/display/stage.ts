import { t } from '../i18n';
import type { Pet } from '../sim/pet';
import { burstAt, countedScore, departsAt, FAREWELL, HATCH, LEAP, noise, RECORD, STAND, type Moment } from './moments';
import { drawPet, petPixels, spritePixels, textPixels, type Pixel } from './pet-view';
import { Screen, WIDTH } from './screen';
import { CROWN } from './sprites';

const INK = '#1d2416';
const CREAM = '#fff6d8';
const GOLD = '#ffd23f';
const PARTY = [GOLD, '#ff6b6b', '#4ecdc4', CREAM, '#a78bfa', '#7bd651'];
const TAU = Math.PI * 2;

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** Overshoots a little before settling. */
const spring = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

interface Layout {
  width: number;
  height: number;
  /** One pixel of the toy's screen, in page pixels. */
  cell: number;
  lcd: DOMRect;
  shell: DOMRect;
  colors: { light: string; main: string; dark: string };
}

/** Plays the big moments over the whole page, in front of the toy. Knows nothing about the game. */
export class Stage {
  private readonly g: CanvasRenderingContext2D;
  private layout: Layout | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly shell: HTMLElement,
    private readonly lcd: HTMLElement,
  ) {
    this.g = canvas.getContext('2d')!;
    addEventListener('resize', () => { this.layout = null; });
  }

  /** Paints one frame, or puts everything away when there is no moment. */
  draw(moment: Moment | null): void {
    if (!moment) {
      if (this.canvas.hidden) return;
      this.canvas.hidden = true;
      this.shell.style.transform = '';
      this.layout = null;
      return;
    }
    this.canvas.hidden = false;
    const layout = (this.layout ??= this.measure());
    this.g.clearRect(0, 0, layout.width, layout.height);
    if (moment.kind === 'farewell') this.farewell(layout, moment.time, moment.pet);
    else if (moment.kind === 'record') this.record(layout, moment);
    else this.grow(layout, moment);
  }

  private measure(): Layout {
    this.shell.style.transform = ''; // measure the toy at rest
    const ratio = Math.min(2, devicePixelRatio || 1);
    const width = innerWidth;
    const height = innerHeight;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.g.setTransform(ratio, 0, 0, ratio, 0, 0);
    const lcd = this.lcd.getBoundingClientRect();
    const style = getComputedStyle(document.body);
    const color = (name: string) => style.getPropertyValue(name).trim();
    return {
      width, height, lcd,
      cell: lcd.width / WIDTH,
      shell: this.shell.getBoundingClientRect(),
      colors: { light: color('--light'), main: color('--main'), dark: color('--dark') },
    };
  }

  // --- Hatching and growing ------------------------------------------------

  private grow(layout: Layout, moment: Extract<Moment, { before: Pet }>): void {
    const { kind, time, after } = moment;
    const since = time - burstAt(kind);
    this.moveShell(kind, time, since, LEAP.landed);
    if (since < 0) {
      if (kind === 'hatch') this.cracks(layout, HATCH.cracks.filter((at) => time >= at).length);
      else this.gather(layout, clamp(time / burstAt(kind)), time);
      return;
    }
    if (since >= LEAP.end) return;

    const lit = Math.min(clamp(since / 300), clamp((LEAP.landed - since) / 500));
    this.dim(layout, lit * 0.8, layout.colors.dark);
    this.rays(layout, lit, since);
    if (kind === 'hatch') this.halves(layout, since);
    this.ring(layout, since);
    this.burst(layout, since);
    if (since < LEAP.landed) this.leap(layout, since, after, LEAP, 0.45, 0.45);
    else this.dust(layout, since - LEAP.landed);
    // One soft flash; repeated flashing could be harmful.
    this.dim(layout, clamp(1 - since / 450) * 0.85, CREAM);
  }

  private moveShell(kind: 'hatch' | 'grow' | 'record', time: number, since: number, landed: number): void {
    let transform = '';
    if (since < 0 && kind === 'hatch') {
      // A jolt at every crack, dying down before the next.
      const last = HATCH.cracks.filter((at) => time >= at).at(-1);
      const jolt = last === undefined ? 0 : Math.exp(-(time - last) / 220);
      transform = `rotate(${Math.sin(time / 38) * (0.4 + jolt * 5)}deg)`;
    } else if (since < 0 && kind === 'grow') {
      const force = (time / burstAt(kind)) ** 2;
      transform = `translate(${Math.sin(time / 21) * force * 1.6}%, ${Math.cos(time / 17) * force}%)`;
    } else if (since > landed) {
      const t = since - landed;
      const squash = Math.cos(t / 65) * Math.exp(-t / 220) * 0.07;
      transform = `scale(${1 + squash}, ${1 - squash})`;
    }
    this.shell.style.transform = transform;
  }

  /** Points of the zigzag across the toy where it breaks. */
  private seam({ shell }: Layout): [number, number][] {
    const y = shell.top + shell.height * 0.56;
    const steps = 14;
    return Array.from({ length: steps + 1 }, (_, i) => [
      shell.left + (shell.width * i) / steps,
      y + (i % 2 ? -1 : 1) * shell.height * (0.02 + noise(i) * 0.03),
    ]);
  }

  private cracks(layout: Layout, count: number): void {
    if (!count) return;
    const { g } = this;
    const points = this.seam(layout);
    const shown = points.slice(0, Math.ceil((points.length * count) / HATCH.cracks.length) + 1);
    g.lineJoin = 'miter';
    for (const [color, width, shift] of [[layout.colors.light, 4, 1.5], ['#2b120c', 2, 0]] as const) {
      g.strokeStyle = color;
      g.lineWidth = layout.cell * width;
      g.beginPath();
      for (const [x, y] of shown) g.lineTo(x, y + shift * layout.cell);
      // Side cracks from every other corner.
      shown.forEach(([x, y], i) => {
        if (i % 3 !== 1) return;
        const down = i % 2 ? -1 : 1;
        g.moveTo(x, y + shift * layout.cell);
        g.lineTo(x + layout.cell * 7, y + down * layout.cell * 11 + shift * layout.cell);
        g.lineTo(x + layout.cell * 2, y + down * layout.cell * 19 + shift * layout.cell);
      });
      g.stroke();
    }
  }

  /** The two halves of the eggshell fly off, uncovering the toy. */
  private halves(layout: Layout, since: number): void {
    const { g } = this;
    const { shell, colors, height } = layout;
    const t = since / 1000;
    if (t > 1.6) return;
    const middle = shell.left + shell.width / 2;
    const waist = shell.top + shell.height * 0.56;
    const seam = this.seam(layout);
    for (const side of [-1, 1]) {
      g.save();
      g.translate(middle + side * t * shell.width * 0.35, waist + side * t * height * 0.35 + t * t * height * 0.65);
      g.rotate(side * t * 0.9);
      g.translate(-middle, -waist);
      const shade = g.createRadialGradient(
        shell.left + shell.width * 0.35, shell.top + shell.height * 0.22, 0, middle, waist, shell.height * 0.65);
      shade.addColorStop(0, colors.light);
      shade.addColorStop(0.6, colors.main);
      shade.addColorStop(1, colors.dark);
      g.beginPath();
      for (const [x, y] of seam) g.lineTo(x, y);
      g.ellipse(middle, waist, shell.width / 2, shell.height * (side < 0 ? 0.56 : 0.44), 0, 0, Math.PI, side < 0);
      g.closePath();
      g.fillStyle = shade;
      g.fill();
      g.strokeStyle = CREAM;
      g.lineWidth = layout.cell * 3;
      g.beginPath();
      for (const [x, y] of seam) g.lineTo(x, y);
      g.stroke();
      g.restore();
    }
  }

  private center({ lcd }: Layout): [number, number] {
    return [lcd.left + lcd.width / 2, lcd.top + lcd.height / 2];
  }

  /** Pixels are drawn in from all around, faster and faster. */
  private gather(layout: Layout, power: number, time: number): void {
    const [cx, cy] = this.center(layout);
    const reach = Math.max(layout.width, layout.height) * 0.6;
    for (let i = 0; i < 70; i++) {
      if (noise(i + 500) > power * 1.4) continue;
      const trip = (time / 900 + noise(i)) % 1;
      const angle = noise(i + 100) * TAU + trip * 0.8;
      const away = reach * (1 - trip ** 2);
      this.dot(layout, cx + Math.cos(angle) * away, cy + Math.sin(angle) * away, 2 + (i % 3), this.tint(layout, i), Math.min(1, trip * 3));
    }
  }

  private burst(layout: Layout, since: number): void {
    const [cx, cy] = this.center(layout);
    const t = since / 1000;
    for (let i = 0; i < 130; i++) {
      const life = 0.9 + noise(i + 50) * 1.1;
      if (t > life) continue;
      const angle = noise(i) * TAU;
      const speed = layout.height * (0.2 + noise(i + 200) * 0.75);
      const travelled = speed * (1 - Math.exp(-2.2 * t)) / 1.6;
      this.dot(layout, cx + Math.cos(angle) * travelled, cy + Math.sin(angle) * travelled + t * t * layout.height * 0.22,
        2 + Math.floor(noise(i + 300) * 5), this.tint(layout, i), clamp((life - t) * 2.5));
    }
  }

  private ring(layout: Layout, since: number): void {
    const t = since / 800;
    if (t >= 1) return;
    const { g } = this;
    g.globalAlpha = 1 - t;
    g.strokeStyle = CREAM;
    g.lineWidth = layout.cell * 10 * (1 - t) + 1;
    g.beginPath();
    g.arc(...this.center(layout), easeOut(t) * Math.max(layout.width, layout.height) * 0.7, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
  }

  private rays(layout: Layout, strength: number, since: number, middle = 0.45): void {
    if (strength <= 0) return;
    const { g } = this;
    const [cx] = this.center(layout);
    const cy = layout.height * middle;
    const reach = layout.width + layout.height;
    g.globalAlpha = strength * 0.55;
    g.fillStyle = layout.colors.light;
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * TAU + since / 3200;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(angle - 0.12) * reach, cy + Math.sin(angle - 0.12) * reach);
      g.lineTo(cx + Math.cos(angle + 0.12) * reach, cy + Math.sin(angle + 0.12) * reach);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  /**
   * Out of the screen, huge in front of the toy, and back in. `middle` and `room` say where on the
   * page it hangs and how tall it may be, as parts of the page's height. Returns where its head is.
   */
  private leap(layout: Layout, since: number, pet: Pet, timing: { up: number; top: number; landed: number }, middle: number, room: number) {
    const { lcd, cell, width, height } = layout;
    const look = since < timing.up || since > timing.top ? 0 : Math.floor(since / 450) % 2 ? 1 : -1;
    const pixels = petPixels(pet, { mood: 'happy', look });
    const wide = Math.max(...pixels.map((p) => Math.abs(p.x))) * 2 + 1;
    const tall = -Math.min(...pixels.map((p) => p.y));
    const small = cell * STAND.scale;
    const big = Math.min((width * 0.72) / wide, (height * room) / tall);
    const homeX = lcd.left + STAND.x * cell;
    const homeY = lcd.top + STAND.floor * cell;
    const topY = height * middle + (big * tall) / 2;

    const up = clamp(since / timing.up);
    const down = clamp((since - timing.top) / (timing.landed - timing.top)) ** 2;
    const size = down ? mix(big, small, down) : mix(small, big, spring(up));
    const hop = up === 1 && !down ? Math.abs(Math.sin(((since - timing.up) / 450) * Math.PI)) * big * 2 : 0;
    const x = mix(homeX, width / 2, down ? 1 - down : up);
    const y = (down ? mix(topY, homeY, down) : mix(homeY, topY, spring(up))) - hop;
    this.paint(pixels, x, y, size, INK, CREAM);
    return { x, y: y - tall * size, size };
  }

  // --- New high score ------------------------------------------------------

  private record(layout: Layout, moment: Extract<Moment, { kind: 'record' }>): void {
    const { time, previous, score, title, pet } = moment;
    const { width, height } = layout;
    this.moveShell('record', time, time, RECORD.landed);
    const lit = Math.min(clamp(time / 300), clamp((RECORD.landed - time) / 500));
    this.dim(layout, lit * 0.8, layout.colors.dark);
    this.rays(layout, lit, time, 0.7);
    this.ring(layout, time);
    this.burst(layout, time);
    this.confetti(layout, time);
    RECORD.fireworks.forEach((at, i) => {
      const x = width * [0.22, 0.8, 0.3, 0.72][i % 4]!;
      this.firework(layout, time - at, x, height * (0.12 + noise(i + 70) * 0.2), i);
    });

    if (time < RECORD.landed) {
      const head = this.leap(layout, time, pet, RECORD, 0.72, 0.25);
      // The crown falls from above and bounces once on the pet's head.
      const fall = (time - RECORD.counted) / (RECORD.crowned - RECORD.counted);
      if (fall > 0) {
        const after = (time - RECORD.crowned) / 300;
        const above = fall < 1 ? (1 - fall ** 2) * (head.y + 60) : after < 1 ? Math.sin(after * Math.PI) * head.size * 3 : 0;
        this.paint(spritePixels(CROWN), head.x, head.y - above, head.size, GOLD, INK);
      }
      this.banner(layout, time, countedScore(time, previous, score), title);
    } else this.dust(layout, time - RECORD.landed);
    this.dim(layout, clamp(1 - time / 450) * 0.7, CREAM);
  }

  /** The game, the huge score and the words above the pet. They shrink away at the end. */
  private banner(layout: Layout, time: number, score: number, title: string): void {
    const { width, height } = layout;
    const words = t().result.best;
    const show = spring(clamp((time - 150) / 550)) * (1 - clamp((time - RECORD.top) / 350));
    if (show <= 0) return;
    const middle = width / 2;
    const unit = Math.min(width * 0.86 / (words.length * 4), height * 0.011);
    // The number beats with each count, then once more when it arrives.
    const arrived = clamp(1 - Math.abs(time - RECORD.counted - 120) / 160);
    const digits = String(score);
    const huge = Math.min((width * 0.7) / (digits.length * 4), height * 0.03) * (1 + arrived * 0.35);
    this.paint(textPixels(title), middle, height * 0.08, unit * 0.8 * show, CREAM, INK);
    this.paint(textPixels(digits), middle, height * 0.23, huge * show, GOLD, INK);
    if (time > RECORD.counted) {
      const pop = spring(clamp((time - RECORD.counted) / 350)) * (1 - clamp((time - RECORD.top) / 350));
      this.paint(textPixels(words), middle, height * 0.375, unit * pop, CREAM, INK);
    }
  }

  private confetti(layout: Layout, time: number): void {
    const { width, height, cell } = layout;
    const fade = clamp((RECORD.end - time) / 700);
    for (let i = 0; i < 90; i++) {
      const s = (time - RECORD.counted - noise(i) * 1600) / 1000;
      if (s < 0) continue;
      const y = -20 + s * height * (0.28 + noise(i + 20) * 0.25);
      if (y > height + 20) continue;
      const x = noise(i + 60) * width + Math.sin(s * 3 + i) * cell * 8;
      // Turning over as it falls.
      const { g } = this;
      g.globalAlpha = fade;
      g.fillStyle = PARTY[i % PARTY.length]!;
      const tall = cell * 5 * Math.abs(Math.cos(s * 5 + i)) + 1;
      g.fillRect(x, y - tall / 2, cell * 3, tall);
      g.globalAlpha = 1;
    }
  }

  private firework(layout: Layout, since: number, x: number, y: number, seed: number): void {
    const s = since / 1000;
    if (s < 0 || s > 1.1) return;
    for (let i = 0; i < 36; i++) {
      const angle = (i / 36) * TAU;
      const reach = layout.width * (i % 2 ? 0.34 : 0.2) * (1 - Math.exp(-4 * s));
      this.dot(layout, x + Math.cos(angle) * reach, y + Math.sin(angle) * reach + s * s * layout.height * 0.08,
        3.5 - s * 2, PARTY[(seed + (i % 2)) % PARTY.length]!, clamp((1.1 - s) * 2));
    }
  }

  private dust(layout: Layout, since: number): void {
    const t = since / 700;
    if (t >= 1) return;
    const { lcd, cell } = layout;
    for (let i = 0; i < 26; i++) {
      const angle = Math.PI + noise(i) * Math.PI;
      const away = easeOut(t) * lcd.width * (0.35 + noise(i + 40) * 0.6);
      this.dot(layout, lcd.left + STAND.x * cell + Math.cos(angle) * away, lcd.top + STAND.floor * cell + Math.sin(angle) * away * 0.7,
        2 + (i % 3), this.tint(layout, i), 1 - t);
    }
  }

  // --- Farewell ------------------------------------------------------------

  /** The light goes down, and the pet drifts off as glowing pixels. */
  private farewell(layout: Layout, time: number, pet: Pet): void {
    this.dim(layout, 0.55 * Math.min(clamp(time / 1200), clamp((FAREWELL.end - time) / 900)));
    const { lcd, cell } = layout;
    const cutout = new Screen();
    drawPet(cutout, pet, STAND.x, STAND.floor, { mood: 'asleep', scale: STAND.scale });
    cutout.pixels.forEach((on, i) => {
      const px = i % WIDTH;
      const py = Math.floor(i / WIDTH);
      if (!on || (px + py) % 2) return; // every other pixel is plenty
      const t = (time - departsAt(px, py)) / 1000;
      const life = 2 + noise(i) * 1.4;
      if (t <= 0 || t > life) return;
      const rise = (t * 0.1 + t * t * 0.07) * layout.height;
      const sway = Math.sin(t * 2 + noise(i + 9) * TAU) * t * cell * 9;
      const twinkle = 0.75 + Math.sin(t * 5 + i) * 0.25;
      this.dot(layout, lcd.left + px * cell + sway + (px - 48) * t * cell * 0.5, lcd.top + py * cell - rise, 1.6 + noise(i + 3), CREAM,
        clamp(t * 4) * clamp((life - t) * 1.2) * twinkle);
    });
  }

  // --- Brushes -------------------------------------------------------------

  /** Paints a picture with big pixels, outlined so that it stands out from everything behind it. */
  private paint(pixels: Pixel[], x: number, y: number, size: number, ink: string, outline: string): void {
    const { g } = this;
    g.fillStyle = outline;
    for (const p of pixels) if (p.ink) g.fillRect(x + (p.x - 0.5) * size, y + (p.y - 0.5) * size, size * 2, size * 2);
    for (const p of pixels) {
      g.fillStyle = p.ink ? ink : CREAM;
      const left = Math.round(x + p.x * size);
      const top = Math.round(y + p.y * size);
      g.fillRect(left, top, Math.round(x + (p.x + 1) * size) - left, Math.round(y + (p.y + 1) * size) - top);
    }
  }

  private tint({ colors }: Layout, i: number): string {
    return [CREAM, colors.light, colors.main, CREAM, INK][i % 5]!;
  }

  private dot({ cell }: Layout, x: number, y: number, size: number, color: string, alpha: number): void {
    const { g } = this;
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.fillRect(x - (size * cell) / 2, y - (size * cell) / 2, size * cell, size * cell);
    g.globalAlpha = 1;
  }

  private dim({ width, height }: Layout, alpha: number, color = '#1c0f0a'): void {
    if (alpha <= 0) return;
    this.g.globalAlpha = alpha;
    this.g.fillStyle = color;
    this.g.fillRect(0, 0, width, height);
    this.g.globalAlpha = 1;
  }
}
