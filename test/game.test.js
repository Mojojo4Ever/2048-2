"use strict";
var test = require("node:test");
var assert = require("node:assert/strict");
var h = require("./helpers.js");
var DIR = h.DIR;

test.afterEach(function () { h.restoreRandom(); });

test.describe("new game", function () {
  test.it("starts with two tiles of 2 or 4 and score 0", function () {
    h.setRandom(Math.random);
    var gm = h.game(null, { random: Math.random });
    assert.equal(h.tileCount(gm), 2);
    h.rows(gm).flat().filter(Boolean).forEach(function (v) { assert.ok(v === 2 || v === 4); });
    assert.equal(gm.score, 0);
  });

  test.it("spawns a 2 90% of the time and a 4 otherwise", function () {
    var gm = h.game([[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    h.setRandom(0.95);
    gm.addRandomTile();
    assert.equal(h.rows(gm)[3][3], 4); // 0.95 → last free cell, value 4
    h.setRandom(0.5);
    gm.addRandomTile();
    assert.equal(h.rows(gm).flat().filter(function (v) { return v === 2; }).length, 1);
  });
});

test.describe("moves and merges", function () {
  test.it("left: 2 2 merges into 4 and scores 4", function () {
    var gm = h.game([[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    gm.move(DIR.left);
    assert.deepEqual(h.rows(gm)[0], [4, 0, 0, 0]);
    assert.equal(gm.score, 4);
    assert.equal(h.tileCount(gm), 2, "one tile spawned");
  });

  test.it("2 2 2 2 becomes 4 4, not 8", function () {
    var gm = h.game([[2, 2, 2, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    gm.move(DIR.left);
    assert.deepEqual(h.rows(gm)[0], [4, 4, 0, 0]);
    assert.equal(gm.score, 8);
  });

  test.it("right: 2 2 4 4 becomes 0 0 4 8", function () {
    var gm = h.game([[2, 2, 4, 4], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    gm.move(DIR.right);
    assert.deepEqual(h.rows(gm)[0].slice(2), [4, 8]);
    assert.equal(gm.score, 12);
  });

  test.it("a freshly merged tile does not merge again in the same move", function () {
    var gm = h.game([[4, 2, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    gm.move(DIR.left);
    assert.deepEqual(h.rows(gm)[0], [4, 4, 0, 0]);
  });

  test.it("the tile nearest the wall merges first: 4 4 4 left → 8 4", function () {
    var gm = h.game([[4, 4, 4, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    gm.move(DIR.left);
    assert.deepEqual(h.rows(gm)[0], [8, 4, 0, 0]);
  });

  test.it("up and down move columns", function () {
    var gm = h.game([[0, 0, 0, 2], [0, 0, 0, 0], [0, 0, 0, 2], [0, 0, 0, 8]]);
    gm.move(DIR.up);
    var col = h.rows(gm).map(function (r) { return r[3]; });
    assert.deepEqual(col, [4, 8, 0, 0]);
    gm = h.game([[0, 2, 0, 0], [0, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    gm.move(DIR.down);
    assert.equal(h.rows(gm)[3][1], 4);
  });

  test.it("a move that changes nothing spawns nothing and does not redraw", function () {
    var gm = h.game([[2, 4, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    var draws = gm.actuator.calls.length;
    gm.move(DIR.left);
    gm.move(DIR.up);
    assert.equal(h.tileCount(gm), 2);
    assert.equal(gm.actuator.calls.length, draws);
  });
});

test.describe("win and game over", function () {
  test.it("making 2048 wins and blocks moves until keep playing", function () {
    var gm = h.game([[1024, 1024, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    gm.move(DIR.left);
    assert.equal(gm.won, true);
    assert.equal(gm.isGameTerminated(), true);
    assert.equal(gm.actuator.meta.terminated, true);
    var before = JSON.stringify(h.rows(gm));
    gm.move(DIR.right);
    assert.equal(JSON.stringify(h.rows(gm)), before, "moves blocked");
    gm.input.emit("keepPlaying");
    assert.equal(gm.isGameTerminated(), false);
    gm.move(DIR.right);
    assert.notEqual(JSON.stringify(h.rows(gm)), before, "moves work again");
  });

  test.it("a full board with no merges is game over and the save is removed", function () {
    var v = 8, board = [];
    for (var y = 0; y < 4; y++) { board.push([]); for (var x = 0; x < 4; x++) { board[y].push(v); v *= 2; } }
    board[3][3] = 0; // one gap; moving right fills (0,3) with a 2
    var gm = h.game(board);
    gm.move(DIR.right);
    assert.equal(gm.over, true);
    assert.equal(gm.actuator.meta.over, true);
    assert.equal(window.localStorage.getItem(h.KEYS.gameState), null);
  });

  test.it("a full board with a possible merge is not over", function () {
    var gm = h.game([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 4]]);
    assert.equal(gm.movesAvailable(), true);
    gm = h.game([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]]);
    assert.equal(gm.movesAvailable(), false);
  });
});

test.describe("saving", function () {
  test.it("a game in progress is restored with its board and score", function () {
    var gm = h.game([[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    gm.move(DIR.left);
    var board = h.rows(gm);
    var again = new h.GameManager(4, h.FakeInput, h.FakeActuator, h.LocalStorageManager);
    assert.deepEqual(h.rows(again), board);
    assert.equal(again.score, 4);
  });

  test.it("the best score is kept across games", function () {
    var gm = h.game([[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    gm.move(DIR.left);
    assert.equal(Number(gm.storageManager.getBestScore()), 4);
    gm.input.emit("restart");
    gm.input.emit("restart"); // a game in progress needs a second press
    assert.equal(gm.score, 0);
    assert.equal(gm.actuator.meta.bestScore, 4);
  });

  test.it("restart starts a new two-tile game", function () {
    var gm = h.game([[2, 4, 8, 16], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], { state: { score: 0 } });
    gm.input.emit("restart");
    gm.input.emit("restart");
    assert.equal(h.tileCount(gm), 2);
    assert.equal(gm.score, 0);
  });

  test.it("falls back to in-memory storage when localStorage throws", function () {
    var real = window.localStorage;
    window.localStorage = { setItem: function () { throw new Error("blocked"); }, removeItem: function () {} };
    try {
      var sm = new h.LocalStorageManager();
      assert.equal(sm.storage, window.fakeStorage);
    } finally {
      window.localStorage = real;
    }
  });
});
