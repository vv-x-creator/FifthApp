# Tamagotcha

A pocket pixel pet in the style of the 90s keychain toys. Hatch an egg, look after what comes out, and
play minigames with it. It installs to a phone's home screen from the browser, and works offline.
There are no accounts. The pet is saved on the device, with a locked copy on the family server in case the phone breaks. Players can join a family to compare scores and visit each other's pets. It speaks Finnish, or English from the settings.

## Run it

```sh
npm install
npm run dev
```

Add `?speed=60` to the address to raise a separate test pet at 60 times normal speed (a minute per second).
This also skips the pages before the game.

## First visit

In a browser, a page asks the player to add the game to the home screen, with steps for their phone. It comes back on every
visit, but can be passed. This matters most on iPhones, where the installed app can't see a pet raised in Safari: the page
gives a code for bringing it along. The egg's clock starts only once the game itself opens.

After the question about age comes a short introduction (`src/app/intro.ts`), the same for everyone. It can be read again in the settings.

After an update, the next start opens a present with everything new in it, a page for each thing (`src/app/whats-new.ts`). It's shown once, and can
be read again in SETTINGS > WHAT'S NEW. New players don't get it. To tell of something new, add a release to `src/app/releases.ts`, with words in `src/i18n.ts` and a picture.

## Controls

| Button | Keys | Does |
|---|---|---|
| A | Left arrow, A, 1 | Next |
| B | Down arrow, Enter, Space, B, 2 | Confirm. At home with nothing chosen: a quick menu of what the pet needs, visitors, visits and going out (`src/app/shortcuts.ts`) |
| C | Right arrow, Escape, C, 3 | Back |

## Rules

- The egg hatches after 5 minutes. The pet is a baby for a couple of hours, a child until about day 2, a teen until about day 4, then an adult. Each pet grows at a slightly different pace.
- It lives 7 to 10 days. Good care gives a longer life. Care, manners, minigame wins and snacks decide which of three teens and six adults it becomes.
- Children and teens sometimes throw a tantrum: they call for you with nothing wrong. Scold them then to teach manners. A snack also stops it, but spoils them.
- It sleeps from 22:00 to 08:00, and its needs pause.
- It can die of neglect, but only after about three days alone. One good visit a day keeps it well; playing matters as much as food.
- You name the pet when it hatches, or later from MORE > MY PET (up to 10 characters).
- The MORE menu has three small tasks for the day, the family, the home, the pet's own things (outfits, an album of photos, forms and past pets, its name, a picture to share, a holiday), and settings: sound, shell colors, language and backup.
- Minigames: Left/Right, Rock Paper Scissors and Stop It and Bubbles (from baby), Catch, Tower, Fishing, Worm and Sledging (from child), Jump, Memory and Rhythm (from teen). Left/Right and Rock Paper Scissors also have an endless mode: A on their help page.

All balance numbers are in `src/sim/config.ts`.

## Code

- `src/sim`: the pet's rules, with no browser code. Works out what happened while the app was closed.
- `src/display`: the 96x96 one-bit screen, font and sprites. `stage.ts` draws hatching, growing up, new high scores, the family's celebration, presents, holiday flights and dying over the whole page, timed by `moments.ts`.
- `src/games`: one module per minigame, all using the interface in `types.ts`. Add new ones to `index.ts`, and their texts to `i18n.ts`.
- `src/app`: menus, saving, sound, and the pages before the game (`start.ts`).
- `src/family`: the family menu, visits, and talking to the server. `protocol.ts` is what both sides agree on.
- `server`: the family server, a Cloudflare Worker with a D1 database.
- `src/home.ts`, `src/app/home.ts`, `src/display/room.ts`: furniture and garden: what there is, buying it, and drawing it.
- `src/i18n.ts`: every text, in Finnish and English.

Saves on players' phones must keep working: give every new saved field a default in `parseSave` (`src/app/save.ts`).

## Adult mode

Everyone is asked their age once. The save only remembers whether they are 18 or older, and the question can be answered again in the settings.
Nothing a child sees may hint that adults get more, or they'd have a reason to lie: the question, the settings and what happens after
answering are the same for everyone.
Adults can give chocolate, and a drink (glögi at Christmas, wine otherwise) to a fully grown pet. Too much chocolate makes it
sick for a while. A drunk pet staggers, the screen sways, games run faster, and the next morning it has a hangover, which water
and food shorten. None of this harms its health, and relatives never see it: `drunk`, `hangover`, `chocolate` and `upset`
are left out of everything the family gets. The player's own reminders do include
a few silly messages from a drunk pet (`forecastTexts`). The rules are in `src/sim/pet.ts`, the rest in `src/app/party.ts`.

A grown-up pet in adult mode also has a bar (PLAY > BAR), a taste for coffee, and an adult's troubles: Mondays, taxes on the first
visit of a month (a refund in December) and a midlife crisis at six days old. Coins are the same ones everybody has (see Home). Ventti gives the bank a small edge, less when it has been drinking, and darts always pay for a win, so nobody is stuck
without. Neither game is on the family's score lists or the shared picture, because that would tell children about them. Nothing
interrupts on the first day after the age question, for the same reason. The weekly pub quiz is played against made-up regulars
and not relatives, whose results would tell who is an adult. Its questions are in `src/app/quiz-questions.ts`. See `src/app/bar.ts` and `src/app/adult-life.ts`.

## Feasts

`src/app/seasons.ts` knows New Year, Valentine's Day, Shrovetide, Easter, Vappu, Mother's Day, Midsummer, the crayfish season, Halloween,
Father's Day and Independence Day, by the Finnish calendar. Each has its own food for every pet, and a drink in adult mode. Most also have a
postcard, and show at home (`drawFeast` in `src/app/antics.ts`). To add one, give it dates, a food and a drink.

## Parties

When visiting a relative's pet, B > PARTY throws a party, once a day per relative. From 30 December to 1 January it has a countdown
and fireworks. The server only passes on that there was a party. Each phone pours for its own pet: an adult is asked what to drink,
everyone else has juice without a question, so nobody learns from a party who is an adult. Older versions of the game are told of
an ordinary visit instead.

## Home

Every player earns coins: 3 for a won game, 1 for a lost one, and more from contests and surprises. They're play money, kept in the save, and can't be bought.
MORE > HOME > FURNISH spends them on wallpaper, furniture and a garden, where the pet can play. The home passes on to the next pet, and
relatives see it when they visit. The amount of coins is never sent to anyone.
Some decorations are sold only in their season, but can be used all year. In the garden, B grows a plant: it needs water on a few
different days, and missed days do no harm (`src/app/patch.ts`).

## Collection book

MORE > MY PET > ALBUM > COLLECTION has a page of fish, one of nature and one of souvenirs: 36 things in all (`src/book.ts`, pictures in `src/display/finds.ts`).
Fish come from the fishing game, some much more rarely than others, plants from the garden's harvest, finds from playing in the
garden, one a day, and souvenirs from trips. Whoever has two of something can give one to a relative, once a day to each. It travels as a postcard with the words
`gift:` and its name, so the server needs to know nothing about it, and a phone that doesn't know the thing keeps it until it's updated.

## Daily tasks

Three small things to do each day, for a few coins (`src/app/daily.ts`). They're picked from what the pet can do. Leaving them undone costs nothing.

## Photos

Big moments are kept in the album and can be shared. A photo is saved as a description and drawn again when looked at
(`src/photo.ts`, `src/app/photos.ts`), so it fits in the backup. There's room for 40; parties and won contests go first when it's full.

## Family tree

A new egg may inherit up to two traits from the pet before it, if that lived a full life (`inheritance` in `src/sim/pet.ts`). Each trait shows as a small
mark on the pet and helps it a little; none does harm. ALBUM > FAMILY TREE shows the generations.

Two adult pets that are best friends can share an egg: one player suggests it on a visit, and the other says yes or no (`src/family/news.ts`).
Then the next pet of each gets a trait from both, and the family tree shows the other parent. The present pets live on as before.

## Contests

FAMILY > CONTESTS plays a game and dares a relative to do better. They have one try, and both are told how it went
(`src/family/duel.ts`). Darts can't be chosen, because it would tell children about the bar.

## Surprises

Now and then something happens at home while the player lingers there: a shooting star, a lost hedgehog or a hungry bird, or
buried treasure. The day decides which, so opening the game again and again doesn't help. A pet that turns a week old gets
a birthday party. See `src/app/surprises.ts`.

## Sauna

MORE > HOME > SAUNA is for every pet. Throwing water raises the heat, and it cools by itself. Fifteen seconds between the two marks makes a
perfect sauna: joy, a clean pet, and less of a hangover. Above that it gets too much and ends at once, harmlessly. Then it's off
to the lake, or a hole in the ice from November to March. Beer is offered only in adult mode. See `src/app/sauna.ts`.

## Holiday

MORE > MY PET > HOLIDAY sends the pet to the beach. Its time stands still, with no needs, no ageing and no reminders, until it's called
home. There's no limit to how long or how often, but nobody can play with a pet that's away.

## Trips

MORE > HOME > TRIP sends the pet to Lapland, the islands or the city for three hours, once a day (`src/app/trip.ts`). It's a short holiday, so
nothing happens to the pet meanwhile. It sends a postcard halfway and brings a souvenir for the collection book. Called home early, it brings nothing.

## Pet sitting

MORE > MY PET > PET SITTING asks a relative to look after the pet. The owner's phone keeps the pet itself, on holiday: only its needs
(hunger, joy and so on) travel, and come back when it's fetched home. So it can always be fetched, even without a connection,
and is then as it left. In care it doesn't age, grow or die, and its health stops falling at 30. The relative's phone does the
looking after (`src/family/stay.ts`), and the server passes messages on. The first pet looked after earns the relative a chef's hat.

## Outfits

`src/outfits.ts` lists what can be worn, and `src/app/wardrobe.ts` how each is earned. That's worked out from the save alone, so
old deeds count, and a new outfit only needs a line in each, a drawing and its words. The Santa hat is given to everyone who
plays between 1 December and 6 January. Outfits belong to the player and pass on to the next pet.

## Family challenge

Each week the family has a goal: 12 won games for each relative who has played in the last two weeks, between 20 and 200 in all.
The server sets it when the week starts (Monday, Finnish winter time) and keeps it all week. Phones report how many games they
have won that week in total, never single wins, so repeating a report does no harm. When the goal is reached, everyone in the
family gets a celebration, and winning 1, 2, 4 and 8 weeks earns outfits.

## Friends

Pets that visit each other often enough become friends (4 visits) and then best friends (12), and play differently together. Each phone counts the
visits it made and received (`Bond` in `src/family/client.ts`), and the friendship passes on to the next pet.

## Shared yard

FAMILY > SHARED YARD is one long yard with a corner for every member (`src/family/yard.ts`, `src/yard.ts`). Each player decorates their own
corner with up to three things bought with coins, and can greet the others' pets. What's in a corner travels on the pet's card, so it
goes away with its owner. Pets can also play hide and seek there, or throw snowballs from December to February (`src/family/yard-game.ts`), and
water each other's plants: it makes up for a day without water. The yard is decorated for feasts. In the middle grows the family's tree, bigger with every weekly challenge and weekend work finished.

## Visitors

While someone visits, their pet walks onto the host's home screen, if the host has the game open. Phones ask the server every ten seconds, or every
two and a half while two players are together, who is there and whether there is any mail (`/here`, kept light on purpose), and a visitor stays for two minutes after its player has left. Gifts brought on
visits are kept in ALBUM > GIFTS (`src/app/gifts.ts`), the latest 60 of them. One can be put on display at home.

The host and the visitor can wave, have coffee and play, and each sees at once what the other does (`src/family/acts.ts`). The day's first moment
with someone makes the pet happier.

Besides the free flower, cake and ball, a visitor can bring one gift a day bought with coins, with a ready-made greeting (`src/gifts.ts`,
`src/family/present.ts`). These travel as postcards, so older versions leave them waiting until they're updated.

## The family's wall and drawings

FAMILY > WALL is where the family writes to each other (`src/family/wall.ts`, `server/wall.ts`): up to 60 characters written with the phone's
keyboard, a ready-made phrase, a picture or a drawing. The pet of whoever wrote it says it. Others can give it a heart, and one can remove one's own.
Friends from other families never see it. Posts are deleted after 30 days, web addresses are refused, and each player can post 40 a day. Posts aren't
encrypted on the server, and the window for writing says so. What the pixel font can't show is changed on the phone (`src/family/wall-text.ts`).

Drawings are 32×32 black and white pixels, packed into 171 letters (`src/art.ts`) and drawn with a finger in a window of their own
(`src/family/wall-window.ts`). They go on the wall, or as a gift to someone, one a day to each. Gifts travel as postcards with the text `d:`, and the
picture is deleted from the server once it has been received. They're kept in ALBUM > GIFTS and can be hung at home.

## Circus, egg hunt and vegetable garden

These are under the tree in the shared yard. In the circus (`src/family/circus.ts`) each relative's pet shows a trick, and one's own comes last. A pet's
card tells which trick, so the show also works offline. The day's first show gives joy and 5 coins.

From Palm Sunday to Easter Monday five eggs a day are hidden in the yard (`src/family/egg-hunt.ts`). Ten for each member, 60 at most, earn everyone a
golden egg worth 30 coins. The vegetable garden (`src/family/garden.ts`) is watered from April to June, once a day by each, and harvested from July to
September. Everyone gets 10, 25 or 50 coins, by how much it was watered: 20 times for each member is the most that counts. `server/yard.ts` counts both,
and forgets them when the year changes.

## The family's story

FAMILY > STORY is a story written together (`src/family/story.ts`, `server/story.ts`). The game gives the first words, and then each in turn adds a
sentence of up to 60 characters and, if they like, a picture. Nobody writes two pages in a row unless a day has passed without the others. After eight
pages the story is finished and the next one begins. The six latest finished ones are kept, and one can remove one's own pages. A finished story
can be saved or shared as one picture (`src/family/story-book.ts`), made on the phone. The rules for texts are
those of the wall, friends from other families never see it, and `/here` tells phones when somebody has gone on with it.

## Drawing contest

FAMILY > GOALS > DRAWING CONTEST gives everyone the same thing to draw each week (`src/family/contest.ts`, `server/contest.ts`). The 53 subjects
follow the seasons and are in `i18n.ts`, by the week of the year. A drawing goes on the wall like any other, so phones with an older game see it too,
and the server notes that it takes part. A new one replaces the player's earlier one. When the week has changed, the one with the most hearts is
framed, the earliest first if there's a tie: it hangs in the shared yard for a week, is shown once on every phone and earns its maker 20 coins.
Without any hearts nothing is framed. If its maker takes it off the wall or leaves, it's gone from the frame as well.

## Birthdays

SETTINGS > MY BIRTHDAY takes a day and a month, if the player wants to tell them. **The year is never asked, and no age is shown.** On the day the pets
throw a party with 30 coins, once a year (`src/family/feast.ts`). Relatives see the party on their own phones, can send a card or a drawing, and get
a notification at nine in the morning. FAMILY > GOALS > BIRTHDAYS lists everyone's, the next one first. Friends outside the family don't see them.
The server keeps the date until it's forgotten in the same window or the player leaves the family.

## Looking back at the year

From 30 December until the end of January the game shows the year once, page by page (`src/app/year.ts`): pets raised, records, goals, gifts and
visits, the collection and the best photo, and a card to share. From 26 December it's in MY PET > ALBUM, where it stays until the next one. Games and
visits have been counted only since this was added, so they're left out of the first year. Records and the collection are from the whole time.

## Family news

FAMILY > NEWS lists the last two weeks: visits, gifts, records, new and grown pets, new members and goals reached (`server/news.ts`,
`src/family/family-news.ts`). Friends from other families aren't in it.

## Weather

SETTINGS > WEATHER brings the real weather of Jyväskylä, Tampere or Helsinki into the garden, the shared yard and the window at home. It's off until
a town is chosen. The phone tells only the town to our own server, which asks the [Finnish Meteorological Institute's
open data](https://en.ilmatieteenlaitos.fi/open-data) (CC BY 4.0) at most twice an hour for each (`server/weather.ts`, `src/weather.ts`). Without an answer the last known weather stays for three hours.

## Tournament

The first whole week of each month has a tournament of three games (`cupGames` in `src/family/protocol.ts`, `src/family/cup.ts`). The best scores of
the week count: the first three places in each game give 5, 3 and 2 points, and the rest 1. The winner's trophy stands in the shared yard until the next one.

## Friends outside the family

The family window makes friend codes, which work once and for a week. Friends can visit, send postcards and gifts, and play contests and ball. They
see the pet's card and the nickname, but nothing of the rest of the family, and they can't look after each other's pets. Someone without a family can
start with a friend's code, and gets a family of one. Either one can end it.

## Music

`src/app/music.ts` has short melodies for the home, games, trips, the yard and feasts. SETTINGS > MUSIC turns them off and leaves the beeps. They're
silent while the pet sleeps or is ill, and in the games where one has to listen.

## Postcards

FAMILY > CARDS AND GAMES > POSTCARD sends a picture of your pet with one of a few ready-made greetings, once a day to each relative. A card can always be
answered. Nobody can write their own words, so nothing needs watching over. Greetings are in `src/family/greetings.ts`, some only in
their season; a phone that doesn't know one yet keeps it until it's updated.

## Ball

FAMILY > BALL throws a ball back and forth with a relative, whenever each has time. Catching it takes good timing, and the count goes
up with every throw. A miss starts from one again, but the best is remembered, and a ball never gets old. The server keeps one ball for
each pair and numbers the throws, so a throw sent twice counts once (`src/family/ball.ts`, `throwBall` in `server/worker.ts`).

## Tricks

MY PET > TRICKS teaches the pet six tricks (`src/tricks.ts`, `src/app/tricks.ts`). Each has a secret sign of a few button presses and takes three
lessons: the sign is on the screen during the first one, for a moment in the second, and has to be remembered in the last. A mistake costs nothing. There
are three lessons a day, and one takes as much out of the pet as a game. It does its tricks at home by itself, and can show them on a visit or to a
visitor, which both phones see at once. `src/display/tricks.ts` turns the pet's own pixels, so every body and hat works.

## Hobbies

From being a child, a pet takes up what the player does most with it: music, football, painting, gardening or fishing (`src/hobby.ts`).
It then keeps that for life, gets better at it in three steps, and shows it at home and to visitors. Things only adults do never count.

## Weekend work

Every other weekend, and always at Easter, the family builds something together (`weekendOf` in `src/family/protocol.ts`).
Every game played helps, won or lost, and everyone gets the same reward when it's finished.

## Backup

The phone sends a copy of the game to the server every couple of hours and when the game is closed. MORE > SETTINGS > BACKUP shows a
code of four everyday Finnish words (`src/app/code-words.ts`, never remove any) that brings it back on another phone, as it was when the copy was made. The code is made on the phone and
never sent: the copy is locked with it, and stored under a name worked out from it, so the server can neither read a copy nor tell whose
it is. Whether the player is an adult, and anything that would show it, is left out, so the new phone asks again. A pet lives on one phone: once
it has moved, the old phone gets a new code of its own. The player can stop the copying, which deletes the copy; copies untouched
for 400 days are deleted too. The game reminds of the code once, when the first copy has been made, and the player can send it to themselves. The 12-character
codes made before there were words still work, and can be swapped for words. The long `PET1-` codes from before still work, also without a connection. See `src/app/vault.ts` and
`server/backup.ts`.

## Family server

The game works fully without it, and hides the family menu unless `VITE_FAMILY_URL` is set when building. To try it here:

```sh
npm run family                                  # server on port 4174, forgets everything when stopped
VITE_FAMILY_URL=http://localhost:4174 npm run dev
```

It keeps nicknames, scores, numbers of games won and played for shared goals, visits, waves for a few minutes, two weeks of family news, 30 days of the family's wall, the story being written and the six before it, which drawings have been in the contest and the latest winners, birthdays without the year, this year's Easter eggs found and days the garden was watered, drawings on their way, contests, postcards, balls, friends, whose home a pet visited last, each pet's name, looks, hobby, home, yard, plant and circus trick, and the needs of pets in care, until the player leaves the family. It also keeps the locked backups. For phones with notifications on it
also keeps the browser's push address and the times of coming reminders, until they're turned off. Visits can't harm
a pet, and nothing a relative does changes what it becomes. The phone keeps scores and visits until they're delivered, so playing offline is fine.

`.github/workflows/server.yml` publishes it when `server` changes on `main`. It needs two repository secrets,
`CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` (permissions: Workers Scripts edit, D1 edit), and does nothing without them.
Then put the server's address in `.env.production` as `VITE_FAMILY_URL`. Phones update at their own pace, so the server must
keep understanding older versions of the game (phones tell theirs as `version`, and are only sent what they know), and `schema.sql` may only be added to.

Notifications: the phone works out when the pet will need something (`src/notify/forecast.ts`) and sends those times to the
server, which sends them as they come due (`server/notify.ts`, once a minute). The server makes its own signing keys on first
use and keeps them in the database. A phone gets at most three notifications a day, at least two hours apart, and the rest wait. Only a pet in
danger may exceed that, and questions about looking after a pet skip the two hours. News from relatives and friends (the wall, the story, visits,
gifts, contests and so on) comes in one message at six in the evening, unless the player has opened the game since. Run locally, it only prints what it would send.

## Test

```sh
npm test       # rules, minigames and menus
npm run e2e    # real browser, including offline
npm run build  # static site in dist/
```

The browser tests need `npx playwright install chromium`, or `CHROMIUM_PATH` set to an installed Chromium.

## Publish

Every push to `main` tests, builds and publishes the app to GitHub Pages (`.github/workflows/pages.yml`).
This needs **Settings > Pages > Source** set to **GitHub Actions** once.
