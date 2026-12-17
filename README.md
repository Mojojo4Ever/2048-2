# 2048-2

A maintained fork of [2048](https://github.com/gabrielecirulli/2048) by Gabriele Cirulli: the same game, with bug fixes, tests and better phone and mouse support.

Join the numbers and get to the **2048** tile. Arrow keys (or WASD / vim keys) move the tiles. On a phone, swipe on the board; on a computer you can also drag with the mouse. When two tiles with the same number touch, they merge into one.

## Play

Open `index.html` in a browser. There's no build step and nothing to install.

### Install it and play offline

Served over https (GitHub Pages, for example) or from `localhost`, the game is an installable web app:

- The first visit stores the whole game (about 160 KB). After that it starts even with no connection.
- Browsers offer **Install** (Chrome and Edge: in the address bar or menu; Android: *Add to Home screen*; iPhone: *Share → Add to Home Screen*). It then opens in its own window, with its own icon.
- Updates arrive on their own. While online, files are refreshed in the background, and the next start uses them.

Opened straight from disk (`file://`), the game works the same but without the offline cache, which browsers only allow over http(s). To try it locally, run any static server, for example `npx serve` or `python -m http.server`, and open `http://localhost:…`.

### Android app

Each [release](https://github.com/Mojojo4Ever/2048-2/releases) has an APK (about 90 KB). It's the same game in a small app: it needs no permissions, never goes online, and follows the phone's dark mode. To install it, download the APK on the phone, open it, and allow installs from your browser or file manager when Android asks. Updates are installed the same way, over the old app, and your games and best scores are kept.

## What's different from the original

- **Asks before throwing a game away.** New Game and the R key on a game in progress show *Sure?* and need a second press within 3 seconds.
- **Winning on the very last move** shows *You win!* instead of *Game over!*.
- **Saves can't clash with other pages.** They're stored under `2048-2:` keys, which matters because all GitHub Pages sites of one account share storage. Saves from the old keys are picked up once. A broken save starts a new game instead of breaking the page.
- **One input path for touch, mouse and pen** (Pointer Events). Mouse dragging works, a second finger cancels a swipe, and the swipe distance scales with the board. A held arrow key moves once.
- **The board fits the screen.** It's full width on phones, it shrinks on short laptop screens, and big numbers like 131072 fit their tiles. The help text matches the device.
- **Leaner.** The polyfills, the appcache Rakefile, the old iPhone startup images and the EOT/SVG font copies are gone.
- **Undo** (button, U or Ctrl+Z), up to 50 moves back, kept across reloads.
- **Board sizes** 3×3 to 6×6, each with its own saved game, undo history and best score. On 3×3 the goal is the 512 tile.
- **Dark theme** that follows the system setting, or pick Light or Dark yourself.
- **Installable and offline**: a web app manifest and a service worker.
- **Android app**: a 90 KB APK with no permissions.
- **Tests** for the game rules and the input handling.

## Development

```
npm test
```

This runs the `node --test` suites in `test/` (Node 18+, no dependencies). They drive the real `GameManager` and input code with a fake input manager, a fake renderer, a fake DOM and in-memory storage. `test/helpers.js` builds a game from a board written as rows.

Layout of the code:

- `js/game_manager.js`: the rules (move, merge, spawn, win/lose, save)
- `js/grid.js`, `js/tile.js`: the board model
- `js/html_actuator.js`: draws the board with DOM elements and CSS classes
- `js/keyboard_input_manager.js`: keys, swipes and drags, and the buttons
- `js/local_storage_manager.js`: saved game and best score
- `style/main.scss` → `style/main.css`: the original styles. No Sass compiler is set up, so keep the two in step by hand.
- `style/fluid.css`: plain CSS loaded after `main.css` that sizes the board to the screen
- `sw.js` + `manifest.webmanifest`: offline cache and install details (icons in `meta/icons/`)
- `style/theme.css` + `js/theme.js`: the dark theme (`js/theme.js` runs in `<head>`, so there's no white flash)
- `android/`: the Android app around the web files

### Building the Android app

`android/` is a one-screen app (Kotlin, no libraries) that shows the game in a WebView. The build copies `index.html`, `js/` and `style/` into the app, so the web files stay the only copy of the game.

```
cd android
./gradlew assembleRelease
```

It needs JDK 17+ (the one in Android Studio works) and the Android SDK, found through `ANDROID_HOME` or `android/local.properties`. To sign the release, put the key's details in `android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). That file and `*.jks` are git-ignored. Without it the release build comes out unsigned. Every update has to be signed with the same key.

See [CONTRIBUTING.md](CONTRIBUTING.md) for how changes are made.

## Credits

- **Game:** [Gabriele Cirulli](https://github.com/gabrielecirulli/2048), with its many contributors. It was based on [1024 by Veewo Studio](https://apps.apple.com/us/app/1024/id823499224) and is conceptually similar to [Threes by Asher Vollmer](https://asherv.com/threes/).
- **Font:** Clear Sans by Intel, under the Apache License 2.0.

## License

MIT. See [LICENSE.txt](LICENSE.txt), which keeps the original copyright notice.
