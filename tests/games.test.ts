import { describe, expect, it } from 'vitest';
import { GAMES, isUnlocked } from '../src/games';
import { CatchSession, LANES } from '../src/games/catch';
import { biteTime, FishingSession } from '../src/games/fishing';
import { JumpSession } from '../src/games/jump';
import { leftRight } from '../src/games/left-right';
import { NEAR, RhythmSession } from '../src/games/rhythm';
import { SledgeSession } from '../src/games/sledge';
import { COLUMNS, ROWS, SnakeSession, type Cell } from '../src/games/snake';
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
    // Drawing is slow, and one frame in four shows as much.
    if (ms % 64 === 0) game.draw(screen);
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
  expect([open('egg'), open('baby'), open('child'), open('teen'), open('adult')]).toEqual([0, 4, 9, 12, 12]);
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

// --- Snake ---

/** Looks for the shortest way to the apple that doesn't run into anything. */
function crawl(game: SnakeSession): void {
  const [head, ...tail] = game.body;
  const key = ([x, y]: Cell) => y * COLUMNS + x;
  const ways = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
  const blocked = new Set(tail.map(key));
  const queue: { cell: Cell; first: number | null }[] = [{ cell: head!, first: null }];
  const seen = new Set([key(head!)]);
  let spare: number | null = null;
  for (const { cell, first } of queue) {
    if (key(cell) === key(game.apple)) { spare = first; break; }
    ways.forEach(([dx, dy], way) => {
      const next: Cell = [cell[0] + dx, cell[1] + dy];
      if (next[0] < 0 || next[1] < 0 || next[0] >= COLUMNS || next[1] >= ROWS || blocked.has(key(next)) || seen.has(key(next))) return;
      seen.add(key(next));
      spare ??= way;
      queue.push({ cell: next, first: first ?? way });
    });
  }
  const turn = ((spare ?? game.way) - game.way + 4) % 4;
  if (turn === 1 || turn === 2) game.press('C');
  if (turn === 3) game.press('A');
}

it('the worm grows with every apple, and a careful one wins', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const game = new SnakeSession(ctx(seed));
    let head = '';
    run(game, 300, () => {
      if (String(game.body[0]) === head) return;
      head = String(game.body[0]);
      crawl(game);
    });
    expect(game.score).toBeGreaterThanOrEqual(10);
    expect(game.body.length).toBe(3 + game.score);
    expect(game.result).toEqual({ score: game.score, won: true });
  }
});

it('the worm turns in the order of the presses, even twice between steps', () => {
  const game = new SnakeSession(ctx(1));
  game.apple = [0, 0];
  game.press('C');
  game.press('C');
  game.press('A'); // one too many
  game.press('B'); // does nothing
  run(game, 1.3);
  expect(game.body.slice(0, 2)).toEqual([[3, 7], [4, 7]]);
  expect(game.result).toBeNull();
});

it.each(['A', 'C'] as const)('the worm gets nowhere by only pressing %s', (button) => {
  let most = 0;
  for (let seed = 0; seed < 20; seed++) {
    const game = new SnakeSession(ctx(seed));
    // It may go round and round for as long as someone keeps pressing.
    run(game, 15, () => game.press(button));
    most = Math.max(most, game.score);
  }
  expect(most).toBeLessThan(4);
});

// --- Sledge ---

it('the sledge can make it through every gate', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const game = new SledgeSession(ctx(seed));
    run(game, 90, () => {
      const gate = game.gates.find(({ passed }) => !passed)!;
      const off = gate.x - game.x;
      const way = Math.abs(off) < 2 ? 0 : Math.sign(off);
      if (way !== game.way) game.press(way < 0 ? 'A' : way > 0 ? 'C' : 'B');
    });
    expect(game.score, `seed ${seed}`).toBeGreaterThan(30);
    expect(game.lives).toBe(3);
  }
});

it('the sledge misses gates if nobody steers, or if it only swings about', () => {
  for (const every of [16, 200, 500]) {
    let total = 0;
    for (let seed = 0; seed < 30; seed++) {
      const game = new SledgeSession(ctx(seed));
      let left = 0;
      let turn = 0;
      run(game, 200, () => { if ((left -= 16) <= 0) { left = every; game.press(turn++ % 2 ? 'A' : 'C'); } });
      expect(game.result).not.toBeNull();
      total += game.score;
    }
    expect(total / 30, `every ${every} ms`).toBeLessThan(6);
  }
});

// --- Rhythm ---

it('rhythm is won by keeping time, and lost by pressing everything', () => {
  const inTime = (seed: number, off: number) => {
    const game = new RhythmSession(ctx(seed));
    run(game, 40, () => { const beat = game.beats.find((b) => b.due + off <= game.time); if (beat) game.press((['A', 'B', 'C'] as const)[beat.lane]!); });
    return game;
  };
  for (let seed = 1; seed <= 4; seed++) {
    expect(inTime(seed, 0)).toMatchObject({ lives: 4 });
    expect(inTime(seed, 0).score).toBeGreaterThan(50);
    expect(inTime(seed, NEAR - 40).lives).toBe(4);
    expect(inTime(seed, NEAR + 40).result).toEqual({ score: 0, won: false });
  }
  for (const every of [16, 150, 400]) {
    let total = 0;
    for (let seed = 0; seed < 20; seed++) {
      const game = new RhythmSession(ctx(seed));
      let left = 0;
      run(game, 100, () => { if ((left -= 16) <= 0) { left = every; for (const b of ['A', 'B', 'C'] as const) game.press(b); } });
      total += game.score;
    }
    expect(total / 20).toBeLessThan(3);
  }
});
