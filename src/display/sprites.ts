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
  cap: ['....######......', '...########.....', '..###oo#####....', '..##oooo####....', '..##########....', '..##############', '...#############'],
  viking: ['#............#', '##..######..##', '##.########.##', '.############.', '..##########..', '..#oooooooo#..', '..##########..'],
  chef: ['..###.##.###..', '.#oo##oo##oo#.', '#oooooooooooo#', '#oooooooooooo#', '.#oooooooooo#.', '..#oo#oo#oo#..', '..#oooooooo#..', '..##########..'],
  halo: ['..########..', '##........##', '..########..', '............', '............', '............'],
  hardhat: ['....####....', '..########..', '.###o##o###.', '.###o##o###.', '.###o##o###.', '#oooooooooo#', '############'],
  fisher: ['...######...', '..#oooooo#..', '..#ooooo##..', '..#oooo#o#..', '.##########.', '#oooooooooo#', '############'],
  propeller: ['.####..####.', '#oooo##oooo#', '.####..####.', '.....##.....', '...######...', '..##oo##oo..', '.##oo##oo##.', '############'],
  wizard: ['.......##...', '......###...', '.....####...', '.....#o##...', '....#ooo##..', '....##o###..', '...########.', '..####o####.', '..###ooo###.', '############'],
  garland: ['.#...#...#.', '#o#.#o#.#o#', '.##.###.##.', '##.##.##.##'],
  party: ['.....#.....', '....###....', '.....#.....', '....#o#....', '...#o##....', '...##oo#...', '..#oo##o#..', '..###oo##..', '.#oo##ooo#.', '.#########.'],
} satisfies Record<string, Sprite>;
export const BALLOON: Sprite = ['.###.', '#oo##', '#o###', '#####', '.###.', '..#..', '.#...', '.#...', '#....'];
export const GIFT_SPRITES = {
  flower: ['..#.#.#..', '.#o###o#.', '..#####..', '.#o###o#.', '..#.#.#..', '....#....', '.##.#.##.', '..#####..', '....#....'],
  cake: ['....#....', '....#....', '..#####..', '.#ooooo#.', '#########', '#o#o#o#o#', '#ooooooo#', '#ooooooo#', '#########'],
  ball: ['..#####..', '.#o#ooo#.', '#oo#oooo#', '#ooo#ooo#', '#oooo####', '####oooo#', '#ooo#ooo#', '.#ooo#o#.', '..#####..'],
} satisfies Record<string, Sprite>;
/** Everything that can be on the gift shelf. */
export const SHELF_SPRITES = {
  ...GIFT_SPRITES,
  chocolate: ['.#######.', '.#oo#oo#.', '.#oo#oo#.', '#########', '#ooooooo#', '#o#####o#', '#ooooooo#', '#ooooooo#', '#########'],
  candle: ['....#....', '...#o#...', '....#....', '..#####..', '..#ooo#..', '..#ooo#..', '..#ooo#..', '#########', '.#######.'],
  socks: ['.#####...', '.#ooo#...', '.#####...', '.#ooo#...', '.#ooo#...', '.#ooo###.', '.#ooooo##', '.#oooooo#', '..######.'],
  book: ['.########', '#o#ooooo#', '#o#o###o#', '#o#ooooo#', '#o#o###o#', '#o#ooooo#', '#o#######', '#oooooo#.', '.######..'],
  teddy: ['.##...##.', '#oo###oo#', '#ooooooo#', '.#o#o#o#.', '.#oo#oo#.', '.#ooooo#.', '#oo###oo#', '#oo#.#oo#', '.##...##.'],
  drawing: ['#########', '#ooooooo#', '#ooo#ooo#', '#oo#o#oo#', '#o#ooo#o#', '#o#o#o#o#', '#o#####o#', '#ooooooo#', '#########'],
  necklace: ['.#.....#.', '#.......#', '#.......#', '#.......#', '.#.....#.', '..#...#..', '...###...', '..#ooo#..', '...###...'],
} satisfies Record<string, Sprite>;
export const LAUGHING: Sprite = ['...#####...', '.##ooooo##.', '.#ooooooo#.', '#oo##o##oo#', '#ooooooooo#', '#o#######o#', '#o#######o#', '#oo#####oo#', '.#oo###oo#.', '.##ooooo##.', '...#####...'];
export const SAD: Sprite = ['...#####...', '.##ooooo##.', '.#ooooooo#.', '#oo#ooo#oo#', '#oo#ooo#oo#', '#ooooooooo#', '#oooo#oooo#', '#oo##o##oo#', '.#o#ooo#o#.', '.##ooooo##.', '...#####...'];
export const BIG_STAR: Sprite = ['.....#.....', '....###....', '....###....', '###########', '.#########.', '..#######..', '...#####...', '..#######..', '..###.###..', '.##.....##.', '.#.......#.'];
export const THUMB: Sprite = ['....##...', '...#o#...', '...#o#...', '..#oo####', '###ooooo#', '#o#oo####', '#o#ooooo#', '#o#oo####', '###ooooo#', '..######.'];
export const CLOUD: Sprite = ['.......#####........', '....###ooooo##......', '..##oooooooooo###...', '.#ooooooooooooooo##.', '#oooooooooooooooooo#', '#oooooooooooooooooo#', '.##################.'];
export const COTTAGE: Sprite = ['....#....', '..##o##..', '##ooooo##', '#########', '.#ooooo#.', '.#o##oo#.', '.#o##oo#.', '.#######.'];
export const CROWN: Sprite = ['#...#...#', '##.###.##', '#########', '#########'];
export const CACTUS: Sprite = ['..#..', '#.#..', '#.#.#', '#.#.#', '###.#', '..###', '..#..', '..#..', '..#..'];

// Around the home screen.
export const HOUSE: Sprite = ['.........##.........', '.......##oo##.......', '.....##oooooo##.....', '...##oooooooooo##...', '.##oooooooooooooo##.', '####################', '.#oooooooooooooooo#.', '.#oo####oooo#####o#.', '.#oo#oo#oooo#ooo#o#.', '.#oo####oooo#ooo#o#.', '.#oo#oo#oooo#o#o#o#.', '.#oo####oooo#ooo#o#.', '.#oooooooooo#ooo#o#.', '.##################.'];
export const FLAG: Sprite = ['#.......', '#####...', '#oooo##.', '#ooooo##', '#oooo##.', '#####...', '#.......', '#.......', '#.......', '#.......', '#.......', '#.......', '#.......', '#.......'];
export const CHOCOLATE: Sprite = ['########', '#o#oo#o#', '########', '#o#oo#o#', '########', '#oooooo#', '########'];
/** Drinks. 'x' is where the drink itself goes. */
export const MUG: Sprite = ['#######..', '#xxxxx##.', '#xxxxx#.#', '#xxxxx#.#', '#xxxxx#.#', '#xxxxx##.', '#######..'];
export const GLASS: Sprite = ['#.....#', '#xxxxx#', '#xxxxx#', '#xxxxx#', '.#xxx#.', '..###..', '...#...', '...#...', '.#####.'];
/** Beer foams over, whatever the light. */
export const BEER: Sprite = ['.##.##...', '#oo#oo##.', '#xxxxx#.#', '#xxxxx#.#', '#xxxxx#.#', '#xxxxx##.', '#######..'];
export const FLUTE: Sprite = ['#...#', '#xxx#', '#xxx#', '#xxx#', '#xxx#', '.#x#.', '..#..', '..#..', '.###.'];
export const SNAPS: Sprite = ['#...#', '#xxx#', '#xxx#', '.#x#.', '..#..', '.###.'];
export const CUP: Sprite = ['#######..', '#xxxxx##.', '#xxxxx#.#', '#xxxxx##.', '.#xxx#...', '#########'];
// Food of the season.
export const PUDDING: Sprite = ['..........', '...oooo...', '.oo####oo.', '##########', '#oooooooo#', '.#oooooo#.', '..######..'];
export const DOUGHNUT: Sprite = ['..#####..', '.#o#o#o#.', '#o#####o#', '##o...o##', '#o#####o#', '.#o#o#o#.', '..#####..'];
export const SAUSAGE: Sprite = ['.......##.', '......#oo#', '.....#o#o#', '....#o#o#.', '...#o#o#..', '..#o#o#...', '.#oo#o#...', '.#oo##....', '..##......'];
export const CRAYFISH: Sprite = ['##.....##', '#.#...#.#', '.##...##.', '..#.#.#..', '#.#####.#', '.#######.', '#.#####.#', '...###...', '..#####..'];
export const HOT_DOG: Sprite = ['..........', '.########.', '#oooooooo#', '##########', '#o##o##o##', '##########', '#oooooooo#', '.########.'];
// Adult life.
export const ALARM: Sprite = ['##.....##', '#..###..#', '..#ooo#..', '.#oo#oo#.', '#ooo#ooo#', '#ooo##oo#', '#ooooooo#', '.#ooooo#.', '..#####..', '.#.....#.'];
export const ENVELOPE: Sprite = ['############', '##oooooooo##', '#o#oooooo#o#', '#oo#oooo#oo#', '#ooo####ooo#', '#oooooooooo#', '#oooooooooo#', '############'];
export const MOTORBIKE: Sprite = [
  '.................##.....', '..................##....', '..#######......#####....', '..########..#######.....', '...################.....', '.....#######o#####......',
  '..####.#####o####.####..', '.#oooo#.########.#oooo#.', '#oo##oo#.######.#oo##oo#', '#oo##oo#........#oo##oo#', '.#oooo#..........#oooo#.', '..####............####..',
];
export const GUITAR: Sprite = ['.................##', '................###', '..###..........##..', '.#####.......##....', '########..###......', '###o######.........', '##ooo####..........', '###o#####..........', '.#######...........', '..#####............'];
export const BOAT: Sprite = [
  '............#...........', '............##..........', '............####........', '............#...........', '............#...........', '########################',
  '.#oooooooooooooooooooo#.', '..#oo##oo##oo##oo##oo#..', '...##################...', '....################....',
];
export const WATER: Sprite = ['#.....#', '#xxxxx#', '#xxxxx#', '#xxxxx#', '#xxxxx#', '#xxxxx#', '#######'];
export const BOLT: Sprite = ['..##', '.##.', '####', '.##.', '##..', '#...'];
export const LADLE: Sprite = ['......##..', '.....#....', '#...#.....', '#####.....', '.###......'];
export const STAR: Sprite = ['..#..', '.###.', '#####', '.###.', '..#..'];
export const NOTE: Sprite = ['..###', '..#.#', '..#..', '###..', '###..'];
export const SNOWFLAKE: Sprite = ['..#..', '#.#.#', '.###.', '#.#.#', '..#..'];
export const BUTTERFLY: readonly Sprite[] = [['##...##', '#o#.#o#', '.#####.', '#o#.#o#', '##...##'], ['..#.#..', '..###..', '...#...', '..###..', '..#.#..']];
export const SNACK_BALL: Sprite = ['..####..', '.#o#oo#.', '#oo#ooo#', '#ooo####', '####ooo#', '#ooo#oo#', '.#oo#o#.', '..####..'];
/** A thought, with room for a small sprite. */
export const BUBBLE: Sprite = [
  '..############..',
  '.#oooooooooooo#.',
  '#oooooooooooooo#',
  '#oooooooooooooo#',
  '#oooooooooooooo#',
  '#oooooooooooooo#',
  '#oooooooooooooo#',
  '#oooooooooooooo#',
  '#oooooooooooooo#',
  '#oooooooooooooo#',
  '#oooooooooooooo#',
  '.#oooooooooooo#.',
  '..############..',
];
export const TREE: Sprite = [
  '.......##.......',
  '......####......',
  '.......##.......',
  '......#oo#......',
  '.....#oooo#.....',
  '.....#oooo#.....',
  '....#oooooo#....',
  '...#oooooooo#...',
  '.....#oooo#.....',
  '....#oooooo#....',
  '...#oooooooo#...',
  '..#oooooooooo#..',
  '.##oooooooooo##.',
  '...#oooooooo#...',
  '..#oooooooooo#..',
  '.#oooooooooooo#.',
  '#oooooooooooooo#',
  '#oooooooooooooo#',
  '#oooooooooooooo#',
  '#oooooooooooooo#',
  '################',
  '......#oo#......',
  '......#oo#......',
  '......####......',
];
export const MOON: Sprite = ['...####...', '..#ooo#...', '.#ooo#....', '#ooo#.....', '#ooo#.....', '#ooo#.....', '#oooo#....', '.#oooo####', '..#ooooo#.', '...#####..'];
export const BOTTLE: Sprite = ['.........', '#######..', '#ooooo###', '#o###oo##', '#ooooo###', '#######..'];

// Big enough to fill the page: see stage.ts.
export const PLANE: Sprite = [
  '.###........................',
  '.#oo#.......................',
  '.#ooo#......................',
  '.#oooo#..............#####..',
  '.#ooooo##############oooo#..',
  '#ooooooooooooooooooooooooo#.',
  '#ooooooooooooooooooooooooo##',
  '.#oooo##############oooooo#.',
  '..##oo#oooooooooooo##oooo#..',
  '....################ooo##...',
  '........###########oo##.....',
  '...........#...#..###.......',
  '..........###.###...........',
  '.........#ooo#ooo#..........',
  '..........###.###...........',
];
export const LID: Sprite = [
  '....###....###....',
  '...#ooo#..#ooo#...',
  '...#oooo##oooo#...',
  '....####..####....',
  '##################',
  '#oooooo####oooooo#',
  '#oooooo####oooooo#',
  '##################',
];
export const BOX: Sprite = [
  '################',
  '#ooooo####ooooo#',
  '#ooooo####ooooo#',
  '#ooooo####ooooo#',
  '#ooooo####ooooo#',
  '#ooooo####ooooo#',
  '#ooooo####ooooo#',
  '#ooooo####ooooo#',
  '#ooooo####ooooo#',
  '#ooooo####ooooo#',
  '################',
];

/** Outfits on their own, as they come out of a present. */
export const OUTFIT_SPRITES = {
  ...HATS,
  balloon: BALLOON,
  shades: ['###########', '####...####', '####...####', '.##.....##.'],
  scarf: ['##############', '#o##oo##oo##o#', '##############', '.........#oo#.', '.........####.', '.........#oo#.', '.........#.#.#'],
} satisfies Record<string, Sprite>;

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

// Surprises.
export const HEDGEHOG: Sprite = ['.....#.#.#.....', '...#.#####.#...', '..##########...', '.############..', '.########oooo#.', '#########o#ooo#', '.########oooo##', '.########oooo#.', '..###########..', '...##....##....'];
export const BULLFINCH: Sprite = ['...####.....', '..######....', '.###o####...', '######o###..', '..oooo#####.', '.#oooo######', '.#ooooo#####', '..#oooo####.', '...#ooo###..', '....#####...', '.....#.#....', '....##.##...'];
export const APPLE: Sprite = ['....#....', '...#.....', '.###.###.', '#oo###oo#', '#ooooooo#', '#ooooooo#', '.#ooooo#.', '..##.##..'];
export const CHEST: Sprite = ['..########..', '.#oooooooo#.', '#oooooooooo#', '############', '#oooo##oooo#', '#oooo##oooo#', '#oooooooooo#', '############'];
export const FISH: Sprite = ['...###...#', '.##ooo#.##', '#o#ooo###.', '#ooooo###.', '.##ooo#.##', '...###...#'];
// Postcards.
export const CLOVER: Sprite = ['..##.##..', '.#oo#oo#.', '#oooooo##', '.#ooooo#.', '##oo#ooo#', '#oo###oo#', '.##.#.##.', '....#....', '...#.....', '..#......'];
export const EASTER_EGG: Sprite = ['..###..', '.#ooo#.', '#o#o#o#', '##o#o##', '#ooooo#', '#######', '#o#o#o#', '.#ooo#.', '..###..'];
// Hobbies.
export const DRUM: Sprite = ['.#############.', '#ooooooooooooo#', '.#############.', '.#x#oo#x#oo#x#.', '.##ooo##ooo###.', '.#oo##oo##oo##.', '.#x#oo#x#oo#x#.', '..###########..'];
export const EASEL: Sprite = [
  '......#......', '#############', '#ooooooooooo#', '#ooooooooooo#', '#ooooooooooo#', '#ooooooooooo#', '#ooooooooooo#', '#ooooooooooo#', '#ooooooooooo#',
  '#ooooooooooo#', '#############', '...#..#..#...', '...#..#..#...', '..#...#...#..', '..#...#...#..', '.#....#....#.', '.#.........#.',
];
export const CAN: Sprite = ['....####..', '...#....#.', '#..######.', '##.#ooooo#', '.###ooooo#', '..##ooooo#', '...#ooooo#', '....#####.'];
// The hill.
export const SLEDGE: Sprite = ['################', '.##..........##.', '#..............#'];
export const SPRUCE: Sprite = ['.....#.....', '....#o#....', '....#o#....', '...#ooo#...', '..##ooo##..', '...#ooo#...', '..#ooooo#..', '.##ooooo##.', '..#ooooo#..', '.#ooooooo#.', '#ooooooooo#', '####o#o####', '....#o#....', '....###....'];
// More to eat on more days.
export const HEART_COOKIE: Sprite = ['..........', '.###..###.', '#ooo##ooo#', '#o#oooo#o#', '#oooo#ooo#', '.#oooooo#.', '..#o#oo#..', '...#oo#...', '....##....'];
export const CREAM_BUN: Sprite = ['...####...', '.##oooo##.', '#oooooooo#', '##########', '.oo.oo.oo.', '#o##o##oo#', '#oooooooo#', '.########.'];
export const CREAM_CAKE: Sprite = ['....##....', '...#oo#...', '....##....', '.########.', '#o#oo#oo##', '#oo##oo#o#', '##########', '#oooooooo#', '##########'];
export const CINNAMON_BUN: Sprite = ['..........', '..######..', '.#oooooo#.', '#oo####oo#', '#o#oooo#o#', '#o#o##o#o#', '#o##oo#oo#', '#ooooooo#.', '.#######..'];
export const CANDY: Sprite = ['..........', '#.......#.', '##.###.##.', '###ooo###.', '.#o#oo#...', '.#oo#o#...', '###ooo###.', '##.###.##.', '#.......#.'];
export const STAR_TART: Sprite = ['....##....', '#...##..##', '##.#oo#.#.', '.#oo##oo#.', '..o####o..', '.#oo##oo#.', '.#.#oo#.##', '##..##...#', '....##....'];
export const GINGERBREAD: Sprite = ['...####...', '..#o##o#..', '..#oooo#..', '.########.', '#ooo##ooo#', '.##oooo##.', '..#o##o#..', '.#oo##oo#.', '.###..###.'];
// Feasts at home and on postcards.
export const LANTERN_PUMPKIN: Sprite = ['......##......', '......#.......', '..####.#####..', '.#oo#ooo#ooo#.', '#o##ooooo##oo#', '#o###ooo###oo#', '#ooooo#oooooo#', '#o#oooooooo#o#', '#o##o#oo#o##o#', '.#o########o#.', '..##########..'];
export const BAT: readonly [Sprite, Sprite] = [['#..#.#..#', '##.###.##', '#########', '#.#####.#', '....#....'], ['...#.#...', '...###...', '.#######.', '#########', '#..###..#']];
export const CANDLE: Sprite = ['..#..', '.#o#.', '.#o#.', '..#..', '.###.', '.#o#.', '.#o#.', '.#o#.', '.#o#.', '.#o#.', '#####'];
export const BLUE_CROSS: Sprite = ['#############', '#ooo###ooooo#', '#ooo###ooooo#', '#############', '#############', '#ooo###ooooo#', '#ooo###ooooo#', '#############'];
export const TROPHY: Sprite = ['.#########.', '##ooooooo##', '#.#o#ooo#.#', '#.#o#ooo#.#', '.##o#ooo##.', '..#ooooo#..', '...#ooo#...', '....#o#....', '....#o#....', '...#####...', '..#ooooo#..', '..#######..'];
