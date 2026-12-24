import { openGuest } from '../family/acts';
import { NewsScene } from '../family/family-news';
import { StoryScene } from '../family/story';
import { WallScene } from '../family/wall';
import { openRelatives } from '../family/scenes';
import { t } from '../i18n';
import type { App } from './app';
import { DailyScene } from './daily';
import { goOutside } from './home';
import { ListScene, type HomeScene, type ListItem } from './scenes';

/** B on the home screen: what matters just now, one press away. */
export function openShortcuts(app: App, home: HomeScene, back: () => void): void {
  const words = t();
  const { pet, family } = app;
  const { daily } = app.save;
  const again = () => openShortcuts(app, home, back);
  const awake = pet.sleep === 'awake';
  const care = (item: 'feed' | 'clean' | 'medicine' | 'sleep' | 'play'): ListItem => ({ label: words.quick[item], run: () => home.choose(item) });
  const left = daily.day === app.today ? daily.tasks.length - daily.done.length : 0;
  const wall: ListItem = { label: words.wall.title, note: () => (family?.wallUnread ? '!' : ''), run: () => { app.beep('confirm'); app.go(new WallScene(app, family!, again)); } };
  app.beep('confirm');
  app.go(new ListScene(app, words.quick.title, back, [
    ...(family?.visitors ?? []).map(({ member }) => ({ label: words.quick.with(member.nick), run: () => openGuest(app, family!, member, again) })),
    ...(family?.wallUnread ? [wall] : []),
    ...(family?.storyUnread ? [{ label: words.story.menu, note: () => '!', run: () => { app.beep('confirm'); app.go(new StoryScene(app, family, again)); } }] : []),
    ...(pet.sick ? [care('medicine')] : []),
    ...(pet.poops > 0 ? [care('clean')] : []),
    ...(awake && pet.hunger < 60 ? [care('feed')] : []),
    ...(awake && pet.energy < 30 ? [care('sleep')] : []),
    ...(awake ? [care('play')] : []),
    ...(left > 0 ? [{ label: words.daily.menu, note: () => `${daily.done.length}/${daily.tasks.length}`, run: () => { app.beep('confirm'); app.go(new DailyScene(app, again)); } }] : []),
    ...(family?.company.length ? [
      { label: words.family.visit, run: () => openRelatives(app, family, again) },
      ...(family.wallUnread ? [] : [wall]),
      { label: words.news.title, note: () => (family.unread ? '!' : ''), run: () => { app.beep('confirm'); app.go(new NewsScene(app, family, again)); } },
    ] : []),
    { label: words.home.goOut, note: () => (app.sky ? words.weather.degrees(app.sky.temp) : ''), run: () => goOutside(app, again) },
  ]));
}
