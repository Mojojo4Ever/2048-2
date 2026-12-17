# Contributing

This is a personal fork of [gabrielecirulli/2048](https://github.com/gabrielecirulli/2048). Changes go into this fork only; nothing is sent upstream.

## How changes are made

- Branch from `master`, one topic per branch, and open a pull request against `master` of this fork.
- Run `npm test` before opening the PR, and add tests for rule or input changes. `test/helpers.js` makes a game from a board written as rows, so most tests take a few lines.
- Check the change in a browser too, on a phone-sized window and on a desktop one.
- JavaScript: 2-space indentation, plain ES5 in `js/` (it loads as ordinary `<script>` tags), and a `module.exports` guard at the end of files the tests load. `.jshintrc` has the style settings.
- CSS: `style/main.css` is the stylesheet the page loads. `style/main.scss` is its source, but no Sass compiler is set up, so edit both the same way. Responsive sizing belongs in `style/fluid.css`.
- New file the page loads? Add it to `FILES` in `sw.js`, or it won't work offline (`npm test` checks this). Removed one? Also bump the version in `CACHE`. A file in a new folder must also be added to `WEB_FILES` in `android/app/build.gradle.kts`.
- Keep the MIT license and the credit to Gabriele Cirulli.
