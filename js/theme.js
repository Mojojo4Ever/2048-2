// Colour theme: "auto" follows the system's light/dark setting; "light" or
// "dark" is the player's own choice. Loaded in <head>, so the right colours
// are set before the page is drawn (no white flash in dark mode).
(function () {
  var KEY = "2048-2:theme";

  function resolve(pref, systemDark) {
    if (pref === "light" || pref === "dark") return pref;
    return systemDark ? "dark" : "light";
  }

  // Let Node test resolve() (no effect in the browser)
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { resolve: resolve, key: KEY };
    if (typeof window === "undefined" || !window.document) return;
  }

  var media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function stored() {
    try {
      var value = window.localStorage.getItem(KEY);
      return value === "light" || value === "dark" ? value : "auto";
    } catch (error) {
      return "auto";
    }
  }

  // The browser's own bar (and an installed app's title bar) matches too
  var barColours = { light: "#faf8ef", dark: "#1f1c19" };

  function show(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    var bar = document.querySelector('meta[name="theme-color"]');
    if (bar) bar.setAttribute("content", barColours[theme]);
    // The Android app colours its status and navigation bars to match
    if (window.Android2048 && window.Android2048.setTheme) window.Android2048.setTheme(theme);
  }

  function apply() {
    show(resolve(stored(), media ? media.matches : false));
  }

  function set(pref) {
    try {
      if (pref === "light" || pref === "dark") window.localStorage.setItem(KEY, pref);
      else window.localStorage.removeItem(KEY);
    } catch (error) {
      // No storage: the choice lasts until the page is reloaded
      show(resolve(pref, media ? media.matches : false));
      return;
    }
    apply();
  }

  apply();

  // "auto" follows the system when it switches (e.g. at sunset)
  if (media) {
    if (media.addEventListener) media.addEventListener("change", apply);
    else if (media.addListener) media.addListener(apply);
  }

  // The picker in the toolbar
  document.addEventListener("DOMContentLoaded", function () {
    var select = document.querySelector(".theme-select");
    if (!select) return;

    select.value = stored();
    select.addEventListener("change", function () {
      set(select.value);
      var board = document.querySelector(".game-container");
      if (board && board.focus) board.focus(); // arrows play again
    });
  });
})();
