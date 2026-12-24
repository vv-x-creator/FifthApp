import './style.css';
import { setUpBirthday } from './app/birthday';
import { setUpAge } from './app/age';
import { App } from './app/app';
import { setUpBackup } from './app/backup';
import { IntroScene } from './app/intro';
import { setUpDraw, setUpWrite } from './family/wall-window';
import { setUpName } from './app/name';
import { newSave, parseSave, readSave, writeSave } from './app/save';
import { setUpShare } from './app/share';
import { Beeper } from './app/sound';
import { WeatherClient } from './weather';
import { Vault, WHEN_LEAVING } from './app/vault';
import { isInstalled, showStartPages } from './app/start';
import { paintLcd } from './display/lcd';
import { HEIGHT, Screen, WIDTH } from './display/screen';
import { Stage } from './display/stage';
import { FamilyClient } from './family/client';
import { setUpFamily } from './family/dialog';
import { Notifier } from './notify/client';
import { setUpNotify } from './notify/dialog';
import type { Button } from './games/types';
import { getLanguage, setLanguage, translatePage } from './i18n';

const PIXEL = 5; // canvas pixels per game pixel, including a hairline gap for the LCD look
const KEYS: Record<string, Button> = {
  ArrowLeft: 'A', a: 'A', 1: 'A',
  ArrowDown: 'B', Enter: 'B', ' ': 'B', b: 'B', 2: 'B',
  ArrowRight: 'C', Escape: 'C', c: 'C', 3: 'C',
};

// ?speed=60 runs a separate test pet at 60 times normal speed (a minute per second).
const requested = Number(new URLSearchParams(location.search).get('speed'));
const speed = requested > 1 ? Math.min(requested, 3600) : 1;
const saveKey = speed > 1 ? 'pet-save-fast' : 'pet-save';

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // Offline support is optional.
  });
}

const store = localStorageOrNothing();
// Without an address the game simply has no family menu. Test pets stay out of it.
const familyUrl: string = import.meta.env.VITE_FAMILY_URL ?? '';
const vault = familyUrl && speed === 1 && globalThis.crypto?.subtle ? new Vault(familyUrl, store, 'pet-backup') : null;
const found = readSave(store, saveKey);
if (found) setLanguage(found.language);
translatePage();
// Test pets skip the pages before the game. The egg's clock starts only after them.
const brought = speed > 1 ? null : await showStartPages(found, vault);
// Read again: the installed app may have played on while a browser page was waiting.
const save = { ...(brought ?? readSave(store, saveKey) ?? newSave(Date.now())), language: getLanguage() };
writeSave(store, saveKey, save); // so that an egg closed within its first minute isn't lost
document.querySelector('main')!.inert = false;
const startedAt = Date.now();
// A fast pet's clock runs ahead of real time, so it resumes from where it stopped.
const base = speed > 1 ? save.pet.lastTick : startedAt;
const now = () => base + (Date.now() - startedAt) * speed;

/** People who ask their phone for less motion get the big moments on the pixel screen only. */
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const beeper = new Beeper();
const app = new App({
  save,
  now,
  persist: (s) => writeSave(store, saveKey, s),
  beep: beeper.play,
  bigMoments: () => !calm.matches,
  openBackup: () => backup.open(),
  openFamily: () => familyWindow?.open(),
  openNotify: () => notifyWindow?.open(),
  openName: () => name.open(),
  openAge: () => age.open(),
  openBirthday: () => birthday.open(),
  openShare: (what) => share.open(what),
  openWrite: (send, purpose) => write.open(send, purpose),
  openDraw: (purpose, send) => draw.open(purpose, send),
});
app.vault = vault;
const backup = setUpBackup(app, vault);
const age = setUpAge(app);
const birthday = setUpBirthday(app);
if (familyUrl && speed === 1) app.family = new FamilyClient(app, familyUrl, store, 'pet-family');
const familyWindow = app.family && setUpFamily(app, app.family);
void app.family?.sync().then(() => app.family?.beat());
setInterval(() => { if (!document.hidden) void app.family?.sync(); }, 5 * 60_000);
setInterval(() => { if (!document.hidden) app.family?.pulse(); }, 2500);
if (familyUrl && speed === 1) app.weather = new WeatherClient(app, familyUrl, store, 'pet-weather');
void app.weather?.update();
setInterval(() => { if (!document.hidden) void app.weather?.update(); }, 60_000);
addEventListener('online', () => { void app.family?.sync(); });
if (familyUrl && speed === 1) app.notifier = new Notifier(app, familyUrl, store, 'pet-notify');
const notifyWindow = app.notifier && setUpNotify(app, app.notifier);
// A copy of the game goes to the server by itself every now and then.
void vault?.update(app.save);
setInterval(() => { if (!document.hidden) void vault?.update(app.save); }, 60_000);
/** Whatever has been told is on the screen now. */
async function clearNotifications(): Promise<void> {
  const worker = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  for (const shown of await worker?.getNotifications?.() ?? []) shown.close();
}
void clearNotifications();
void app.notifier?.update();
setInterval(() => {
  if (!document.hidden) void app.notifier?.update();
}, 20_000);
// Asked the first time the installed app is opened. Phones show their own question only after a tap,
// so this window comes first. Never in a browser, where a no would also hold for the app on Android.
const offerNotifications = () => { if (isInstalled() && app.notifier?.shouldOffer()) notifyWindow?.offer(); };
// What the game is about, for anyone new, before that.
const introduce = () => {
  if (app.save.introduced || app.save.adult === null) return offerNotifications();
  app.go(new IntroScene(app, () => { app.home(); offerNotifications(); }));
};
// Everyone is asked their age once, before anything else.
if (speed > 1) offerNotifications();
else if (app.save.adult === null) age.open(introduce);
else introduce();
const name = setUpName(app);
const share = setUpShare(app);
const write = setUpWrite(app);
const draw = setUpDraw(app);

const canvas = document.querySelector<HTMLCanvasElement>('#screen')!;
const status = document.querySelector<HTMLElement>('#status')!;
canvas.width = WIDTH * PIXEL;
canvas.height = HEIGHT * PIXEL;
const g = canvas.getContext('2d')!;
const screen = new Screen();
const stage = new Stage(document.querySelector('#stage')!, document.querySelector('.shell')!, canvas);

function paint(): void {
  app.draw(screen);
  paintLcd(g, screen, 0, 0, PIXEL);
  stage.draw(calm.matches ? null : app.scene.moment ?? null);
  const { shell } = app.save;
  if (document.body.dataset.shell !== shell) document.body.dataset.shell = shell;
  // The whole toy rocks with a drunk pet, except while the page is busy with something bigger.
  const rocking = app.dizziness > 2 && !app.scene.moment;
  document.body.classList.toggle('rocking', rocking);
  translatePage();
  const text = app.describe();
  if (status.textContent !== text) status.textContent = text;
}

let last = performance.now();
function frame(time: number): void {
  requestAnimationFrame(frame); // first, so that a mistake somewhere can't stop the game for good
  const passed = Math.min(50, Math.max(0, time - last));
  last = time;
  try {
    // Long gaps (a hidden tab) must not fast-forward a minigame; the pet catches up by clock.
    app.tick(passed);
    paint();
    beeper.hum(app.tune);
  } catch (error) {
    console.error(error);
    app.home();
  }
}
requestAnimationFrame(frame);

let askedToPersist = false;
function press(button: Button): void {
  if (!askedToPersist) {
    askedToPersist = true;
    // Asks the browser not to clear the pet when space runs low.
    void navigator.storage?.persist?.().catch(() => {});
  }
  app.press(button);
}

for (const element of document.querySelectorAll<HTMLButtonElement>('button[data-button]')) {
  const button = element.dataset.button as Button;
  element.addEventListener('pointerdown', (event) => {
    if (event.button === 0) press(button);
  });
  // Clicks without a pointer come from assistive technology.
  element.addEventListener('click', (event) => {
    if (event.detail === 0) press(button);
  });
}

// A press can open a window right under the finger. The end of that same tap must not press what's in it.
const onToy = (event: Event) => (event.target as Element).closest?.('button[data-button]') != null;
let beganOnToy = false;
addEventListener('pointerdown', (event) => { beganOnToy = onToy(event); }, true);
// Nor move to a text field there, which would bring up the keyboard.
addEventListener('mousedown', (event) => { if (beganOnToy && !onToy(event)) event.preventDefault(); }, true);
addEventListener('click', (event) => {
  if (!beganOnToy || event.detail === 0 || onToy(event)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);

// Touch screens only allow audio from the end of a tap, not its start.
for (const type of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(type, () => beeper.unlock());

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    beeper.release();
    void vault?.update(app.save, WHEN_LEAVING);
    void app.notifier?.update();
  } else {
    void app.family?.sync().then(() => app.family?.beat());
    void clearNotifications();
  }
});

addEventListener('keydown', (event) => {
  if (document.querySelector('dialog[open]')) return;
  const button = KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key];
  if (!button || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  document.querySelector(`[data-button="${button}"]`)?.classList.add('down');
  press(button);
});
addEventListener('keyup', () => {
  document.querySelectorAll('.down').forEach((element) => element.classList.remove('down'));
});

// Two open tabs share one pet: whoever acted last wins, and the other tab follows.
addEventListener('storage', (event) => {
  if (event.key !== saveKey || app.scene.busy) return;
  const other = parseSave(event.newValue);
  if (other && JSON.stringify(other) !== JSON.stringify(app.save)) app.adopt(other);
});

/** Reading window.localStorage itself can throw when storage is blocked. */
function localStorageOrNothing() {
  try {
    return localStorage;
  } catch {
    return { getItem: () => null, setItem: () => {} };
  }
}
