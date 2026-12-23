import { drawPet, petPixels } from '../display/pet-view';
import { WIDTH, type Screen, type Sprite } from '../display/screen';
import { BOLT, CHOCOLATE, WATER, ZED } from '../display/sprites';
import { t } from '../i18n';
import { drunkenness, isAlive, isHungover, isJittery, type Action, type Pet } from '../sim/pet';
import type { App } from './app';
import { EatScene } from './care';
import { Interlude } from './interlude';
import type { ListItem } from './scenes';
import { openCoffee } from './adult-life';
import { seasonalDrink, type Drink } from './seasons';

const FLOOR = 79;

/** Pours one for the pet, and says how it took it. Returns false if it won't have any. */
export function openDrink(app: App, { glass, hot }: Drink, back: () => void, action: Action = 'drink'): boolean {
  const before = app.pet;
  if (!app.do(action)) return false;
  app.go(new DrinkScene(app, glass, before, () => {
    back();
    const level = drunkenness(app.pet);
    if (action === 'coffee') {
      if (isJittery(app.pet)) app.say(t().notices.jittery);
    } else if (level !== 'sober' && action === 'drink') app.say(t().notices[level]);
  }, hot));
  return true;
}

/** What adult mode adds to the food menu. Only grown-up pets are offered a drink. */
export function treats(app: App, back: () => void): ListItem[] {
  if (!app.save.adult || !isAlive(app.pet)) return [];
  const words = t().list;
  const drink = seasonalDrink(app.now());
  return [
    {
      label: words.chocolate,
      run: () => {
        if (!app.do('chocolate')) return;
        app.go(new EatScene(app, CHOCOLATE, () => {
          back();
          if (app.pet.sick) {
            app.say(t().notices.tooMuch);
            app.beep('bad');
          }
        }));
      },
    },
    ...(app.pet.stage === 'adult' ? [{
      label: words[drink.word],
      run: () => { openDrink(app, drink, back); },
    }, {
      label: words.coffee,
      run: () => { openCoffee(app, back); },
    }] : []),
    ...(app.pet.drunk > 0 || app.pet.hangover > 0 ? [{
      label: words.water,
      run: () => { openDrink(app, { word: 'water', glass: WATER }, back, 'water'); },
    }] : []),
  ];
}

class DrinkScene extends Interlude {
  /** Shown as it was before, since the drink works only once it's down. */
  constructor(private readonly app: App, private readonly glass: Sprite, private readonly before: Pet, done: () => void, private readonly hot = false) {
    super(2600, done);
  }
  draw(s: Screen): void {
    const { time, glass } = this;
    s.rect(0, FLOOR, WIDTH, 1);
    const drinking = time > 700 && time < 1800;
    const gulp = drinking && Math.floor(time / 180) % 2 === 0;
    const down = time >= 1800;
    drawPet(s, down ? this.app.pet : { ...this.before, sleep: 'awake' }, 62, FLOOR - (gulp ? 2 : 0), { mood: gulp ? 'eating' : down ? 'happy' : 'neutral', look: -1, scale: 2 });
    const near = Math.min(1, time / 600);
    const x = -18 + near * 38;
    const y = 46 - (drinking ? 5 : 0);
    s.sprite(glass, x, y, 2);
    // The drink goes down as it's drunk.
    const gone = Math.min(1, Math.max(0, (time - 700) / 1100));
    const full = glass.findIndex((row) => row.includes('x'));
    glass.forEach((row, j) => {
      if (j < full + gone * 5) return;
      for (let i = 0; i < row.length; i++) if (row[i] === 'x') s.rect(x + i * 2, y + j * 2, 2, 2, (i + j) % 2 === 0);
    });
    if (this.hot && !down) {
      for (let i = 0; i < 9; i++) s.set(x + 5 + (i % 3) * 4 + Math.sin(time / 200 + i) * 1.5, y - 2 - ((time / 90 + i * 3) % 12));
    }
  }
  describe(): string {
    return t().say.drinking;
  }
}

/** A pet leaning over by up to `lean` pixels at the top of its head. */
function drawLeaning(s: Screen, pet: Pet, x: number, floor: number, lean: number, look: number): void {
  for (const p of petPixels(pet, { look })) s.rect(Math.round(x + p.x * 2 + (-p.y / 18) * lean), floor + p.y * 2, 2, 2, p.ink);
}

/** Its everyday life after a drink, or on the morning after. Returns false if there's nothing unusual. */
export function drawParty(s: Screen, pet: Pet, time: number, floor: number): boolean {
  const level = drunkenness(pet);
  if (level === 'out' && pet.sleep === 'nap') {
    // Flat on its side.
    const pixels = petPixels(pet);
    const lowest = Math.max(...pixels.map((p) => p.x));
    const breath = Math.floor(time / 900) % 2;
    for (const p of pixels) s.rect(18 - p.y * 2, floor + (p.x - lowest - 1) * 2 - (p.y < -8 ? breath : 0), 2, 2, p.ink);
    s.sprite(ZED, 62, 40 - breath * 2);
    if (breath) s.sprite(ZED, 71, 30);
    return true;
  }
  if (pet.sleep !== 'awake' || pet.sick) return false;
  if (level !== 'sober') {
    const wild = level === 'tipsy' ? 1 : 2.4;
    // Two rhythms together never quite repeat.
    const x = 37 + Math.sin(time / 1900) * 12 + Math.sin(time / 730) * 3 * wild;
    const lean = Math.sin(time / 520) * 5 * wild;
    const hic = time % 3600 < 260;
    drawLeaning(s, pet, x, floor - (hic ? 4 : 0), lean, Math.sin(time / 1900 + 1.57) > 0 ? 1 : -1);
    for (let i = 0; i < 3 * wild; i++) {
      const rise = (time / 50 + i * 13) % 34;
      const bx = x - 16 + i * 6 + Math.sin(time / 260 + i) * 2;
      s.frame(bx, 52 - rise, 3, 3);
    }
    if (time % 3600 < 900) {
      s.rect(x + 16, 32, 18, 9, false);
      s.text(t().hic, x + 17, 34);
    }
    return true;
  }
  if (isJittery(pet)) {
    // Can't keep still, and sees everything at once.
    const shake = () => (Math.floor(time / 45) % 2 ? 1 : -1);
    const x = 40 + Math.sin(time / 330) * 16;
    drawPet(s, pet, x + shake(), floor - (Math.floor(time / 70) % 3), { mood: 'happy', look: [-1, 1, 0, 1, -1, 0][Math.floor(time / 160) % 6]!, scale: 2 });
    for (let i = 0; i < 3; i++) s.rect(x - 20 + i * 19, 40 - i % 2 * 5 + shake(), 1, 4);
    return true;
  }
  if (!isHungover(pet)) return false;
  const throb = time % 1000 < 180 ? 1 : 0;
  drawPet(s, pet, 40, floor, { scale: 2 });
  for (const [dx, dy] of [[-24, 34], [19, 30]] as const) if (Math.floor(time / 500) % 2 === (dx < 0 ? 0 : 1)) s.sprite(BOLT, 40 + dx, dy + throb);
  return true;
}
