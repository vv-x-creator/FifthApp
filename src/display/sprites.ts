import type { Sprite } from './screen';

export interface Body {
  sprite: Sprite;
  /** Left eye position, distance to the right eye, and mouth row. */
  eyeX: number;
  eyeY: number;
  gap: number;
  /** Where a hat's lowest row goes: usually the top of the head, between any ears. */
  hatY: number;
}

export const BODIES = {
  baby: {
    eyeX: 3, eyeY: 3, gap: 3, hatY: 1,
    sprite: [
      '...####...',
      '..#oooo#..',
      '.#oooooo#.',
      '#oooooooo#',
      '#oooooooo#',
      '#oooooooo#',
      '#oooooooo#',
      '.#oooooo#.',
      '..######..',
    ],
  },
  child: {
    eyeX: 4, eyeY: 5, gap: 5, hatY: 3,
    sprite: [
      '..##......##..',
      '.#oo#....#oo#.',
      '.#ooo####ooo#.',
      '.#oooooooooo#.',
      '#oooooooooooo#',
      '#oooooooooooo#',
      '#oooooooooooo#',
      '#oooooooooooo#',
      '#oooooooooooo#',
      '#oooooooooooo#',
      '.#oooooooooo#.',
      '..##########..',
      '...##....##...',
    ],
  },
  teen: {
    eyeX: 5, eyeY: 6, gap: 3, hatY: 4,
    sprite: [
      '......###.....',
      '......#.#.....',
      '......#.......',
      '....######....',
      '...#oooooo#...',
      '..#oooooooo#..',
      '..#oooooooo#..',
      '..#oooooooo#..',
      '..#oooooooo#..',
      '..#oooooooo#..',
      '...##oooo##...',
      '.####oooo####.',
      '.#.#oooooo#.#.',
      '...#oooooo#...',
      '...########...',
      '..###....###..',
    ],
  },
  wild: {
    eyeX: 5, eyeY: 6, gap: 3, hatY: 3,
    sprite: [
      '..#..#..#..#..',
      '..##.##.##.#..',
      '..##########..',
      '...########...',
      '..#oooooooo#..',
      '..#oooooooo#..',
      '..#oooooooo#..',
      '..#oooooooo#..',
      '..#oooooooo#..',
      '..#oooooooo#..',
      '#..##oooo##..#',
      '.###oooooo###.',
      '...#oooooo#...',
      '...#oooooo#...',
      '...########...',
      '..###....###..',
    ],
  },
  gloomy: {
    eyeX: 5, eyeY: 7, gap: 3, hatY: 3,
    sprite: [
      '..............',
      '.....####.....',
      '...########...',
      '..##########..',
      '..###oooo###..',
      '.###oooooo###.',
      '.##oooooooo##.',
      '.##oooooooo##.',
      '.##oooooooo##.',
      '.##oooooooo##.',
      '.##oooooooo##.',
      '.#.#oooooo#.#.',
      '...#oooooo#...',
      '..#oooooooo#..',
      '..##########..',
      '..###....###..',
    ],
  },
  rebel: {
    eyeX: 5, eyeY: 7, gap: 5, hatY: 4,
    sprite: [
      '.......##.......',
      '.....##.###.....',
      '.....######.....',
      '......####......',
      '...##########...',
      '..#oooooooooo#..',
      '.#oooooooooooo#.',
      '.#oooooooooooo#.',
      '##oooooooooooo##',
      '##oooooooooooo##',
      '.#oooooooooooo#.',
      '..#oooooooooo#..',
      '.##############.',
      '.#.##########.#.',
      '....########....',
      '..####....####..',
    ],
  },
  good: {
    eyeX: 5, eyeY: 7, gap: 5, hatY: 5,
    sprite: [
      '...##......##...',
      '..#oo#....#oo#..',
      '..#oo#....#oo#..',
      '..#oo#....#oo#..',
      '..#ooo####ooo#..',
      '.#oooooooooooo#.',
      '#oooooooooooooo#',
      '#oooooooooooooo#',
      '#oooooooooooooo#',
      '#oooooooooooooo#',
      '.#oooooooooooo#.',
      '..##oooooooo##..',
      '.###oooooooo###.',
      '...#oooooooo#...',
      '...##########...',
      '..####....####..',
    ],
  },
  ok: {
    eyeX: 5, eyeY: 5, gap: 5, hatY: 3,
    sprite: [
      '......#..#......',
      '.......##.......',
      '....########....',
      '..##oooooooo##..',
      '.#oooooooooooo#.',
      '.#oooooooooooo#.',
      '#oooooooooooooo#',
      '#oooooooooooooo#',
      '#oooooooooooooo#',
      '#oooooooooooooo#',
      '#oooooooooooooo#',
      '.#oooooooooooo#.',
      '.#oooooooooooo#.',
      '..##oooooooo##..',
      '....########....',
      '...###....###...',
    ],
  },
  bad: {
    eyeX: 5, eyeY: 6, gap: 5, hatY: 2,
    sprite: [
      '.#....#..#....#.',
      '.##..##..##..##.',
      '.#o##oo##oo##o#.',
      '.#oooooooooooo#.',
      '.#oooooooooooo#.',
      '.#oooooooooooo#.',
      '.#oooooooooooo#.',
      '.#oooooooooooo#.',
      '.#oooooooooooo#.',
      '.#oooooooooooo#.',
      '##oooooooooooo##',
      '#oooooooooooooo#',
      '#oooooooooooooo#',
      '#oo##ooo##ooo#o#',
      '.##..###..###.#.',
    ],
  },
  sporty: {
    eyeX: 5, eyeY: 7, gap: 5, hatY: 2,
    sprite: [
      '.....######.....',
      '...##oooooo##...',
      '..#oooooooooo#..',
      '.#oooooooooooo#.',
      '.##############.',
      '.################',
      '.#oooooooooooo##.',
      '.#oooooooooooo#.#',
      '.#oooooooooooo#..',
      '.#oooooooooooo#..',
      '.#oooooooooooo#..',
      '..#oooooooooo#...',
      '.####oooooo####..',
      '.#..#oooooo#..#..',
      '....########.....',
      '...###....###....',
    ],
  },
  round: {
    eyeX: 6, eyeY: 5, gap: 5, hatY: 1,
    sprite: [
      '......######......',
      '...###oooooo###...',
      '..#oooooooooooo#..',
      '.#oooooooooooooo#.',
      '.#oooooooooooooo#.',
      '#oooooooooooooooo#',
      '#oooooooooooooooo#',
      '#oooooooooooooooo#',
      '#oooooooooooooooo#',
      '#oooooooooooooooo#',
      '#oooooooooooooooo#',
      '.#oooooooooooooo#.',
      '..###oooooooo###..',
      '.#...########...#.',
      '.###..........###.',
    ],
  },
} satisfies Record<string, Body>;

export const EGG: Sprite = [
  '.....####.....',
  '...##oooo##...',
  '..#oooooooo#..',
  '..#oo##oooo#..',
  '.#ooo##ooooo#.',
  '.#oooooooooo#.',
  '#oooooooo##oo#',
  '#oooooooo##oo#',
  '#oo#ooooooooo#',
  '#oooooooooooo#',
  '#ooooo##ooooo#',
  '.#oooo##oooo#.',
  '..#oooooooo#..',
  '...##oooo##...',
  '.....####.....',
];

export const GRAVE: Sprite = [
  '....######....',
  '..##oooooo##..',
  '.#oooo##oooo#.',
  '.#oooo##oooo#.',
  '.#oo######oo#.',
  '.#oo######oo#.',
  '.#oooo##oooo#.',
  '.#oooo##oooo#.',
  '.#oooo##oooo#.',
  '.#oooooooooo#.',
  '.#oooooooooo#.',
  '##############',
];

export const POOP: Sprite = [
  '....#.....',
  '....##....',
  '...#oo#...',
  '..######..',
  '.#oooooo#.',
  '.########.',
  '#oooooooo#',
  '##########',
];

export const MEAL: Sprite = [
  '..####..',
  '.######.',
  '########',
  '#oooooo#',
  '########',
  '.#oooo#.',
  '..####..',
];

export const SNACK: Sprite = [
  '.#....#.',
  '########',
  '.#o##o#.',
  '.######.',
  '.#o##o#.',
  '########',
  '.#....#.',
];

export const SKULL: Sprite = [
  '.#####.',
  '#######',
  '#oo#oo#',
  '#oo#oo#',
  '###o###',
  '.#####.',
  '.#o#o#.',
];

export const ZED: Sprite = ['#####', '...#.', '..#..', '.#...', '#####'];
export const HEART: Sprite = ['.#.#.', '#####', '#####', '.###.', '..#..'];
export const SUITCASE: Sprite = ['...###...', '...#.#...', '#########', '#ooooooo#', '#ooooooo#', '#ooooooo#', '#ooooooo#', '#########', '.#.....#.'];
export const SUN: Sprite = ['......#......', '..#.......#..', '....#####....', '...#ooooo#...', '..#ooooooo#..', '..#ooooooo#..', '#.#ooooooo#.#', '..#ooooooo#..', '..#ooooooo#..', '...#ooooo#...', '....#####....', '..#.......#..', '......#......'];
export const PALM: Sprite = [
  '....##..##....', '..##o####o##..', '.#oooo##oooo#.', '#oo###oo###oo#', '###.#oooo#.###', '#..#oo##oo#..#', '...#o#o##o#...', '...##.#o###...', '......#o#.....',
  '......#o#.....', '.....#oo#.....', '.....#o#......', '.....#o#......', '.....#oo#.....', '....#ooo#.....', '....#####.....',
];
export const HATS = {
  santa: ['...####.....', '..######.##.', '.########oo#', '.########oo#', '.##########.', '############', '#oooooooooo#', '############'],
  bow: ['##......##', '#o##..##o#', '#oo####oo#', '#oo####oo#', '#o##..##o#', '##......##'],
  tophat: ['..########..', '..########..', '..########..', '..########..', '..#oooooo#..', '..########..', '############'],
  crown: ['#...##...#', '##.####.##', '##########', '#o##oo##o#', '##########'],
} satisfies Record<string, Sprite>;
export const GIFT_SPRITES = {
  flower: ['..#.#.#..', '.#o###o#.', '..#####..', '.#o###o#.', '..#.#.#..', '....#....', '.##.#.##.', '..#####..', '....#....'],
  cake: ['....#....', '....#....', '..#####..', '.#ooooo#.', '#########', '#o#o#o#o#', '#ooooooo#', '#ooooooo#', '#########'],
  ball: ['..#####..', '.#o#ooo#.', '#oo#oooo#', '#ooo#ooo#', '#oooo####', '####oooo#', '#ooo#ooo#', '.#ooo#o#.', '..#####..'],
} satisfies Record<string, Sprite>;
export const CROWN: Sprite = ['#...#...#', '##.###.##', '#########', '#########'];
export const CACTUS: Sprite = ['..#..', '#.#..', '#.#.#', '#.#.#', '###.#', '..###', '..#..', '..#..', '..#..'];

export const ICONS = {
  feed: ['#.#.#..##.', '#.#.#.###.', '#.#.#.###.', '#####.###.', '.###..###.', '..#...##..', '..#...#...', '..#...#...', '..#...#...', '..#...#...'],
  play: ['..........', '....##....', '....##....', '....##....', '....##....', '....##....', '.########.', '#oooooooo#', '#oooooooo#', '##########'],
  clean: ['.......##.', '......##..', '.....##...', '....##....', '..####....', '.######...', '.######...', '#.#.#.#...', '#.#.#.#...', '#.#.#.#...'],
  sleep: ['...###....', '..##......', '.##...###.', '.##.....#.', '##.....#..', '##....###.', '.##.......', '.###....#.', '..######..', '....###...'],
  medicine: ['...####...', '...####...', '...####...', '##########', '##########', '##########', '##########', '...####...', '...####...', '...####...'],
  stats: ['.......##.', '.......##.', '.......##.', '....##.##.', '....##.##.', '....##.##.', '.##.##.##.', '.##.##.##.', '.##.##.##.', '.##.##.##.'],
  scold: ['.########.', '#oooooooo#', '#ooo##ooo#', '#ooo##ooo#', '#oooooooo#', '#ooo##ooo#', '#oooooooo#', '.####.###.', '....##....', '...#......'],
  more: ['##########', '#oooooooo#', '#o##oooo##', '#oooooooo#', '#o######o#', '#oooooooo#', '#o######o#', '#oooooooo#', '#o####ooo#', '##########'],
  attention: ['...####...', '..######..', '..######..', '...####...', '...####...', '....##....', '....##....', '..........', '....##....', '....##....'],
} satisfies Record<string, Sprite>;

/** Rock, paper and scissors. */
export const HANDS: readonly Sprite[] = [
  [
    '..............', '..............', '....######....', '...#oo#oo##...', '..#oo#oo#oo#..', '..#oo#oo#oo##.', '.##oooooooo#o#',
    '#oo#######oo#.', '#ooooooooo#o#.', '.##ooooooooo#.', '...#ooooooo#..', '....#######...', '..............', '..............',
  ],
  [
    '....#..#......', '...#o##o##....', '...#o##o#o#...', '...#o##o#o##..', '...#o##o#o#o#.', '...#o##o#o#o#.', '.#.#o##o#o#o#.',
    '#o##oooooooo#.', '#oo#oooooooo#.', '.#ooooooooo#..', '..#oooooooo#..', '...#oooooo#...', '....######....', '..............',
  ],
  [
    '..##.....##...', '.#oo#...#oo#..', '.#oo#...#oo#..', '..#oo#.#oo#...', '..#oo#.#oo#...', '...#oo#oo#....', '...#ooooo#....',
    '..##oo##oo#...', '.#oo##oo#oo#..', '.#oooooooo#o#.', '..#oooooooo#..', '...#oooooo#...', '....######....', '..............',
  ],
];
