import type { Outfit } from './outfits';
import type { AdultForm, Refusal, Stage, TeenForm } from './sim/pet';

/**
 * Every word the player sees. Text on the pixel screen is in capitals, at most 23 characters a line,
 * and may only use characters the font has; tests check this.
 */
const days = (n: number) => `${n} DAY${n === 1 ? '' : 'S'}`;

const EN = {
  stages: { egg: 'egg', baby: 'baby', child: 'child', teen: 'teen', adult: 'adult', dead: 'gone' } as Record<Stage, string>,
  forms: {
    tidy: { name: 'SPROUT', hint: 'TEEN, GOOD MANNERS' },
    wild: { name: 'SPIKE', hint: 'TEEN, NO MANNERS' },
    gloomy: { name: 'MOPE', hint: 'TEEN, NEGLECTED' },
    good: { name: 'HOPPER', hint: 'CARE AND MANNERS' },
    ok: { name: 'PIP', hint: 'RAISED SO-SO' },
    bad: { name: 'GRUMP', hint: 'LEFT ALONE A LOT' },
    sporty: { name: 'DASH', hint: 'GOOD CARE, MANY WINS' },
    round: { name: 'DUMPLING', hint: 'SO MANY SNACKS' },
    rebel: { name: 'ROCKO', hint: 'GOOD CARE, NO MANNERS' },
  } as Record<TeenForm | AdultForm, { name: string; hint: string }>,
  refusals: {
    'STILL AN EGG': 'STILL AN EGG', GONE: 'GONE', 'ALREADY CLEAN': 'ALREADY CLEAN', 'TOO TIRED': 'TOO TIRED',
    'NOT SLEEPY': 'NOT SLEEPY', ASLEEP: 'ASLEEP', 'NOT HUNGRY': 'NOT HUNGRY', 'TOO FULL': 'TOO FULL',
    'NOT SICK': 'NOT SICK', 'TOO YOUNG': 'TOO YOUNG', 'ALL GROWN UP': 'ALL GROWN UP', 'TOO GRUMPY': 'TOO GRUMPY',
    'TOO SICK': 'TOO SICK', 'TOO HUNGRY': 'TOO HUNGRY',
  } as Record<Refusal, string>,
  days,

  /** Buttons along the bottom of the pixel screen. */
  keys: {
    list: 'A NEXT  B OK  C BACK', album: 'A NEXT  C BACK', stats: 'A MORE  C BACK',
    help: 'B START  C BACK', helpStreak: 'A STREAK B PLAY C BACK',
    streakBest: (n: number) => `BEST STREAK ${n}`, any: 'PRESS A BUTTON',
  },
  menu: { feed: 'feed', play: 'play', clean: 'clean', sleep: 'sleep', medicine: 'medicine', scold: 'scold', stats: 'stats', more: 'more' },
  list: {
    feed: 'FEED', meal: 'MEAL', snack: 'SNACK', play: 'PLAY',
    more: 'MORE', album: 'ALBUM', name: 'NAME', share: 'SHARE', settings: 'SETTINGS', notify: 'REMINDERS',
    sound: 'SOUND', on: 'ON', off: 'OFF', shell: 'SHELL', language: 'LANGUAGE', backup: 'BACKUP',
  },
  shells: { red: 'RED', blue: 'BLUE', mint: 'MINT', grape: 'GRAPE', smoke: 'SMOKE' },
  notices: {
    spoiled: 'SPOILED IT!', whenOlder: 'WHEN OLDER', better: 'ALL BETTER!', wake: 'WAKEY WAKEY', night: 'NIGHT NIGHT',
    lesson: 'LESSON LEARNED', unfair: 'WHAT DID I DO?',
  },
  dead: {
    age: 'A LONG, FULL LIFE', neglect: 'IT NEEDED YOU', newEgg: 'B: NEW EGG',
    line: (age: number, generation: number) => `AGE ${age}  GEN ${generation}`,
  },
  swish: 'SWISH',
  farewell: 'GOODBYE',

  family: {
    title: 'FAMILY', scores: 'SCORES', visit: 'VISIT', invite: 'INVITE',
    week: 'THIS WEEK', ever: 'ALL TIME', empty: 'NO SCORES YET', keys: 'A GAME  B TIME  C BACK',
    offline: 'NO CONNECTION', alone: 'INVITE FAMILY FIRST', tomorrow: 'AGAIN TOMORROW',
    visitKeys: 'A PLAY  B GIFT  C BYE', gift: 'GIFT', gifts: { flower: 'FLOWER', cake: 'CAKE', ball: 'BALL' }, sent: 'GIFT SENT!',
    mail: { play: 'CAME TO PLAY', flower: 'BROUGHT A FLOWER', cake: 'BROUGHT A CAKE', ball: 'BROUGHT A BALL' },
  },
  /** The family's shared goal for the week. */
  challenge: {
    menu: 'CHALLENGE', title: 'CHALLENGE OF THE WEEK', done: 'GOAL REACHED!', prize: 'PRIZE: A NEW OUTFIT',
    goal: (n: number) => `${n} WINS TOGETHER`,
    left: (days: number) => (days === 1 ? 'LAST DAY' : `${days} DAYS LEFT`),
    progress: (total: number, goal: number) => `FAMILY ${total}/${goal}`,
    keys: { track: 'A WHO  C BACK', list: 'A GOAL  C BACK' },
  },
  triumph: { title: 'CHALLENGE WON!', together: 'WELL DONE, FAMILY!' },
  familyTrouble: {
    offline: "Couldn't reach the family server. Check your connection and try again.",
    'bad-code': "That code doesn't match any family. Check it and try again.",
    'bad-nick': 'Write a nickname first.',
    'nick-taken': 'Someone in the family already uses that nickname.',
    full: 'This family is full.',
    'slow-down': 'Too many tries today. Try again tomorrow.',
    gone: "You're no longer in this family.",
    'bad-request': 'Something went wrong. Close the game, open it again and retry.',
  },
  holiday: {
    title: 'HOLIDAY', away: 'ON HOLIDAY', leaving: 'HAVE A NICE TRIP!', home: 'HOME AGAIN!',
    help: ['THE PET GOES TO', 'THE BEACH. ITS TIME', 'STANDS STILL UNTIL', 'YOU CALL IT HOME.'],
    keys: { help: 'B GO  C BACK', away: 'A MORE  B COME HOME', sure: 'B YES, HOME  C NO' },
  },
  wardrobe: {
    title: 'OUTFITS', fresh: 'SOMETHING TO WEAR!', freshKeys: 'B PUT ON  C NOT NOW', on: 'WEARING IT', off: 'IN THE CLOSET', locked: 'NOT EARNED YET',
    keys: { putOn: 'A NEXT B PUT ON C BACK', takeOff: 'A NEXT B OFF  C BACK', locked: 'A NEXT  C BACK' },
    names: { santa: 'SANTA HAT', bow: 'BOW', tophat: 'TOP HAT', crown: 'CROWN', shades: 'SUNGLASSES', scarf: 'SCARF', balloon: 'BALLOON', cap: 'CAP', viking: 'VIKING HELMET', halo: 'HALO' } as Record<Outfit, string>,
    how: {
      santa: 'PLAY AT CHRISTMAS', bow: 'PLAY 3 KINDS OF GAMES', tophat: 'GET A STREAK OF 5', crown: 'RAISE 4 ALBUM FORMS',
      shades: 'SEND PET ON HOLIDAY', scarf: 'GET A GIFT FROM FAMILY',
      balloon: 'WIN A FAMILY CHALLENGE', cap: 'WIN 2 FAMILY CHALLENGES', viking: 'WIN 4 FAMILY CHALLENGES', halo: 'WIN 8 FAMILY CHALLENGES',
    } as Record<Outfit, string>,
  },
  /** Notifications. The title is the pet's name. */
  push: {
    hello: "Notifications are on. I'll call you when I need you!",
    hatched: 'I hatched! Come and say hello.',
    grown: "I've grown! Come and see.",
    hungry: "I'm hungry! Could I have something to eat?",
    sad: "I'm bored. Shall we play?",
    dirty: "It's getting messy here. Time to clean up?",
    sick: "I don't feel well. I need medicine.",
    danger: "I'm feeling very weak. Please come soon!",
    challenge: 'Our family reached the goal of the week! Come and celebrate.',
    visit: {
      play: (nick: string) => `${nick} came to play.`,
      flower: (nick: string) => `${nick} brought me a flower!`,
      cake: (nick: string) => `${nick} brought me a cake!`,
      ball: (nick: string) => `${nick} brought me a ball!`,
    },
  },
  notifyTrouble: {
    unsupported: "Notifications don't work here. Open the game from your home screen. On an iPhone they need iOS 16.4 or newer.",
    blocked: "Notifications are blocked. Allow them for Tamagotcha in your phone's settings, then try again here.",
    offline: "Couldn't turn on notifications. Check your connection and try again.",
  },
  familyInvite: (code: string, link: string) =>
    `Join our Tamagotcha family! Put the game on your home screen: ${link} Then choose MORE > FAMILY and enter the code ${code}`,
  away: {
    title: 'WHILE YOU WERE AWAY',
    duration: (d: number, h: number, m: number) => (d ? `${d}D ${h}H` : h ? `${h}H ${m}M` : `${m}M`),
    slept: (hours: number) => `SLEPT ${hours} HOURS`,
    sick: 'GOT SICK!', hungry: 'IS HUNGRY', missed: 'MISSED YOU', fine: 'ALL IS WELL',
    poops: (n: number) => `MADE ${n} POOP${n > 1 ? 'S' : ''}`,
  },
  album: {
    title: 'ALBUM', past: (generation: number) => `PAST PET NO.${generation}`,
    named: (name: string, generation: number) => `${name}, NO.${generation}`,
    end: (n: number, cause: 'age' | 'neglect') => `${days(n)}, ${cause === 'age' ? 'OLD AGE' : 'NEGLECT'}`,
  },
  stats: {
    title: 'STATS', about: 'ABOUT',
    bars: { hunger: 'FOOD', happy: 'HAPPY', energy: 'ENERGY', hygiene: 'CLEAN', health: 'HEALTH', discipline: 'BEHAVE' },
    rows: { name: 'NAME', stage: 'STAGE', age: 'AGE', grows: 'GROWS', number: 'PET NO.' },
    grown: 'FULLY GROWN', notSoon: 'NOT SOON', inAWhile: 'IN A WHILE', soon: 'SOON', anyMoment: 'ANY MOMENT',
  },
  result: { win: 'YOU WIN!', lose: 'YOU LOSE', score: (n: number) => `SCORE ${n}`, best: 'NEW BEST!', first: 'BEST IN FAMILY!' },

  games: {
    'left-right': { title: 'LEFT/RIGHT', help: ['WHICH WAY WILL', 'YOUR PET TURN?', 'A: LEFT  C: RIGHT', '3 OF 5 WINS'] },
    rps: { title: 'RPS', help: ['ROCK, PAPER, SCISSORS!', 'A: ROCK  B: PAPER', 'C: SCISSORS', 'FIRST TO 3 WINS'] },
    'stop-bar': { title: 'STOP IT', help: ['STOP THE MARKER', 'ON THE DARK AREA', 'ANY BUTTON: STOP', '5 WINS'] },
    catch: { title: 'CATCH', help: ['CATCH THE FOOD,', 'DODGE THE POOP!', 'A: LEFT  C: RIGHT', '10 WINS'] },
    jump: { title: 'JUMP', help: ['JUMP OVER THE', 'CACTUSES!', 'ANY BUTTON: JUMP', '8 WINS'] },
    memory: { title: 'MEMORY', help: ['REPEAT THE BEEPS', 'IN ORDER', 'USE A, B AND C', '5 WINS'] },
  },
  play: {
    right: 'RIGHT', yes: 'YES!', nope: 'NOPE', slow: 'TOO SLOW', which: 'WHICH?', watch: 'WATCH', yourTurn: 'YOUR TURN',
    you: 'YOU', pet: 'PET', choose: 'CHOOSE!', roundWon: 'YOU GOT IT!', roundLost: 'PET GOT IT!', tie: 'A TIE',
    streak: 'STREAK', hit: 'HIT!', miss: 'MISSED!',
  },

  card: { hatching: 'HATCHING SOON', today: 'HATCHED TODAY', old: (n: number) => `${days(n)} OLD` },
  shareText: {
    egg: 'My pixel pet is about to hatch! Raise your own:',
    today: (name: string) => `My pixel pet${name && ` ${name}`} hatched today! Raise your own:`,
    old: (name: string, n: number) => `My pixel pet${name && ` ${name}`} is ${days(n).toLowerCase()} old! Raise your own:`,
    alt: 'Picture with its best minigame scores.',
  },

  /** Sentences for screen readers. */
  say: {
    dead: 'Your pet has died. Press B for a new egg.',
    egg: 'An egg is about to hatch.',
    selected: (item: string) => ` Selected: ${item}.`,
    pet: (stage: string, name: string, facts: string) => `Your ${stage}${name && ` ${name}`} is ${facts || 'fine'}.`,
    asleep: 'asleep', sick: 'sick', tantrum: 'throwing a tantrum', hungry: 'hungry', unhappy: 'unhappy', tired: 'tired',
    poops: (n: number) => `${n} poop to clean`,
    menu: (title: string, item: string) => `${title} menu: ${item}`,
    eating: 'Eating.', cleaning: 'Cleaning up.', hatched: 'It hatched!', grew: 'It grew up!',
    record: (game: string, score: number) => `New high score in ${game}: ${score}!`,
    away: (duration: string, lines: string) => `While you were away, ${duration}: ${lines}. Press a button.`,
    about: (name: string, stage: string, age: string, grows: string) => `${name && `${name}. `}Stage ${stage}, age ${age}, grows: ${grows}.`,
    help: (title: string, help: string) => `${title}. ${help}. Press B to start.`,
    helpStreak: ' Press A to play until your first loss.',
    holidayHelp: (help: string) => `Holiday. ${help} Press B to go.`,
    holiday: (name: string, days: string) => `${name || 'Your pet'} is on holiday at the beach, ${days}. B: call it home.`,
    holidaySure: 'Press B again to confirm.',
    newOutfit: (name: string) => `Something new to wear: ${name}. B: put it on. C: not now.`,
    visit: (pet: string, nick: string) => `${pet} is visiting, from ${nick}. A: play together. B: give a gift. C: say goodbye.`,
    playing: (title: string) => `Playing ${title}.`,
    result: (won: boolean, score: number, best: boolean) => `${won ? 'You win' : 'You lose'}. Score ${score}.${best ? ' New best!' : ''}`,
  },

  /** Text of the ordinary web page parts; elements in index.html name these with data-t. */
  ui: {
    switchLanguage: 'Suomeksi',
    buttonA: 'A: next', buttonB: 'B: confirm', buttonC: 'C: back',
    close: 'Close',
    backupTitle: 'Backup',
    backupLabel: "Your pet's code. Use it to move to another device or browser.",
    backupCopy: 'Copy code',
    restoreLabel: 'Paste a code to restore it here.',
    restore: 'Restore',
    restoreSure: 'Yes, replace my pet',
    restoreWarning: 'This replaces the pet, scores and album on this device.',
    codeBad: "That code doesn't work. Check that you copied all of it.",
    copied: 'Copied. Keep it somewhere safe.',
    copyYourself: 'Copy the selected code yourself.',
    shareTitle: 'Share your pet',
    shareSend: 'Share',
    shareSave: 'Save picture',
    shareFile: 'my-pet.png',
    shareFailed: "Sharing didn't work. Save the picture instead.",
    notifyTitle: 'Notifications',
    notifyWhy: 'Your pet can call you when it needs care, has grown, or has had a visitor. Never at night, and each need only once.',
    notifyOn: 'Turn on notifications',
    notifyOff: 'Turn off notifications',
    notifyDone: 'Notifications are on. The first one is on its way.',
    notifyIsOn: 'Notifications are on.',
    notifyIsOff: 'Notifications are off.',
    notifyPrivacy: "The server is told your pet's name and when it will need you. Turning this off deletes them.",
    familyTitle: 'Family',
    familyWhy: 'Compare scores with your family and visit their pets.',
    familyNick: 'Your nickname (up to 10 characters)',
    familyCreate: 'Start a new family',
    familyCode: 'Or join with a code from a relative',
    familyJoin: 'Join the family',
    familyPrivacy: "Your family sees your nickname, your scores, and your pet's name and looks. They are kept on the family server until you leave.",
    familyInviteWhy: 'Give this code to relatives. Anyone who has it can join.',
    familyShare: 'Send an invitation',
    familyMembers: 'Members:',
    familyLeave: 'Leave the family',
    familyLeaveSure: 'Yes, leave the family',
    familyLeaveWarning: 'Your scores will disappear from the family. Your pet and your own records stay.',
    familyWait: 'One moment…',
    familyCreated: 'Your family is ready. Send the code to your relatives.',
    familyJoined: 'Welcome to the family!',
    familyLeft: 'You have left the family.',
    familyCopied: 'Invitation copied. Paste it into a message.',
    nameTitle: 'Name your pet',
    nameLabel: 'Up to 10 letters.',
    nameSave: 'Save name',
    later: 'Later',
    nameBad: 'Write at least one letter or number.',

    installTitle: 'Put the game on your home screen',
    installWhy: "Tamagotcha is played as an app. In a browser your pet can disappear when the browser clears its data.",
    installButton: 'Install the app',
    installed: 'Installed! Close the browser and open Tamagotcha from your home screen.',
    installAlready: 'Already installed? Close the browser and open Tamagotcha from your home screen.',
    iosShare: 'Tap the Share button. If you don\'t see it, tap ••• first.',
    iosAdd: 'Scroll down and choose “Add to Home Screen”.',
    iosConfirm: 'If you see “Open as Web App”, keep it on. Tap “Add”.',
    androidMenu: 'Tap the browser menu ⋮ in the corner.',
    androidAdd: 'Choose “Add to Home screen” or “Install app”.',
    androidConfirm: 'Tap “Install”.',
    openIt: 'Close the browser and open Tamagotcha from your home screen.',
    desktop: 'This is a phone game. Open this address on your phone:',
    inApp: 'You opened this inside another app, where it can\'t be installed. Copy the link and open it in Safari or Chrome.',
    copyLink: 'Copy link',
    linkCopied: 'Link copied.',
    moveTitle: 'Bring your pet along',
    moveWhy: "The app starts empty on iPhone. Copy your pet's code first, then paste it when the app opens.",
    moveCopied: 'Copied. Now add the game to your home screen.',
    browserAnyway: 'Play in the browser anyway',
    browserWarning: 'Your pet may disappear from the browser, and it won\'t move to the app by itself.',
    browserSure: 'I understand, play in the browser',

    welcomeTitle: 'Welcome!',
    welcomeWhy: 'An egg is waiting for you. It hatches in 5 minutes.',
    welcomeStart: 'Start with a new egg',
    welcomeHave: 'I already have a pet',
    welcomePaste: "Paste your pet's code here.",
    welcomeRestore: 'Bring my pet here',
  },
};

export type Messages = typeof EN;
export type GameId = keyof Messages['games'];
export type UiKey = keyof Messages['ui'];

const paivaa = (n: number) => `${n} PÄIVÄ${n === 1 ? '' : 'Ä'}`;

const FI: Messages = {
  stages: { egg: 'muna', baby: 'vauva', child: 'lapsi', teen: 'teini', adult: 'aikuinen', dead: 'poissa' },
  forms: {
    tidy: { name: 'VERSO', hint: 'TEINI, HYVÄT TAVAT' },
    wild: { name: 'PIIKKI', hint: 'TEINI, HUONOT TAVAT' },
    gloomy: { name: 'MÖKÖ', hint: 'TEINI, LAIMINLYÖTY' },
    good: { name: 'LOIKKA', hint: 'HYVÄ HOITO JA TAVAT' },
    ok: { name: 'NAPPI', hint: 'HOITO NIIN JA NÄIN' },
    bad: { name: 'JÖRÖ', hint: 'JÄI USEIN YKSIN' },
    sporty: { name: 'VIIMA', hint: 'HYVÄ HOITO, VOITTOJA' },
    round: { name: 'PULLA', hint: 'PALJON HERKKUJA' },
    rebel: { name: 'RÄYHÄ', hint: 'HYVIN HOIDETTU, TUHMA' },
  },
  refusals: {
    'STILL AN EGG': 'VIELÄ MUNASSA', GONE: 'POISSA', 'ALREADY CLEAN': 'JO PUHDASTA', 'TOO TIRED': 'LIIAN VÄSYNYT',
    'NOT SLEEPY': 'EI VÄSYTÄ', ASLEEP: 'NUKKUU', 'NOT HUNGRY': 'EI OLE NÄLKÄ', 'TOO FULL': 'MAHA ON TÄYNNÄ',
    'NOT SICK': 'EI OLE KIPEÄ', 'TOO YOUNG': 'LIIAN PIENI', 'ALL GROWN UP': 'ON JO AIKUINEN', 'TOO GRUMPY': 'LIIAN ÄKÄINEN',
    'TOO SICK': 'LIIAN KIPEÄ', 'TOO HUNGRY': 'LIIAN NÄLKÄINEN',
  },
  days: paivaa,

  keys: {
    list: 'A SELAA  B OK  C POIS', album: 'A SELAA  C TAKAISIN', stats: 'A LISÄÄ  C TAKAISIN',
    help: 'B ALOITA  C TAKAISIN', helpStreak: 'A PUTKI  B PELI  C POIS',
    streakBest: (n) => `PISIN PUTKI ${n}`, any: 'PAINA NAPPIA',
  },
  menu: { feed: 'ruoki', play: 'leiki', clean: 'siivoa', sleep: 'nukkumaan', medicine: 'lääke', scold: 'toru', stats: 'tiedot', more: 'lisää' },
  list: {
    feed: 'RUOKI', meal: 'ATERIA', snack: 'HERKKU', play: 'LEIKI',
    more: 'LISÄÄ', album: 'ALBUMI', name: 'NIMI', share: 'JAA', settings: 'ASETUKSET', notify: 'ILMOITUKSET',
    sound: 'ÄÄNET', on: 'PÄÄLLÄ', off: 'POIS', shell: 'KUORI', language: 'KIELI', backup: 'VARMUUSKOPIO',
  },
  shells: { red: 'PUNAINEN', blue: 'SININEN', mint: 'MINTTU', grape: 'VIOLETTI', smoke: 'HARMAA' },
  notices: {
    spoiled: 'MENI PILALLE!', whenOlder: 'VASTA ISOMPANA', better: 'PARANI!', wake: 'HERÄTYS!', night: 'HYVÄÄ YÖTÄ',
    lesson: 'OTTI OPIKSEEN', unfair: 'MITÄ MINÄ TEIN?',
  },
  dead: {
    age: 'PITKÄ JA HYVÄ ELÄMÄ', neglect: 'SE TARVITSI SINUA', newEgg: 'B: UUSI MUNA',
    line: (age, generation) => `IKÄ ${age} PV  NRO ${generation}`,
  },
  swish: 'SUIH',
  farewell: 'HYVÄSTI',

  family: {
    title: 'PERHE', scores: 'TULOKSET', visit: 'KYLÄILE', invite: 'KUTSU',
    week: 'TÄMÄ VIIKKO', ever: 'KAIKKI AJAT', empty: 'EI VIELÄ TULOKSIA', keys: 'A PELI  B AIKA  C POIS',
    offline: 'EI YHTEYTTÄ', alone: 'KUTSU ENSIN PERHE', tomorrow: 'HUOMENNA UUDESTAAN',
    visitKeys: 'A LEIKI  B LAHJA  C HEI', gift: 'LAHJA', gifts: { flower: 'KUKKA', cake: 'KAKKU', ball: 'PALLO' }, sent: 'LAHJA LÄHTI!',
    mail: { play: 'KÄVI LEIKKIMÄSSÄ', flower: 'TOI KUKAN', cake: 'TOI KAKUN', ball: 'TOI PALLON' },
  },
  challenge: {
    menu: 'HAASTE', title: 'VIIKON HAASTE', done: 'TAVOITE SAAVUTETTU!', prize: 'PALKINTO: UUSI ASU',
    goal: (n) => `${n} VOITTOA YHDESSÄ`,
    left: (days) => (days === 1 ? 'VIIMEINEN PÄIVÄ' : `${days} PÄIVÄÄ AIKAA`),
    progress: (total, goal) => `PERHE ${total}/${goal}`,
    keys: { track: 'A KUKA  C POIS', list: 'A TAVOITE  C POIS' },
  },
  triumph: { title: 'HAASTE VOITETTU!', together: 'HIENOA, PERHE!' },
  familyTrouble: {
    offline: 'Perhepalvelimeen ei saatu yhteyttä. Tarkista verkkoyhteys ja yritä uudelleen.',
    'bad-code': 'Koodilla ei löydy perhettä. Tarkista koodi ja yritä uudelleen.',
    'bad-nick': 'Kirjoita ensin nimimerkki.',
    'nick-taken': 'Joku perheessä käyttää jo tätä nimimerkkiä.',
    full: 'Tämä perhe on täynnä.',
    'slow-down': 'Liian monta yritystä tänään. Yritä huomenna uudelleen.',
    gone: 'Et ole enää tässä perheessä.',
    'bad-request': 'Jokin meni vikaan. Sulje peli, avaa se uudelleen ja yritä sitten.',
  },
  holiday: {
    title: 'LOMA', away: 'LOMALLA', leaving: 'HYVÄÄ MATKAA!', home: 'KOTONA TAAS!',
    help: ['LEMMIKKI LÄHTEE', 'RANNALLE. SEN AIKA', 'PYSÄHTYY, KUNNES', 'KUTSUT SEN KOTIIN.'],
    keys: { help: 'B MATKAAN  C TAKAISIN', away: 'A LISÄÄ  B KOTIIN', sure: 'B JOO, KOTIIN  C EI' },
  },
  wardrobe: {
    title: 'ASUT', fresh: 'UUTTA PÄÄLLE!', freshKeys: 'B PUE  C EI NYT', on: 'PÄÄLLÄ', off: 'KAAPISSA', locked: 'EI VIELÄ ANSAITTU',
    keys: { putOn: 'A SELAA  B PUE  C POIS', takeOff: 'A SELAA B RIISU C POIS', locked: 'A SELAA  C POIS' },
    names: { santa: 'TONTTULAKKI', bow: 'RUSETTI', tophat: 'SILINTERI', crown: 'KRUUNU', shades: 'AURINKOLASIT', scarf: 'HUIVI', balloon: 'ILMAPALLO', cap: 'LIPPIS', viking: 'VIIKINKIKYPÄRÄ', halo: 'SÄDEKEHÄ' },
    how: {
      santa: 'PELAA JOULUN AIKAAN', bow: 'PELAA 3 ERI PELIÄ', tophat: 'TEE 5 VOITON PUTKI', crown: 'KERÄÄ 4 ALBUMIKUVAA',
      shades: 'VIE LEMMIKKI LOMALLE', scarf: 'SAA LAHJA PERHEELTÄ',
      balloon: 'VOITA PERHEHAASTE', cap: 'VOITA 2 PERHEHAASTETTA', viking: 'VOITA 4 PERHEHAASTETTA', halo: 'VOITA 8 PERHEHAASTETTA',
    },
  },
  push: {
    hello: 'Ilmoitukset ovat päällä. Kutsun sinua, kun tarvitsen jotain!',
    hatched: 'Kuoriuduin! Tule tervehtimään.',
    grown: 'Olen kasvanut! Tule katsomaan.',
    hungry: 'Minulla on nälkä! Saisinko ruokaa?',
    sad: 'Minulla on tylsää. Leikitäänkö?',
    dirty: 'Täällä alkaa olla sotkuista. Siivotaanko?',
    sick: 'En voi hyvin. Tarvitsen lääkettä.',
    danger: 'Olen todella heikkona. Tule pian!',
    challenge: 'Perheemme voitti viikon haasteen! Tule juhlimaan.',
    visit: {
      play: (nick) => `${nick} kävi leikkimässä.`,
      flower: (nick) => `${nick} toi minulle kukan!`,
      cake: (nick) => `${nick} toi minulle kakun!`,
      ball: (nick) => `${nick} toi minulle pallon!`,
    },
  },
  notifyTrouble: {
    unsupported: 'Ilmoitukset eivät toimi täällä. Avaa peli kotinäytöltä. iPhonessa tarvitaan vähintään iOS 16.4.',
    blocked: 'Ilmoitukset on estetty. Salli ne Tamagotchalle puhelimen asetuksissa ja yritä sitten täällä uudelleen.',
    offline: 'Ilmoituksia ei saatu päälle. Tarkista verkkoyhteys ja yritä uudelleen.',
  },
  familyInvite: (code, link) =>
    `Liity Tamagotcha-perheeseemme! Lisää peli kotinäytölle: ${link} Valitse sitten LISÄÄ > PERHE ja kirjoita koodi ${code}`,
  away: {
    title: 'POISSA OLLESSASI',
    duration: (d, h, m) => (d ? `${d} PV ${h} H` : h ? `${h} H ${m} MIN` : `${m} MIN`),
    slept: (hours) => `NUKKUI ${hours} H`,
    sick: 'SAIRASTUI!', hungry: 'ON NÄLKÄINEN', missed: 'IKÄVÖI SINUA', fine: 'KAIKKI HYVIN',
    poops: (n) => (n > 1 ? `${n} KAKKAA` : '1 KAKKA'),
  },
  album: {
    title: 'ALBUMI', past: (generation) => `LEMMIKKI NRO ${generation}`,
    named: (name, generation) => `${name}, NRO ${generation}`,
    end: (n, cause) => `${paivaa(n)}, ${cause === 'age' ? 'VANHUUS' : 'HEITTEILLÄ'}`,
  },
  stats: {
    title: 'VOINTI', about: 'TIEDOT',
    bars: { hunger: 'RUOKA', happy: 'ILO', energy: 'VIRTA', hygiene: 'PUHTAUS', health: 'TERVEYS', discipline: 'TAVAT' },
    rows: { name: 'NIMI', stage: 'VAIHE', age: 'IKÄ', grows: 'KASVAA', number: 'NUMERO' },
    grown: 'ON AIKUINEN', notSoon: 'EI VIELÄ', inAWhile: 'MYÖHEMMIN', soon: 'PIAN', anyMoment: 'IHAN KOHTA',
  },
  result: { win: 'VOITIT!', lose: 'HÄVISIT', score: (n) => `PISTEET ${n}`, best: 'UUSI ENNÄTYS!', first: 'PERHEEN PARAS!' },

  games: {
    'left-right': { title: 'VASEN/OIKEA', help: ['KUMMALLE PUOLELLE', 'LEMMIKKI KÄÄNTYY?', 'A: VASEN  C: OIKEA', 'VOITTO: 3 OIKEIN'] },
    rps: { title: 'KPS', help: ['KIVI, PAPERI, SAKSET!', 'A: KIVI  B: PAPERI', 'C: SAKSET', 'VOITTO: 3 ERÄÄ'] },
    'stop-bar': { title: 'PYSÄYTÄ', help: ['PYSÄYTÄ OSOITIN', 'TUMMALLE ALUEELLE', 'MIKÄ TAHANSA NAPPI', 'VOITTO: 5 OSUMAA'] },
    catch: { title: 'NAPPAA', help: ['NAPPAA RUOAT,', 'VÄISTÄ KAKAT!', 'A: VASEN  C: OIKEA', 'VOITTO: 10 RUOKAA'] },
    jump: { title: 'HYPPY', help: ['HYPPÄÄ KAKTUSTEN YLI!', 'MIKÄ TAHANSA NAPPI', 'VOITTO: 8 KAKTUSTA'] },
    memory: { title: 'MUISTI', help: ['TOISTA ÄÄNET', 'SAMASSA JÄRJESTYKSESSÄ', 'NAPIT A, B JA C', 'VOITTO: 5 KIERROSTA'] },
  },
  play: {
    right: 'OIKEIN', yes: 'JES!', nope: 'EIPÄS', slow: 'LIIAN HIDAS', which: 'KUMPI?', watch: 'KATSO', yourTurn: 'SINUN VUOROSI',
    you: 'SINÄ', pet: 'LEMMIKKI', choose: 'VALITSE!', roundWon: 'SINUN PISTE!', roundLost: 'LEMMIKIN PISTE!', tie: 'TASAPELI',
    streak: 'PUTKI', hit: 'OSUMA!', miss: 'OHI!',
  },

  card: { hatching: 'KUORIUTUU PIAN', today: 'KUORIUTUI TÄNÄÄN', old: (n) => `${paivaa(n)} VANHA` },
  shareText: {
    egg: 'Pikselilemmikkini kuoriutuu pian! Kasvata omasi:',
    today: (name) => `Pikselilemmikkini${name && ` ${name}`} kuoriutui tänään! Kasvata omasi:`,
    old: (name, n) => `Pikselilemmikkini${name && ` ${name}`} on ${paivaa(n).toLowerCase()} vanha! Kasvata omasi:`,
    alt: 'Kuvassa ovat myös sen parhaat pelitulokset.',
  },

  say: {
    dead: 'Lemmikkisi on kuollut. Paina B, niin saat uuden munan.',
    egg: 'Muna kuoriutuu pian.',
    selected: (item) => ` Valittu: ${item}.`,
    pet: (stage, name, facts) => `${name || 'Lemmikkisi'} (${stage}): ${facts || 'kaikki hyvin'}.`,
    asleep: 'nukkuu', sick: 'kipeä', tantrum: 'kiukuttelee', hungry: 'nälkäinen', unhappy: 'surullinen', tired: 'väsynyt',
    poops: (n) => (n > 1 ? `${n} kakkaa siivottavana` : '1 kakka siivottavana'),
    menu: (title, item) => `Valikko ${title}: ${item}`,
    eating: 'Syö.', cleaning: 'Siivotaan.', hatched: 'Se kuoriutui!', grew: 'Se kasvoi!',
    record: (game, score) => `Uusi ennätys pelissä ${game}: ${score}!`,
    away: (duration, lines) => `Poissa ollessasi, ${duration}: ${lines}. Paina nappia.`,
    about: (name, stage, age, grows) => `${name && `${name}. `}Vaihe ${stage}, ikä ${age}, kasvaa: ${grows}.`,
    help: (title, help) => `${title}. ${help}. Aloita painamalla B.`,
    helpStreak: ' Paina A, jos haluat pelata ensimmäiseen tappioon asti.',
    holidayHelp: (help) => `Loma. ${help} Lähde matkaan painamalla B.`,
    holiday: (name, days) => `${name || 'Lemmikkisi'} on lomalla rannalla, ${days}. B: kutsu kotiin.`,
    holidaySure: 'Vahvista painamalla B uudelleen.',
    newOutfit: (name) => `Uutta päälle pantavaa: ${name}. B: pue. C: ei nyt.`,
    visit: (pet, nick) => `${pet} on kylässä, omistaja ${nick}. A: leiki. B: anna lahja. C: hyvästele.`,
    playing: (title) => `Peli käynnissä: ${title}.`,
    result: (won, score, best) => `${won ? 'Voitit' : 'Hävisit'}. Pisteet ${score}.${best ? ' Uusi ennätys!' : ''}`,
  },

  ui: {
    switchLanguage: 'In English',
    buttonA: 'A: seuraava', buttonB: 'B: valitse', buttonC: 'C: takaisin',
    close: 'Sulje',
    backupTitle: 'Varmuuskopio',
    backupLabel: 'Lemmikkisi koodi. Sen avulla voit siirtää lemmikin toiseen laitteeseen tai selaimeen.',
    backupCopy: 'Kopioi koodi',
    restoreLabel: 'Palauta lemmikki liittämällä koodi tähän.',
    restore: 'Palauta',
    restoreSure: 'Kyllä, korvaa lemmikkini',
    restoreWarning: 'Tämä korvaa tämän laitteen lemmikin, pisteet ja albumin.',
    codeBad: 'Koodi ei toimi. Tarkista, että kopioit sen kokonaan.',
    copied: 'Kopioitu. Säilytä koodi varmassa paikassa.',
    copyYourself: 'Kopioi valittu koodi itse.',
    shareTitle: 'Jaa lemmikkisi',
    shareSend: 'Jaa',
    shareSave: 'Tallenna kuva',
    shareFile: 'lemmikki.png',
    shareFailed: 'Jakaminen ei onnistunut. Tallenna kuva sen sijaan.',
    notifyTitle: 'Ilmoitukset',
    notifyWhy: 'Lemmikkisi voi kutsua sinua, kun se tarvitsee hoitoa, on kasvanut tai on saanut vieraan. Ei koskaan yöllä, ja jokaisesta tarpeesta vain kerran.',
    notifyOn: 'Ota ilmoitukset käyttöön',
    notifyOff: 'Poista ilmoitukset käytöstä',
    notifyDone: 'Ilmoitukset ovat päällä. Ensimmäinen on jo matkalla.',
    notifyIsOn: 'Ilmoitukset ovat päällä.',
    notifyIsOff: 'Ilmoitukset ovat pois päältä.',
    notifyPrivacy: 'Palvelimelle kerrotaan lemmikkisi nimi ja milloin se tarvitsee sinua. Ne poistetaan, kun otat ilmoitukset pois käytöstä.',
    familyTitle: 'Perhe',
    familyWhy: 'Vertaa tuloksia perheen kanssa ja käy kylässä toisten lemmikkien luona.',
    familyNick: 'Nimimerkkisi (enintään 10 merkkiä)',
    familyCreate: 'Perusta uusi perhe',
    familyCode: 'Tai liity sukulaiselta saamallasi koodilla',
    familyJoin: 'Liity perheeseen',
    familyPrivacy: 'Perheesi näkee nimimerkkisi, tuloksesi sekä lemmikkisi nimen ja ulkonäön. Ne säilyvät perhepalvelimella, kunnes eroat perheestä.',
    familyInviteWhy: 'Anna tämä koodi sukulaisillesi. Kuka tahansa voi liittyä sillä.',
    familyShare: 'Lähetä kutsu',
    familyMembers: 'Jäsenet:',
    familyLeave: 'Eroa perheestä',
    familyLeaveSure: 'Kyllä, eroan perheestä',
    familyLeaveWarning: 'Tuloksesi katoavat perheestä. Lemmikkisi ja omat ennätyksesi säilyvät.',
    familyWait: 'Hetkinen…',
    familyCreated: 'Perhe on valmis. Lähetä koodi sukulaisillesi.',
    familyJoined: 'Tervetuloa perheeseen!',
    familyLeft: 'Olet eronnut perheestä.',
    familyCopied: 'Kutsu kopioitu. Liitä se viestiin.',
    nameTitle: 'Anna lemmikille nimi',
    nameLabel: 'Enintään 10 merkkiä.',
    nameSave: 'Tallenna nimi',
    later: 'Myöhemmin',
    nameBad: 'Kirjoita ainakin yksi kirjain tai numero.',

    installTitle: 'Lisää peli puhelimen kotinäytölle',
    installWhy: 'Tamagotchaa pelataan sovelluksena. Selaimessa lemmikkisi voi kadota, kun selain tyhjentää tietojaan.',
    installButton: 'Asenna sovellus',
    installed: 'Asennettu! Sulje selain ja avaa Tamagotcha kotinäytöltä.',
    installAlready: 'Onko peli jo asennettu? Sulje selain ja avaa Tamagotcha kotinäytöltä.',
    iosShare: 'Paina Jaa-painiketta. Jos et näe sitä, paina ensin •••.',
    iosAdd: 'Selaa alaspäin ja valitse ”Lisää Koti-valikkoon”.',
    iosConfirm: 'Jos näet valinnan, jolla sivu avataan verkkoappina, pidä se päällä. Paina ”Lisää”.',
    androidMenu: 'Paina selaimen kulmassa olevaa valikkoa ⋮.',
    androidAdd: 'Valitse ”Lisää aloitusnäytölle” tai ”Asenna sovellus”.',
    androidConfirm: 'Paina ”Asenna”.',
    openIt: 'Sulje selain ja avaa Tamagotcha kotinäytöltä.',
    desktop: 'Tämä on puhelinpeli. Avaa tämä osoite puhelimella:',
    inApp: 'Avasit pelin toisen sovelluksen sisällä, eikä sitä voi asentaa täältä. Kopioi linkki ja avaa se Safarissa tai Chromessa.',
    copyLink: 'Kopioi linkki',
    linkCopied: 'Linkki kopioitu.',
    moveTitle: 'Ota lemmikkisi mukaan',
    moveWhy: 'iPhonessa sovellus alkaa tyhjästä. Kopioi ensin lemmikkisi koodi ja liitä se, kun sovellus avautuu.',
    moveCopied: 'Kopioitu. Lisää nyt peli kotinäytölle.',
    browserAnyway: 'Pelaa silti selaimessa',
    browserWarning: 'Lemmikkisi voi kadota selaimesta, eikä se siirry sovellukseen itsestään.',
    browserSure: 'Ymmärrän, pelaan selaimessa',

    welcomeTitle: 'Tervetuloa!',
    welcomeWhy: 'Muna odottaa sinua. Se kuoriutuu viidessä minuutissa.',
    welcomeStart: 'Aloita uudella munalla',
    welcomeHave: 'Minulla on jo lemmikki',
    welcomePaste: 'Liitä lemmikkisi koodi tähän.',
    welcomeRestore: 'Tuo lemmikkini tänne',
  },
};

export const MESSAGES = { fi: FI, en: EN };
export type Language = keyof typeof MESSAGES;
export const LANGUAGE_NAMES: Record<Language, string> = { fi: 'SUOMI', en: 'ENGLISH' };

let language: Language = 'fi';
export const getLanguage = () => language;
export const setLanguage = (next: Language) => { language = next; };
/** The texts in the current language. */
export const t = (): Messages => MESSAGES[language];

/** Fills in the web page's own text. */
export function translatePage(): void {
  if (document.documentElement.lang === language) return;
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll<HTMLElement>('[data-t]')) {
    element.textContent = t().ui[element.dataset.t as UiKey];
  }
  for (const element of document.querySelectorAll<HTMLElement>('[data-t-label]')) {
    element.setAttribute('aria-label', t().ui[element.dataset.tLabel as UiKey]);
  }
}
