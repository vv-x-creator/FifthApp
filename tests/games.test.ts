import { describe, expect, it } from 'vitest';
import { GAMES, isUnlocked } from '../src/games';
import { CatchSession, LANES } from '../src/games/catch';
import { biteTime, FishingSession } from '../src/games/fishing';
import { JumpSession } from '../src/games/jump';
import { leftRight } from '../src/games/left-right';
import { MemorySession } from '../src/games/memory';
import { RpsSession } from '../src/games/rps';
import { StopBarSession } from '../src/games/stop-bar';
import type { GameContext, GameSession } from '../src/games/types';
import { Screen } from '../src/display/screen';
import { newEgg, type Pet } from '../src/sim/pet';
import { makeRng } from '../src/sim/rng';

const pet: Pet = { ...newEgg(0, 1), stage: 'teen' };
const ctx = (seed: number): GameContext => ({ rng: makeRng(seed), beep: () => {}, pet });

/** Runs at 60 fps until the game ends or time is up. */
function run(game: GameSession, seconds: number, bot: () => void = () => {}) {
  const screen = new Screen();
  for (let ms = 0; ms < seconds * 1000 && !game.result; ms += 16) {
    bot();
    game.tick(16);
    game.draw(screen);
  }
  return game.result;
}

describe.each(GAMES)('$id', (game) => {
  it.each([1, 2, 3])('ends by itself if left alone (seed %i)', (seed) => {
    expect(run(game.start(ctx(seed)), 120)).not.toBeNull();
  });
});

it('unlocks games as the pet grows', () => {
  const open = (stage: Pet['stage']) => GAMES.filter((g) => isUnlocked(g, stage)).length;
  expect([open('egg'), open('baby'), open('child'), open('teen'), open('adult')]).toEqual([0, 4, 7, 9, 9]);
});

it('left or right takes five guesses and is won by about half of guessers', () => {
  let wins = 0;
  for (let seed = 0; seed < 400; seed++) {
    const game = leftRight.start(ctx(seed));
    if (run(game, 60, () => game.press('A'))!.won) wins++;
  }
  expect(wins).toBeGreaterThan(160);
  expect(wins).toBeLessThan(240);
});

it.each([1, 2, 3, 4, 5])('catch is winnable at one move per 150 ms (seed %i)', (seed) => {
  const game = new CatchSession(ctx(seed));
  let wait = 0;
  run(game, 90, () => {
    if ((wait -= 16) > 0) return;
    const next = game.items[0];
    if (!next) return;
    const target = next.kind !== 'poop' ? next.lane : next.lane === game.lane ? (game.lane + 1) % LANES : game.lane;
    if (target !== game.lane) {
      game.press(target < game.lane ? 'A' : 'C');
      wait = 150;
    }
  });
  expect(game.score).toBeGreaterThanOrEqual(10);
});

it('catch only costs a life for eating poop or dropping food', () => {
  const livesAfter = (kind: 'meal' | 'poop', lane: number) => {
    const game = new CatchSession(ctx(1));
    game.items = [{ kind, lane, y: 61.99 }];
    game.tick(16);
    return game.lives;
  };
  expect(livesAfter('meal', 2)).toBe(3);
  expect(livesAfter('meal', 0)).toBe(2);
  expect(livesAfter('poop', 2)).toBe(2);
  expect(livesAfter('poop', 0)).toBe(3);
});

it.each([1, 2, 3, 4, 5])('jump always leaves a way through, even at top speed (seed %i)', (seed) => {
  const game = new JumpSession(ctx(seed));
  run(game, 60, () => {
    const next = game.obstacles.find((x) => x > 14);
    if (next !== undefined && next - 22 < game.speed * 0.16) game.press();
  });
  expect(game.result).toBeNull();
  expect(game.score).toBeGreaterThan(30);
});

it('memory grows by one each round and ends on a mistake', () => {
  const game = new MemorySession(ctx(1));
  for (let round = 1; round <= 6; round++) {
    run(game, 0.016);
    while (game.phase === 'show') game.tick(16);
    expect(game.sequence).toHaveLength(round);
    for (const button of [...game.sequence]) game.press(button);
  }
  while (game.phase === 'show') game.tick(16);
  game.press(game.sequence[0] === 'A' ? 'B' : 'A');
  expect(game.result).toEqual({ score: 6, won: true });
});

it('rock paper scissors follows the real rules', () => {
  const beats: Record<string, number> = { A: 2, B: 0, C: 1 }; // rock beats scissors, paper beats rock, scissors beat paper
  for (const button of ['A', 'B', 'C'] as const) {
    for (let seed = 0; seed < 30; seed++) {
      const game = new RpsSession(ctx(seed));
      game.press(button);
      const { you, pet: theirs } = game.shown!;
      expect([game.mine, game.theirs]).toEqual(theirs === you ? [0, 0] : theirs === beats[button] ? [1, 0] : [0, 1]);
    }
  }
});

it('rock paper scissors is won by about half of guessers', () => {
  let wins = 0;
  for (let seed = 0; seed < 400; seed++) {
    const game = new RpsSession(ctx(seed));
    if (run(game, 200, () => game.press('A'))!.won) wins++;
  }
  expect(wins).toBeGreaterThan(160);
  expect(wins).toBeLessThan(240);
});

it.each([1, 2, 3])('stop the bar rewards good timing and punishes mashing (seed %i)', (seed) => {
  const careful = new StopBarSession(ctx(seed));
  run(careful, 60, () => {
    const { start, width } = careful.zone;
    if (Math.abs(careful.marker - start - width / 2) < 3) careful.press();
  });
  expect(careful.score).toBeGreaterThan(15);
  expect(careful.lives).toBe(3);

  const masher = new StopBarSession(ctx(seed));
  expect(run(masher, 60, () => masher.press())).toEqual({ score: 0, won: false });
});

describe.each(GAMES.filter((g) => g.streak))('endless $id', ({ streak }) => {
  it('ends by itself if left alone', () => {
    expect(run(streak!.start(ctx(1)), 60)).toEqual({ score: 0, won: false });
  });

  it('goes on until the first loss, about one more round for every win', () => {
    const scores = Array.from({ length: 300 }, (_, seed) => {
      const game = streak!.start(ctx(seed));
      return run(game, 600, () => game.press('A'))!.score;
    });
    const average = scores.reduce((sum, n) => sum + n, 0) / scores.length;
    expect(average).toBeGreaterThan(0.7);
    expect(average).toBeLessThan(1.3);
    expect(Math.max(...scores)).toBeGreaterThan(5);
  });
});

/** Watches the float, and pulls this long after it goes under. */
function fish(seed: number, reaction: number, seconds = 400): FishingSession {
  const game = new FishingSession(ctx(seed));
  let since = 0;
  run(game, seconds, () => {
    since = game.phase === 'bite' ? since + 16 : 0;
    if (since >= reaction) game.press();
  });
  return game;
}

it('fishing rewards patience, and gets harder until the quickest miss', () => {
  for (let seed = 1; seed <= 5; seed++) {
    expect(fish(seed, 400).score).toBeGreaterThanOrEqual(8);
    const quick = fish(seed, 300);
    expect(quick.result).toMatchObject({ won: true });
    expect(quick.score).toBeLessThan(30);
  }
  expect(biteTime(0)).toBeGreaterThan(900);
  expect(biteTime(99)).toBe(260);
});

it('fishing cannot be won by hammering the button', () => {
  for (const every of [16, 100, 250, 400]) {
    let caught = 0;
    for (let seed = 0; seed < 30; seed++) {
      const game = new FishingSession(ctx(seed));
      let wait = 0;
      run(game, 200, () => { if ((wait -= 16) <= 0) { game.press(); wait = every; } });
      caught += game.score;
    }
    expect(caught / 30, `every ${every} ms`).toBeLessThan(3);
  }
});
