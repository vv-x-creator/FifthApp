import type { App } from '../app/app';
import { HelpScene, ListScene, type Scene } from '../app/scenes';
import { bodyOf, drawPet } from '../display/pet-view';
import { WIDTH, type Screen } from '../display/screen';
import { CROWN } from '../display/sprites';
import { GAMES, isUnlocked } from '../games';
import type { Button, MiniGame } from '../games/types';
import { t } from '../i18n';
import { DUEL_COINS, VISIT_HAPPY } from '../sim/config';
import { cheer, isAlive, type Pet } from '../sim/pet';
import type { FamilyClient } from './client';
import { guestPet } from './guest';
import { BOARDS, type BoardId, type Duel, type Member } from './protocol';

const FLOOR = 79;
/** Games where a score says who did better. */
const DUEL_GAMES = GAMES.filter((game) => (BOARDS as readonly string[]).includes(game.id));
export const duelGame = (duel: Duel): MiniGame | undefined => DUEL_GAMES.find((game) => game.id === duel.game);

/** Contests waiting for this player, and a way to start new ones. */
export function openDuels(app: App, family: FamilyClient, back: () => void): void {
  const words = t().duel;
  const refuse = (text: string) => {
    app.say(text);
    app.beep('refuse');
  };
  // Whatever is refused, never stay on a page that can't be left.
  back();
  if (app.onHoliday) return refuse(t().holiday.away);
  if (!family.knowsDuels) return refuse(t().family.offline);
  if (!family.relatives.length) return refuse(t().family.alone);
  if (!isAlive(app.pet)) return refuse(t().refusals['STILL AN EGG']);
  const again = () => openDuels(app, family, back);
  app.beep('confirm');
  app.go(new ListScene(app, words.menu, back, [
    ...family.duels.map(({ duel, from }) => ({
      label: from.nick,
      note: () => t().games[duelGame(duel)!.id].title,
      run: () => {
        if (!isUnlocked(duelGame(duel)!, app.pet.stage)) return refuse(t().notices.whenOlder);
        app.beep('confirm');
        app.go(new DuelScene(app, family, duel, from));
      },
    })),
    { label: words.fresh, run: () => chooseRival(app, family, again) },
  ]));
}

function chooseRival(app: App, family: FamilyClient, back: () => void): void {
  const refuse = (text: string) => {
    app.say(text);
    app.beep('refuse');
  };
  if (!family.relatives.length) return back(); // the last one left during the game
  app.beep('confirm');
  app.go(new ListScene(app, t().duel.who, back, family.relatives.map((member) => ({
    label: member.nick,
    note: () => (family.isDuelling(member) ? t().duel.waiting : member.card.away ? t().holiday.away : ''),
    run: () => {
      const { stage, away } = member.card;
      if (family.isDuelling(member)) return refuse(t().duel.waiting);
      if (away) return refuse(t().holiday.away);
      if (stage === 'egg') return refuse(t().refusals['STILL AN EGG']);
      if (stage === 'dead') return refuse(t().refusals.GONE);
      const again = () => chooseRival(app, family, back);
      // Only what both of them can play. The youngest pets already have something in common.
      const games = DUEL_GAMES.filter((game) => isUnlocked(game, app.pet.stage) && isUnlocked(game, stage));
      app.beep('confirm');
      app.go(new ListScene(app, member.nick, again, games.map((game) => ({
        label: t().games[game.id].title,
        run: () => {
          let sent = false;
          app.go(new HelpScene(app, game, again, {
            done: (score) => {
              sent = score > 0;
              if (sent) family.challengeTo(member, game.id as BoardId, score);
            },
            next: () => {
              again();
              if (sent) app.say(t().duel.sent);
            },
          }));
        },
      }))));
    },
  }))));
}

/** A relative's score to beat. */
export class DuelScene implements Scene {
  private time = 0;

  constructor(private readonly app: App, private readonly family: FamilyClient, private readonly duel: Duel, private readonly from: Member) {}

  private get title(): string {
    return t().games[duelGame(this.duel)!.id].title;
  }

  press(button: Button): void {
    const { app, family, duel, from } = this;
    if (this.time < 600 || button === 'A') return;
    if (button === 'C') {
      app.beep('click');
      family.postpone(duel);
      return app.home();
    }
    app.beep('confirm');
    let mine = 0;
    app.go(new HelpScene(app, duelGame(duel)!, () => app.go(this), {
      done: (score) => {
        mine = score;
        family.answerDuel(duel, score);
      },
      next: () => app.go(new VerdictScene(app, from, mine, duel.score)),
    }));
  }

  tick(ms: number): void {
    this.time += ms;
  }

  draw(s: Screen): void {
    const words = t().duel;
    s.centered(this.from.nick, 3);
    s.centered(words.dares, 11);
    s.centered(this.title, 21, 2);
    s.centered(words.beat(this.duel.score), 35);
    s.rect(0, FLOOR, WIDTH, 1);
    const hop = Math.abs(Math.sin(this.time / 200)) * 4;
    drawPet(s, this.app.pet, 24, FLOOR, { look: 1, scale: 2 });
    drawPet(s, guestPet(this.from), 71, FLOOR - hop, { mood: 'happy', look: -1, scale: 2 });
    if (this.time > 600) s.centered(words.keys, 87);
  }

  describe(): string {
    return t().say.duel(this.from.nick, this.title, this.duel.score);
  }
}

/** Who did better. */
export class VerdictScene implements Scene {
  private time = 0;
  private readonly rival: Pet;

  constructor(private readonly app: App, private readonly member: Member, private readonly mine: number, private readonly theirs: number) {
    this.rival = guestPet(member);
    if (mine > theirs) app.update({ coins: app.save.coins + DUEL_COINS });
    app.setPet(cheer(app.pet, VISIT_HAPPY));
    if (mine > theirs) app.photograph('duel', [this.rival]);
    app.beep(mine >= theirs ? 'fanfare' : 'bad');
  }

  press(): void {
    if (this.time > 800) this.app.home();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  private get verdict(): string {
    const { mine, theirs, member } = this;
    return mine === theirs ? t().play.tie : mine > theirs ? t().duel.won : t().duel.lost(member.nick);
  }

  draw(s: Screen): void {
    const { mine, theirs, time } = this;
    s.centered(this.verdict, 3);
    if (mine > theirs) s.centered(t().life.coins(DUEL_COINS), 12);
    // Each on a step as high as they did.
    const side = (pet: Pet, x: number, wins: boolean, look: number) => {
      const step = FLOOR - (wins ? 8 : 3);
      s.frame(x - 19, step, 38, FLOOR - step + 1);
      const feet = step - (wins ? Math.abs(Math.sin(time / 170)) * 3 : 0);
      drawPet(s, { ...pet, worn: wins ? pet.worn.filter((item) => item === 'scarf' || item === 'shades') : pet.worn }, x, feet, { mood: wins ? 'happy' : 'neutral', look, scale: 2 });
      if (wins && mine !== theirs) s.sprite(CROWN, x - 4, feet - (bodyOf(pet)?.sprite.length ?? 0) * 2 - CROWN.length);
    };
    side(this.app.pet, 24, mine >= theirs, 1);
    side(this.rival, 71, theirs >= mine, -1);
    for (const [x, score] of [[24, mine], [71, theirs]] as const) s.text(String(score), x - String(score).length * 4 + 1, 20, 2);
    s.rect(0, FLOOR, WIDTH, 1);
    if (time > 800) s.centered(t().keys.any, 87);
  }

  describe(): string {
    return `${this.verdict} ${this.mine}-${this.theirs}`;
  }
}
