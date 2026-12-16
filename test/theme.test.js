"use strict";
var test = require("node:test");
var assert = require("node:assert/strict");
var theme = require("../js/theme.js");

test.describe("theme", function () {
  test.it("auto follows the system", function () {
    assert.equal(theme.resolve("auto", true), "dark");
    assert.equal(theme.resolve("auto", false), "light");
  });
  test.it("a chosen theme wins over the system", function () {
    assert.equal(theme.resolve("light", true), "light");
    assert.equal(theme.resolve("dark", false), "dark");
  });
  test.it("anything else counts as auto", function () {
    assert.equal(theme.resolve("purple", true), "dark");
    assert.equal(theme.resolve(null, false), "light");
  });
  test.it("is stored under a namespaced key", function () {
    assert.match(theme.key, /^2048-2:/);
  });
});
