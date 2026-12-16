"use strict";
var test = require("node:test");
var assert = require("node:assert/strict");
var h = require("./helpers.js");
var DIR = h.DIR, KEYS = h.KEYS;

var realNow = Date.now;
test.afterEach(function () { h.restoreRandom(); Date.now = realNow; });

var EMPTY = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
var PROGRESS = [[2, 4, 8, 16], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];

test.describe("New Game / R asks before throwing a game away", function () {
  test.it("first press on a game in progress only asks", function () {
    var gm = h.game(PROGRESS);
    gm.input.emit("restart");
    assert.deepEqual(h.rows(gm)[0], [2, 4, 8, 16], "board kept");
    assert.equal(gm.actuator.confirms, 1);
  });

  test.it("second press within 3 s restarts and clears the prompt", function () {
    var t = 1000;
    Date.now = function () { return t; };
    var gm = h.game(PROGRESS);
    gm.input.emit("restart");
    t += 2900;
    gm.input.emit("restart");
    assert.equal(h.tileCount(gm), 2);
    assert.equal(gm.score, 0);
    assert.equal(gm.actuator.cancels, 1);
  });

  test.it("a second press after 3 s only asks again", function () {
    var t = 1000;
    Date.now = function () { return t; };
    var gm = h.game(PROGRESS);
    gm.input.emit("restart");
    t += 3100;
    gm.input.emit("restart");
    assert.deepEqual(h.rows(gm)[0], [2, 4, 8, 16]);
    assert.equal(gm.actuator.confirms, 2);
  });

  test.it("making a move cancels a pending New Game", function () {
    var gm = h.game([[2, 0, 0, 0], [0, 0, 0, 0], [4, 0, 0, 0], [0, 0, 0, 0]], { state: { score: 8 } });
    gm.input.emit("restart");
    gm.move(DIR.right);
    assert.equal(gm.actuator.cancels, 1);
    gm.input.emit("restart");
    assert.equal(gm.score, 8, "asks again instead of restarting");
  });

  test.it("a fresh game restarts at once", function () {
    var gm = h.game([[2, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 2]]);
    gm.input.emit("restart");
    assert.equal(gm.actuator.confirms, 0);
    assert.notDeepEqual(h.rows(gm)[3], [0, 0, 0, 2]);
  });

  test.it("Try again on the game-over or win message restarts at once", function () {
    var gm = h.game(PROGRESS, { state: { over: true, score: 100 } });
    gm.input.emit("restart");
    assert.equal(gm.actuator.confirms, 0);
    assert.equal(gm.score, 0);
    gm = h.game(PROGRESS, { state: { won: true, score: 100 } });
    gm.input.emit("restart");
    assert.equal(gm.actuator.confirms, 0);
    assert.equal(gm.score, 0);
  });
});

// Row 0 is 1024 1024 8 16; everything else is unique, so after the winning
// merge (and the spawned 2 at the right end) no move is left.
var LAST_MOVE_WIN = [
  [1024, 1024, 8, 16],
  [32, 64, 128, 256],
  [512, 4096, 8192, 16384],
  [32768, 65536, 131072, 262144]
];

test.describe("winning on the last possible move", function () {
  test.it("shows the win, not game over, and keeps the save", function () {
    var gm = h.game(LAST_MOVE_WIN);
    gm.move(DIR.left);
    assert.equal(gm.won, true);
    assert.equal(gm.over, true);
    var meta = gm.actuator.meta;
    assert.equal(meta.won && !meta.keepPlaying, true, "the actuator shows You win!");
    assert.notEqual(window.localStorage.getItem(KEYS.gameState), null, "save kept until the win is seen");
  });

  test.it("Keep going then shows game over and removes the save", function () {
    var gm = h.game(LAST_MOVE_WIN);
    gm.move(DIR.left);
    gm.input.emit("keepPlaying");
    var meta = gm.actuator.meta;
    assert.equal(meta.keepPlaying, true);
    assert.equal(meta.over, true);
    assert.equal(meta.terminated, true);
    assert.equal(window.localStorage.getItem(KEYS.gameState), null);
  });
});

test.describe("keepPlaying flag and Keep going action no longer share a name", function () {
  test.it("Keep going still works after the flag was set and reset", function () {
    var gm = h.game([[1024, 1024, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    gm.move(DIR.left);
    gm.input.emit("keepPlaying");
    assert.equal(typeof gm.keepPlaying, "boolean");
    assert.equal(typeof gm.keepGoing, "function");
    gm.input.emit("restart");
    gm.input.emit("restart");
    assert.equal(gm.keepPlaying, false);
    // win again in the same session
    gm.grid = new Grid(4);
    gm.grid.insertTile(new Tile({ x: 0, y: 0 }, 1024));
    gm.grid.insertTile(new Tile({ x: 1, y: 0 }, 1024));
    gm.move(DIR.left);
    assert.equal(gm.isGameTerminated(), true);
    gm.input.emit("keepPlaying");
    assert.equal(gm.isGameTerminated(), false);
  });
});

test.describe("storage", function () {
  test.it("uses namespaced keys only", function () {
    var gm = h.game([[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    gm.move(DIR.left);
    var keys = window.localStorage.keys();
    assert.ok(keys.indexOf(KEYS.bestScore) !== -1 && keys.indexOf(KEYS.gameState) !== -1);
    keys.forEach(function (k) { assert.match(k, /^2048-2:/); });
  });

  test.it("the best score is a number", function () {
    var gm = h.game([[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    gm.move(DIR.left);
    assert.equal(gm.storageManager.getBestScore(), 4);
    assert.equal(typeof gm.actuator.meta.bestScore, "number");
  });

  test.it("old saves are migrated once and the old keys are left alone", function () {
    var old = JSON.stringify(h.stateFrom(PROGRESS, { score: 40 }));
    var gm = h.game(null, { storage: { gameState: old, bestScore: "120" } });
    assert.deepEqual(h.rows(gm)[0], [2, 4, 8, 16]);
    assert.equal(gm.score, 40);
    assert.equal(gm.storageManager.getBestScore(), 120);
    assert.equal(window.localStorage.getItem("gameState"), old);
    assert.equal(window.localStorage.getItem("bestScore"), "120");
  });

  test.it("another page's data under the old keys is ignored", function () {
    var gm = h.game(null, { storage: { gameState: JSON.stringify({ level: 3, lives: 2 }), bestScore: "lots" } });
    assert.equal(h.tileCount(gm), 2, "a new game");
    assert.equal(gm.storageManager.getBestScore(), 0);
    assert.equal(window.localStorage.getItem(KEYS.bestScore), null, "nothing copied");
  });

  test.it("a corrupt save starts a new game instead of crashing", function () {
    ["{not json", JSON.stringify({ grid: { size: 4, cells: [] }, score: 0 }),
      JSON.stringify(h.stateFrom([[3, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]))
    ].forEach(function (bad) {
      var gm = h.game(null, { storage: (function () { var o = {}; o[KEYS.gameState] = bad; return o; })() });
      assert.equal(h.tileCount(gm), 2);
    });
  });

  test.it("isValidState accepts real saves and rejects broken ones", function () {
    var ok = h.stateFrom(PROGRESS);
    assert.equal(h.LocalStorageManager.isValidState(ok), true);
    var moved = JSON.parse(JSON.stringify(ok));
    moved.grid.cells[0][0].position = { x: 3, y: 3 };
    assert.equal(h.LocalStorageManager.isValidState(moved), false);
    assert.equal(h.LocalStorageManager.isValidState(null), false);
    assert.equal(h.LocalStorageManager.isValidState(h.stateFrom(EMPTY)), true);
  });
});
