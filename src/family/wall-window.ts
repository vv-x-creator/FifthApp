import type { App } from '../app/app';
import { packArt } from '../art';
import { t } from '../i18n';
import type { Trouble } from './client';
import { themeName } from './contest';
import { ART_SIZE, hasLink, WALL_LENGTH, weekOf } from './protocol';
import { tidyMessage } from './wall-text';

export type Purpose = 'wall' | 'gift' | 'contest' | 'story';
/** Sends what was made. Whatever went wrong is told in the window, which then stays open. */
export type Sender = (what: string) => Promise<Trouble | null>;
const find = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
const explain = (trouble: Trouble) => (trouble === 'slow-down' ? t().ui.wallTooMany : trouble === 'late' ? t().ui.storyLate : t().ui.wallOffline);

/** Wires up the window for writing on the family's wall. */
export function setUpWrite(app: App) {
  const dialog = find<HTMLDialogElement>('write');
  const input = find<HTMLTextAreaElement>('write-text');
  const message = find('write-message');
  const send = find<HTMLButtonElement>('write-send');
  let sender: Sender | null = null;

  const count = () => { find('write-left').textContent = t().charsLeft(Math.max(0, WALL_LENGTH - tidyMessage(input.value).length)); };
  input.addEventListener('input', () => { message.textContent = ''; count(); });
  find('write-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = tidyMessage(input.value);
    if (!text) { message.textContent = t().ui.writeEmpty; return; }
    if (hasLink(text)) { message.textContent = t().ui.writeLink; return; }
    send.disabled = true;
    const trouble = await sender!(text);
    send.disabled = false;
    if (trouble) { message.textContent = explain(trouble); return; }
    input.value = '';
    dialog.close();
  });
  find('write-close').addEventListener('click', () => dialog.close());

  return {
    open(to: Sender, purpose?: 'story') {
      sender = to;
      find('write-title').textContent = purpose ? t().ui.storyTitle : t().ui.writeTitle;
      send.textContent = purpose ? t().ui.storyNext : t().ui.writeSend;
      find('write-why').textContent = purpose ? t().ui.storyPrivacy : t().ui.wallPrivacy;
      message.textContent = '';
      count();
      if (!dialog.open) dialog.showModal();
      input.focus();
      app.beep('confirm');
    },
  };
}

/** Wires up the drawing window: a small sheet of big pixels, drawn on with a finger. */
export function setUpDraw(app: App) {
  const dialog = find<HTMLDialogElement>('draw');
  const canvas = find<HTMLCanvasElement>('draw-sheet');
  const message = find('draw-message');
  const send = find<HTMLButtonElement>('draw-send');
  const [pen, rubber] = [find<HTMLButtonElement>('draw-pen'), find<HTMLButtonElement>('draw-rubber')];
  const cell = canvas.width / ART_SIZE;
  const g = canvas.getContext('2d')!;
  let pixels: boolean[] = Array.from({ length: ART_SIZE * ART_SIZE }, () => false);
  let before: boolean[][] = [];
  let erasing = false;
  let last: [number, number] | null = null;
  let sender: Sender | null = null;

  function paint(): void {
    g.fillStyle = '#c9d4b2';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = '#b9c5a0';
    for (let i = 4; i < ART_SIZE; i += 4) { g.fillRect(i * cell, 0, 1, canvas.height); g.fillRect(0, i * cell, canvas.width, 1); }
    g.fillStyle = '#1c2416';
    pixels.forEach((on, i) => { if (on) g.fillRect((i % ART_SIZE) * cell, Math.floor(i / ART_SIZE) * cell, cell, cell); });
  }
  function dab(x: number, y: number): void {
    const reach = erasing ? 1 : 0;
    for (let j = y - reach; j <= y + reach; j++) for (let i = x - reach; i <= x + reach; i++) {
      if (i >= 0 && j >= 0 && i < ART_SIZE && j < ART_SIZE) pixels[j * ART_SIZE + i] = !erasing;
    }
  }
  const spot = (event: PointerEvent): [number, number] => {
    const box = canvas.getBoundingClientRect();
    return [Math.floor(((event.clientX - box.left) / box.width) * ART_SIZE), Math.floor(((event.clientY - box.top) / box.height) * ART_SIZE)];
  };
  function line([x, y]: [number, number]): void {
    const [fromX, fromY] = last ?? [x, y];
    const steps = Math.max(1, Math.abs(x - fromX), Math.abs(y - fromY));
    for (let i = 0; i <= steps; i++) dab(Math.round(fromX + ((x - fromX) * i) / steps), Math.round(fromY + ((y - fromY) * i) / steps));
    last = [x, y];
    paint();
  }
  const remember = () => { before = [...before.slice(-19), [...pixels]]; message.textContent = ''; };

  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    remember();
    last = null;
    line(spot(event));
  });
  canvas.addEventListener('pointermove', (event) => { if (last && event.isPrimary) line(spot(event)); });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { last = null; });

  const choose = (rub: boolean) => {
    erasing = rub;
    pen.setAttribute('aria-pressed', String(!rub));
    rubber.setAttribute('aria-pressed', String(rub));
  };
  pen.addEventListener('click', () => choose(false));
  rubber.addEventListener('click', () => choose(true));
  find('draw-undo').addEventListener('click', () => { pixels = before.pop() ?? pixels; paint(); });
  const clear = () => { pixels = pixels.map(() => false); paint(); };
  find('draw-clear').addEventListener('click', () => { remember(); clear(); });
  send.addEventListener('click', async () => {
    if (pixels.filter(Boolean).length < 3) { message.textContent = t().ui.drawEmpty; return; }
    send.disabled = true;
    const trouble = await sender!(packArt(pixels));
    send.disabled = false;
    if (trouble) { message.textContent = explain(trouble); return; }
    before = [];
    clear();
    dialog.close();
  });
  find('draw-close').addEventListener('click', () => dialog.close());

  return {
    /** An unfinished drawing is still there the next time. */
    open(purpose: Purpose, to: Sender) {
      sender = to;
      message.textContent = '';
      send.textContent = { wall: t().ui.drawHang, gift: t().ui.drawGive, contest: t().ui.drawEnter, story: t().ui.storySend }[purpose];
      find('draw-title').textContent = purpose === 'contest' ? t().contest.sheet(themeName(weekOf(app.now()))) : t().ui.drawTitle;
      find('draw-why').textContent = { wall: t().ui.wallPrivacy, gift: t().ui.drawPrivacy, contest: t().ui.contestWhy, story: t().ui.storyPrivacy }[purpose];
      choose(false);
      paint();
      if (!dialog.open) dialog.showModal();
      app.beep('confirm');
    },
  };
}
