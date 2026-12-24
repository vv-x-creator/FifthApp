import type { App } from '../app/app';
import type { Scene } from '../app/scenes';
import { WIDTH, type Screen } from '../display/screen';
import { HEART } from '../display/sprites';
import { t } from '../i18n';
import { FRIEND_HAPPY } from '../sim/config';
import { cheer, type Pet } from '../sim/pet';
import type { Bond, FamilyClient } from './client';
import { guestPet } from './guest';
import type { Member } from './protocol';
import { playAsFriends } from './scenes';

/** Two pets have met so often that they've become friends, or best friends. The friendship outlives any single pet. */
export class FriendScene implements Scene {
  private time = 0;
  private readonly guest: Pet;

  constructor(private readonly app: App, family: FamilyClient, member: Member, private readonly bond: Bond) {
    this.guest = guestPet(member);
    // Noted at once, so that it's celebrated only once.
    family.friendsNoted(member);
    app.setPet(cheer(app.pet, FRIEND_HAPPY));
    app.photograph(bond === 2 ? 'bestie' : 'friend', [this.guest]);
    app.beep('fanfare');
  }

  press(): void {
    if (this.time > 1500) this.app.home();
  }

  tick(ms: number): void {
    this.time += ms;
  }

  private get title(): string {
    return t().friends.titles[this.bond === 2 ? 1 : 0]!;
  }

  draw(s: Screen): void {
    const { time, bond } = this;
    s.centered(this.title, 4);
    s.centered(t().photos.taken, 12);
    playAsFriends(s, this.app.pet, this.guest, time, bond);
    for (let i = 0; i < bond * 2; i++) s.sprite(HEART, 6 + i * 26, 40 - ((time / 50 + i * 11) % 20));
    s.rect(0, 85, WIDTH, 11, false);
    if (time > 1500) s.centered(t().keys.any, 88);
  }

  describe(): string {
    return `${this.title} ${this.guest.name}`;
  }
}
