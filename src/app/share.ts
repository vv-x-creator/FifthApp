import { paintLcd } from '../display/lcd';
import { Screen, WIDTH } from '../display/screen';
import { t } from '../i18n';
import type { App } from './app';
import type { Photo } from '../photo';
import { drawYearCard, yearStory } from './year';
import type { YearReview } from './year-log';
import { drawPhotoCard, photoStory } from './photos';
import { bookStory, drawBook, type StoryBook } from '../family/story-book';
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
  let chosen: Photo | YearReview | StoryBook | null = null;
  const isBook = (what: typeof chosen): what is StoryBook => what !== null && 'writers' in what;
  const story = () => (!chosen ? shareText(app.save) : isBook(chosen) ? bookStory(chosen) : 'raised' in chosen ? yearStory(chosen) : photoStory(chosen));

  /** All the pages of a story on one sheet, three in a row. */
  function renderBook(book: StoryBook): HTMLCanvasElement {
    const screens = drawBook(book);
    const [pixel, gap, side] = [5, 24, 60];
    const page = WIDTH * pixel;
    const rows = Math.ceil(screens.length / 3);
    const canvas = document.createElement('canvas');
    canvas.width = side * 2 + page * 3 + gap * 2;
    canvas.height = side + rows * (page + gap) + 130;
    const g = canvas.getContext('2d')!;
    g.fillStyle = getComputedStyle(document.body).getPropertyValue('--main').trim();
    g.fillRect(0, 0, canvas.width, canvas.height);
    screens.forEach((screen, i) => {
      const [x, y] = [side + (i % 3) * (page + gap), side + Math.floor(i / 3) * (page + gap)];
      g.fillStyle = '#fbe9b7';
      g.beginPath();
      g.roundRect(x - 10, y - 10, page + 20, page + 20, 16);
      g.fill();
      paintLcd(g, screen, x, y, pixel);
    });
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    const width = canvas.width - side * 2;
    g.font = '800 46px system-ui, sans-serif';
    g.fillText(book.writers.join(', '), canvas.width / 2, canvas.height - 84, width);
    g.font = '600 32px system-ui, sans-serif';
    g.fillText(`${document.title} · ${(location.host + location.pathname).replace(/\/$/, '')}`, canvas.width / 2, canvas.height - 34, width);
    return canvas;
  }

  function render(): HTMLCanvasElement {
    if (isBook(chosen)) return renderBook(chosen);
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
    open(what: Photo | YearReview | StoryBook | null = null) {
      chosen = what;
      const book = isBook(what);
      find('share-title').textContent = book ? t().ui.bookTitle : t().ui.shareTitle;
      find('share-why').textContent = book ? t().ui.bookWhy : '';
      message.textContent = '';
      send.hidden = true;
      dialog.showModal();
      // The picture must be ready before the tap on Share: browsers reject a late share request.
      render().toBlob((blob) => {
        if (!blob || !dialog.open) return;
        file = new File([blob], book ? t().ui.bookFile : t().ui.shareFile, { type: 'image/png' });
        save.download = file.name;
        picture.src = save.href = URL.createObjectURL(blob);
        picture.alt = chosen ? story() : `${story()} ${t().shareText.alt}`;
        send.hidden = !navigator.canShare?.({ files: [file] });
      }, 'image/png');
    },
  };
}
