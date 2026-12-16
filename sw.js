// Offline support. The first visit stores the whole game; after that it
// starts from the cache, even with no connection. While online, every file
// is also fetched in the background and the cache updated, so a new version
// shows up on the next visit.
//
// Adding a file to the game? Add it to FILES (npm test checks this).
// Removing one? Also bump the version in CACHE, so old copies are dropped.

var CACHE = "2048-2-v1";

var FILES = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "favicon.ico",
  "meta/apple-touch-icon.png",
  "meta/icons/icon-192.png",
  "meta/icons/icon-512.png",
  "meta/icons/icon-maskable-512.png",
  "style/main.css",
  "style/fluid.css",
  "style/theme.css",
  "style/fonts/clear-sans.css",
  "style/fonts/ClearSans-Regular-webfont.woff",
  "style/fonts/ClearSans-Bold-webfont.woff",
  "js/theme.js",
  "js/keyboard_input_manager.js",
  "js/html_actuator.js",
  "js/grid.js",
  "js/tile.js",
  "js/local_storage_manager.js",
  "js/game_manager.js",
  "js/application.js"
];

// Let Node test the file list (no effect in the browser)
if (typeof module !== "undefined" && module.exports) {
  module.exports = { CACHE: CACHE, FILES: FILES };
}

if (typeof self !== "undefined" && self.addEventListener) {
  self.addEventListener("install", function (event) {
    event.waitUntil(
      caches.open(CACHE)
        .then(function (cache) { return cache.addAll(FILES); })
        .then(function () { return self.skipWaiting(); })
    );
  });

  // Drop this game's older caches. Other sites on the same origin (every
  // GitHub Pages project of one account shares it) keep theirs.
  self.addEventListener("activate", function (event) {
    event.waitUntil(
      caches.keys().then(function (keys) {
        return Promise.all(keys.filter(function (key) {
          return key.indexOf("2048-2-") === 0 && key !== CACHE;
        }).map(function (key) {
          return caches.delete(key);
        }));
      }).then(function () { return self.clients.claim(); })
    );
  });

  // Cache first, refreshed in the background
  self.addEventListener("fetch", function (event) {
    var request = event.request;
    if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

    event.respondWith(caches.open(CACHE).then(function (cache) {
      return cache.match(request, { ignoreSearch: true }).then(function (cached) {
        var network = fetch(request).then(function (response) {
          if (response && response.ok) cache.put(request, response.clone());
          return response;
        }).catch(function () {
          return cached || Response.error();
        });

        if (cached) {
          event.waitUntil(network.catch(function () {}));
          return cached;
        }
        return network;
      });
    }));
  });
}
