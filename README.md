# Tamagotcha

A pocket pixel pet in the style of the 90s keychain toys. Hatch an egg, look after what comes out, and
play minigames with it. It installs to a phone's home screen from the browser, and works offline.
There is no account or server: the pet is saved on the device. It speaks Finnish, or English from the settings.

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

## Controls

| Button | Keys | Does |
|---|---|---|
| A | Left arrow, A, 1 | Next |
| B | Down arrow, Enter, Space, B, 2 | Confirm |
| C | Right arrow, Escape, C, 3 | Back |

## Rules

- The egg hatches after 5 minutes. The pet is a baby for a couple of hours, a child until about day 2, a teen until about day 4, then an adult. Each pet grows at a slightly different pace.
- It lives 7 to 10 days. Good care gives a longer life. Care, manners, minigame wins and snacks decide which of three teens and six adults it becomes.
- Children and teens sometimes throw a tantrum: they call for you with nothing wrong. Scold them then to teach manners. A snack also stops it, but spoils them.
- It sleeps from 22:00 to 08:00, and its needs pause.
- It can die of neglect, but not from a single day away.
- You name the pet when it hatches, or later from the MORE menu (up to 10 characters).
- The MORE menu also has an album of forms and past pets, a picture of your pet to share, and settings: sound, shell colors, language, and a backup code for moving the pet.
- Minigames: Left/Right, Rock Paper Scissors and Stop It (from baby), Catch (from child), Jump and Memory (from teen).

All balance numbers are in `src/sim/config.ts`.

## Code

- `src/sim`: the pet's rules, with no browser code. Works out what happened while the app was closed.
- `src/display`: the 96x96 one-bit screen, font and sprites. `stage.ts` draws hatching, growing up, new high scores and dying over the whole page, timed by `moments.ts`.
- `src/games`: one module per minigame, all using the interface in `types.ts`. Add new ones to `index.ts`, and their texts to `i18n.ts`.
- `src/app`: menus, saving, sound, and the pages before the game (`start.ts`).
- `src/i18n.ts`: every text, in Finnish and English.

Saves on players' phones must keep working: give every new saved field a default in `parseSave` (`src/app/save.ts`).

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
