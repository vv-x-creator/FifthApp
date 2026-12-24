import { noise } from '../display/moments';
import { drawPet, moodOf } from '../display/pet-view';
import { WIDTH, type Screen, type Sprite } from '../display/screen';
import { BALLOON, BAT, BUBBLE, BUTTERFLY, CANDLE, CUP, EASTER_EGG, GIFT_SPRITES, HEART, LANTERN_PUMPKIN, MEAL, NOTE, POOP, SKULL, SLEDGE, SNACK_BALL, SNOWFLAKE, TREE, ZED } from '../display/sprites';
import type { Pet } from '../sim/pet';
import { drawToy } from './adult-life';
import { drawTrick } from '../display/tricks';
import { knownTricks } from '../tricks';
import { drawHobby } from './hobbies';
import { drawParty } from './party';
import type { SeasonId } from './seasons';

/** Something the pet does by itself between walks. The needy ones hint at what it wants. */
export type Antic = 'dance' | 'chase' | 'spin' | 'hungry' | 'bored' | 'yawn' | 'flies' | 'look' | 'coffee' | 'toy' | 'hobby' | 'trick';

const WALK_MS = 9000;
export const ANTIC_MS = 3500;

/** Where the home screen is in its rhythm of walks and antics. */
export function rhythm(time: number): { walked: number; round: number; since: number | null } {
  const round = Math.floor(time / (WALK_MS + ANTIC_MS));
  const phase = time % (WALK_MS + ANTIC_MS);
  return { walked: round * WALK_MS + Math.min(phase, WALK_MS), round, since: phase < WALK_MS ? null : phase - WALK_MS };
}

/** Needs come first, one after another. A content pet just enjoys itself. */
export function pickAntic(pet: Pet, round: number, morning: 'monday' | 'coffee' | null = null): Antic {
  const needs: Antic[] = [];
  if (pet.hunger < 25) needs.push('hungry');
  if (pet.happy < 25) needs.push('bored');
  if (pet.energy < 25) needs.push('yawn');
  if (pet.hygiene < 25) needs.push('flies');
  const joys: Antic[] = pet.happy > 60 ? ['dance', 'chase', 'spin'] : ['look', 'chase'];
  if (pet.hobby) joys.splice(1, 0, 'hobby');
  if (knownTricks(pet).length) joys.splice(2, 0, 'trick');
  if (pet.toy) joys.push('toy');
  if (morning) joys.unshift('coffee');
  const wishes: Antic[] = needs.length ? needs : morning === 'monday' ? ['coffee', 'yawn'] : joys;
  return wishes[round % wishes.length]!;
}

function think(s: Screen, x: number, thought: Sprite, since: number): void {
  if (since < 300) return;
  s.set(x + 12, 47);
  if (since < 600) return;
  s.rect(x + 13, 43, 2, 2);
  if (since < 900) return;
  s.sprite(BUBBLE, x + 13, 28);
  s.sprite(thought, x + 17, 31);
}

/** An animal's everyday life: pacing, antics, sleeping, and what it leaves behind. */
export function drawLife(s: Screen, pet: Pet, time: number, floor: number, winter: boolean, morning: 'monday' | 'coffee' | null = null): void {
  for (let i = 0; i < pet.poops; i++) s.sprite(POOP, 85 - (i % 2) * 12, floor - 8 - Math.floor(i / 2) * 9);
  const beat = Math.floor(time / 500);
  const asleep = pet.sleep !== 'awake';
  if (drawParty(s, pet, time, floor)) return;
  // Paces back and forth, keeping clear of the poop on the right.
  const path = 36;
  const { walked, round, since } = rhythm(time);
  const step = Math.floor(walked / (pet.sick ? 1000 : 500)) % (path * 2);
  const fussing = !asleep && pet.tantrum > 0;
  const stomp = Math.floor(time / 160) % 2 ? 3 : 0;
  const x = asleep || fussing ? 34 : 18 + (step < path ? step : path * 2 - step);
  if (since !== null && !asleep && !fussing && !pet.sick) {
    return drawAntic(s, pet, pickAntic(pet, round, morning), x, floor, since, winter, round);
  }
  drawPet(s, pet, x, floor - (asleep ? 0 : fussing ? stomp : beat % 2), { ...(morning === 'monday' && !asleep && !pet.sick && { mood: 'sad' }), look: asleep || fussing ? 0 : step < path ? 1 : -1, scale: 2 });
  if (asleep) {
    s.sprite(ZED, 54, 48 - (beat % 2));
    if (beat % 4 > 1) s.sprite(ZED, 63, 38);
  } else if (pet.sick) {
    s.sprite(SKULL, x + 14, 38 + (beat % 2));
  } else if (pet.happy > 90 && beat % 6 < 2) {
    s.sprite(HEART, x + 14, 40);
  }
}

export function drawAntic(s: Screen, pet: Pet, antic: Antic, x: number, floor: number, since: number, winter: boolean, round = 0): void {
  const beat = Math.floor(since / 250);
  switch (antic) {
    case 'dance': {
      const side = beat % 4 < 2 ? 1 : -1;
      drawPet(s, pet, x + side * 3, floor - (beat % 2) * 3, { mood: 'happy', look: side, scale: 2 });
      for (let i = 0; i < 2; i++) s.sprite(NOTE, x + (i ? 15 : -20) + Math.sin(since / 200 + i) * 2, 46 - ((since / 60 + i * 11) % 22));
      return;
    }
    case 'chase': {
      // Something flutters by, and the pet jumps for it.
      const across = since / ANTIC_MS;
      const fx = WIDTH + 4 - across * (WIDTH + 12);
      const fy = 34 + Math.sin(since / 260) * 7;
      const near = Math.abs(fx - x) < 16;
      drawPet(s, pet, x, floor - (near ? Math.abs(Math.sin(since / 130)) * 6 : 0), { mood: near ? 'eating' : 'happy', look: Math.sign(Math.round((fx - x) / 10)), scale: 2 });
      s.sprite(winter ? SNOWFLAKE : BUTTERFLY[beat % 2]!, fx, fy);
      return;
    }
    case 'spin':
      drawPet(s, pet, x, floor - Math.abs(Math.sin(since / 160)) * 4, { mood: 'happy', look: [-1, 0, 1, 0][Math.floor(since / 110) % 4]!, scale: 2 });
      return;
    case 'yawn':
      drawPet(s, pet, x, floor, { mood: since > 700 && since < 2300 ? 'eating' : 'asleep', scale: 2 });
      return;
    case 'flies':
      drawPet(s, pet, x, floor, { mood: 'sad', look: beat % 4 < 2 ? -1 : 1, scale: 2 });
      for (let i = 0; i < 3; i++) {
        const angle = since / (170 + i * 40) + i * 2;
        s.rect(x + Math.cos(angle) * (17 + i * 2), 52 + Math.sin(angle * 1.7) * 9, 2, 1);
      }
      return;
    case 'coffee':
      drawPet(s, pet, x, floor, { mood: 'neutral', look: 1, scale: 2 });
      return think(s, x, CUP, since);
    case 'toy':
      return drawToy(s, pet, x, floor, since);
    case 'hobby':
      // Room for what it needs, wherever its walk ended.
      return drawHobby(s, pet, pet.hobby!, pet.skill, Math.min(x, 44), floor, since);
    case 'trick': {
      const tricks = knownTricks(pet);
      return drawTrick(s, pet, tricks[round % tricks.length]!, x, floor, since);
    }
    case 'hungry':
    case 'bored':
      drawPet(s, pet, x, floor, { mood: 'sad', look: 1, scale: 2 });
      return think(s, x, antic === 'hungry' ? MEAL : SNACK_BALL, since);
    case 'look':
      drawPet(s, pet, x, floor, { mood: moodOf(pet), look: [0, -1, -1, 0, 1, 1][Math.floor(since / 500) % 6]!, scale: 2 });
  }
}

/** A feast shows at home too. What stands on the floor needs the left-hand corner to itself. */
export function drawFeast(s: Screen, feast: SeasonId, time: number, floor: number, corner: boolean): void {
  const float = (sprite: Sprite, n: number, fast: number) => {
    for (let i = 0; i < n; i++) s.sprite(sprite, 6 + i * (80 / n) + Math.sin(time / 900 + i * 2) * 4, floor - 12 - ((time / fast + i * 23) % (floor - 30)));
  };
  const beat = Math.floor(time / 400) % 2;
  switch (feast) {
    case 'valentine': return float(HEART, 5, 90);
    case 'vappu': return float(BALLOON, 3, 110);
    case 'halloween':
      for (let i = 0; i < 2; i++) s.sprite(BAT[(beat + i) % 2]!, ((time / (30 + i * 11) + i * 60) % 116) - 12, 20 + i * 11 + Math.sin(time / 300 + i) * 3);
      if (corner) s.sprite(LANTERN_PUMPKIN, 2, floor - LANTERN_PUMPKIN.length);
      return;
    case 'mothers': case 'fathers':
      if (corner) for (let i = 0; i < 2; i++) s.sprite(GIFT_SPRITES.flower, 2 + i * 10, floor - GIFT_SPRITES.flower.length);
      return;
    case 'shrove':
      if (corner) s.sprite(SLEDGE, 2, floor - SLEDGE.length);
      return;
    case 'easter':
      if (corner) for (let i = 0; i < 2; i++) s.sprite(EASTER_EGG, 3 + i * 9, floor - EASTER_EGG.length);
      return;
    case 'independence':
      if (corner) for (let i = 0; i < 2; i++) { s.sprite(CANDLE, 3 + i * 9, floor - CANDLE.length); if ((beat + i) % 2) s.set(5 + i * 9, floor - CANDLE.length - 1); }
  }
}

/** Snow, and a tree while nothing else needs its corner. */
export function drawWinter(s: Screen, time: number, floor: number, tree: boolean, snowing = true): void {
  if (snowing) for (let i = 0; i < 18; i++) {
    const y = 17 + ((time / (45 + (i % 4) * 14) + noise(i) * 62) % (floor - 18));
    s.set(noise(i + 40) * WIDTH + Math.sin(time / 700 + i) * 3, y);
  }
  for (let x = 0; x < WIDTH; x++) if (noise(x >> 2) > 0.4) s.set(x, floor - 1);
  if (!tree) return;
  const left = WIDTH - TREE[0]!.length - 2;
  const top = floor - TREE.length;
  s.sprite(TREE, left, top);
  // The lights take turns.
  [[7, 6], [5, 10], [10, 11], [7, 15], [3, 18], [11, 19]].forEach(([x, y], i) => {
    if ((Math.floor(time / 600) + i) % 2) s.rect(left + x!, top + y!, 2, 2);
  });
}
