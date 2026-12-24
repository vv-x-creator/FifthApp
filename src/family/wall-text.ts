import { canDraw } from '../display/font';
import { WALL_LENGTH } from './protocol';

/** What the pixel font has no picture for, but can say in another way. */
const INSTEAD: [RegExp, string][] = [
  [/[😂🤣😆😄😁😃😀😅😝😜🤪]/gu, ' :D '], [/[🙂😊😉☺😇🤗😎]/gu, ' :) '], [/[😢😭🙁☹😞😔]/gu, ' :( '], [/[❤🧡💛💚💙💜🤎🖤🤍💕💖💗💓💞😍🥰😘]/gu, ' <3 '], [/👍/gu, ' OK '],
  [/[’‘´`]/g, "'"], [/[“”„»«]/g, '"'], [/[–—]/g, '-'], [/…/g, '...'], [/;/g, ','], [/&/g, '+'], [/[[{]/g, '('], [/[\]}]/g, ')'], [/\s+/g, ' '],
];

/** The message as the pixel screen can show it. */
export function tidyMessage(text: string): string {
  const plain = INSTEAD.reduce((so, [from, to]) => so.replace(from, to), text.normalize('NFC')).toUpperCase().normalize('NFC');
  const chars = [...plain].map((c) => (canDraw(c) ? c : c.normalize('NFD')[0]!));
  return chars.filter((c) => c === ' ' || canDraw(c)).join('').replace(/ +/g, ' ').trim().slice(0, WALL_LENGTH).trim();
}

/** Breaks a text into lines between words, or within one that's too long. */
export function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (let word of text.split(' ')) {
    if (line && line.length + 1 + word.length <= width) { line += ` ${word}`; continue; }
    if (line) lines.push(line);
    for (; word.length > width; word = word.slice(width)) lines.push(word.slice(0, width));
    line = word;
  }
  return line ? [...lines, line] : lines;
}
