import { paintLcd } from '../display/lcd';
import { Screen, WIDTH } from '../display/screen';
import { t } from '../i18n';
import type { App } from './app';
import type { Photo } from '../photo';
import { drawYearCard, yearStory } from './year';
import type { YearReview } from './year-log';
import { drawPhotoCard, photoStory } from './photos';
import { drawShareCard, shareText } from './share-card';

const SIZE = 1080;
const PIXEL = 9;

/** Wires up the share window in index.html. Nothing leaves the device until the player picks where to send it. */
export function setUpShare(app: App) {
  const find = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
  const dialog = find<HTMLDialogElement>('share');
  const picture = find<HTMLImageElement>('share-picture');
  const send = find<HTMLButtonElement>('share-send');
  const save = find<HTMLAnchorElement>('share-save');
  const message = find('share-message');
  const link = location.origin + location.pathname;
  let file: File | null = null;
  /** A photo from the album, a whole year, or null for the pet as it is now. */
  let chosen: Photo | YearReview | null = null;
  const story = () => (!chosen ? shareText(app.save) : 'raised' in chosen ? yearStory(chosen) : photoStory(chosen));

  function render(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const g = canvas.getContext('2d')!;
    const color = (name: string) => getComputedStyle(document.body).getPropertyValue(name).trim();
    const lcd = WIDTH * PIXEL;
    const left = (SIZE - lcd) / 2;
    const top = 48;
    g.fillStyle = color('--main');
    g.fillRect(0, 0, SIZE, SIZE);
    g.fillStyle = '#fbe9b7';
    g.beginPath();
    g.roundRect(left - 30, top - 30, lcd + 60, lcd + 60, 48);
    g.fill();
    const screen = new Screen();
    if (!chosen) drawShareCard(screen, app.save);
    else if ('raised' in chosen) drawYearCard(screen, chosen);
    else drawPhotoCard(screen, chosen);
    paintLcd(g, screen, left, top, PIXEL);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.font = '800 46px system-ui, sans-serif';
    g.fillText(document.title.toUpperCase(), SIZE / 2, SIZE - 62);
    g.font = '600 32px system-ui, sans-serif';
    g.fillText((location.host + location.pathname).replace(/\/$/, ''), SIZE / 2, SIZE - 20, SIZE - 80);
    return canvas;
  }

  send.addEventListener('click', async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], text: `${story()} ${link}` });
      dialog.close();
    } catch (error) {
      // Closing the share sheet without choosing anything is not a problem.
      if ((error as Error).name !== 'AbortError') message.textContent = t().ui.shareFailed;
    }
  });
  find('share-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    URL.revokeObjectURL(picture.src);
    picture.removeAttribute('src');
    file = null;
  });

  return {
    open(what: Photo | YearReview | null = null) {
      chosen = what;
      message.textContent = '';
      send.hidden = true;
      dialog.showModal();
      // The picture must be ready before the tap on Share: browsers reject a late share request.
      render().toBlob((blob) => {
        if (!blob || !dialog.open) return;
        file = new File([blob], t().ui.shareFile, { type: 'image/png' });
        save.download = file.name;
        picture.src = save.href = URL.createObjectURL(blob);
        picture.alt = chosen ? story() : `${story()} ${t().shareText.alt}`;
        send.hidden = !navigator.canShare?.({ files: [file] });
      }, 'image/png');
    },
  };
}
