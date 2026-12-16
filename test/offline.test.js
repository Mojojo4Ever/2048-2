"use strict";
// The offline cache must hold every file the page needs, and only files
// that exist.
var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var sw = require("../sw.js");

var root = path.join(__dirname, "..");
var read = function (f) { return fs.readFileSync(path.join(root, f), "utf8"); };

function localRefs(html, attr) {
  var re = new RegExp("<(?:link|script)[^>]*\\s" + attr + "=\"([^\"]+)\"", "g"), out = [], m;
  while ((m = re.exec(html))) if (!/^(https?:)?\/\//.test(m[1])) out.push(m[1]);
  return out;
}

test.describe("offline cache", function () {
  test.it("lists every file that exists, once", function () {
    var seen = {};
    sw.FILES.forEach(function (f) {
      assert.ok(!seen[f], "listed twice: " + f); seen[f] = true;
      if (f !== "./") assert.ok(fs.existsSync(path.join(root, f)), "missing file: " + f);
    });
  });

  test.it("covers every stylesheet, script and icon in index.html", function () {
    var html = read("index.html");
    localRefs(html, "href").concat(localRefs(html, "src")).forEach(function (f) {
      assert.ok(sw.FILES.indexOf(f) !== -1, "index.html uses " + f + " but sw.js doesn't cache it");
    });
  });

  test.it("covers the fonts and the manifest's icons", function () {
    var css = read("style/fonts/clear-sans.css"), m, re = /url\("([^"]+)"\)/g;
    while ((m = re.exec(css))) assert.ok(sw.FILES.indexOf("style/fonts/" + m[1]) !== -1, "font " + m[1]);
    JSON.parse(read("manifest.webmanifest")).icons.forEach(function (icon) {
      assert.ok(sw.FILES.indexOf(icon.src) !== -1, "icon " + icon.src);
    });
  });

  test.it("caches every script in js/", function () {
    fs.readdirSync(path.join(root, "js")).forEach(function (f) {
      assert.ok(sw.FILES.indexOf("js/" + f) !== -1, "js/" + f);
    });
  });

  test.it("uses a cache name only this game's worker cleans up", function () {
    assert.match(sw.CACHE, /^2048-2-v\d+$/);
  });
});

test.describe("manifest", function () {
  test.it("has what browsers need to offer Install", function () {
    var m = JSON.parse(read("manifest.webmanifest"));
    assert.ok(m.name && m.short_name);
    assert.equal(m.start_url, "./");
    assert.equal(m.display, "standalone");
    var sizes = m.icons.filter(function (i) { return i.purpose !== "maskable"; }).map(function (i) { return i.sizes; });
    assert.ok(sizes.indexOf("192x192") !== -1 && sizes.indexOf("512x512") !== -1);
    assert.ok(m.icons.some(function (i) { return i.purpose === "maskable"; }));
  });

  test.it("icon files are PNGs of the stated size", function () {
    JSON.parse(read("manifest.webmanifest")).icons.forEach(function (icon) {
      var b = fs.readFileSync(path.join(root, icon.src));
      assert.equal(b.toString("ascii", 1, 4), "PNG", icon.src);
      assert.equal(b.readUInt32BE(16) + "x" + b.readUInt32BE(20), icon.sizes, icon.src);
    });
  });
});
