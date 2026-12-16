"use strict";
var test = require("node:test");
var assert = require("node:assert/strict");
var h = require("./helpers.js");
var HTMLActuator = require("../js/html_actuator.js");

var DIR = h.DIR;
var EMPTY = [0, 0, 0, 0];

test.afterEach(h.restoreRandom);

function size(gm) { return gm.grid.size; }

test.describe("board sizes", function () {
  test.it("picking 5x5 starts a 5x5 game and remembers the size", function () {
    var gm = h.game();
    gm.input.emit("resize", 5);
    assert.equal(gm.size, 5);
    assert.equal(size(gm), 5);
    assert.equal(h.tileCount(gm), 2);
    assert.equal(gm.actuator.meta.size, 5);
    assert.equal(window.localStorage.getItem("2048-2:size"), "5");
    assert.ok(window.localStorage.getItem("2048-2:gameState:5"));
    assert.equal(HTMLActuator.describeMove(gm.grid, gm.actuator.meta).indexOf("New game, 5 by 5. Tiles: "), 0);
  });

  test.it("each size keeps its own game; switching back restores it", function () {
    var gm = h.game([[2, 2, 0, 0], EMPTY, EMPTY, EMPTY]);
    gm.input.emit("move", DIR.left);
    var four = h.rows(gm), fourScore = gm.score;

    gm.input.emit("resize", 6);
    gm.input.emit("move", DIR.right);
    gm.input.emit("resize", 4);
    assert.deepEqual(h.rows(gm), four);
    assert.equal(gm.score, fourScore);
    assert.equal(gm.actuator.meta.action, "restored");
  });

  test.it("best scores and undo history are per size", function () {
    var gm = h.game([[2, 2, 0, 0], EMPTY, EMPTY, EMPTY]);
    gm.input.emit("move", DIR.left);
    assert.equal(gm.storageManager.getBestScore(), 4);
    gm.input.emit("resize", 5);
    assert.equal(gm.storageManager.getBestScore(), 0);
    assert.equal(gm.history.length, 0);
    gm.input.emit("resize", 4);
    assert.equal(gm.storageManager.getBestScore(), 4);
    assert.equal(gm.history.length, 1);
  });

  test.it("4x4 keeps the original storage keys", function () {
    var gm = h.game();
    assert.equal(gm.storageManager.gameStateKey, h.KEYS.gameState);
    assert.equal(gm.storageManager.bestScoreKey, h.KEYS.bestScore);
  });

  test.it("starts on the size saved last time", function () {
    var gm = h.game(null, { storage: { "2048-2:size": "3" } });
    assert.equal(size(gm), 3);
  });

  test.it("a bad saved size or a bad pick is ignored", function () {
    ["2", "7", "4.5", "x", ""].forEach(function (bad) {
      var gm = h.game(null, { storage: { "2048-2:size": bad } });
      assert.equal(size(gm), 4, "saved " + JSON.stringify(bad));
    });
    var gm = h.game();
    [2, 7, NaN, "big"].forEach(function (bad) { gm.input.emit("resize", bad); });
    assert.equal(size(gm), 4);
  });

  test.it("picking the current size does nothing", function () {
    var gm = h.game();
    var calls = gm.actuator.calls.length;
    gm.input.emit("resize", 4);
    assert.equal(gm.actuator.calls.length, calls);
  });

  test.it("a save of the wrong size isn't loaded", function () {
    var five = h.stateFrom([[2, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]);
    var gm = h.game(null, { storage: { "2048-2:gameState": JSON.stringify(five) } });
    assert.equal(size(gm), 4);
    assert.equal(gm.actuator.meta.action, "new");
  });

  test.it("moves work on 6x6", function () {
    var gm = h.game();
    gm.input.emit("resize", 6);
    gm.grid = new (require("../js/grid.js"))(6);
    var Tile = require("../js/tile.js");
    gm.grid.insertTile(new Tile({ x: 0, y: 5 }, 8));
    gm.grid.insertTile(new Tile({ x: 5, y: 5 }, 8));
    gm.input.emit("move", DIR.right);
    assert.equal(gm.grid.cells[5][5].value, 16);
    assert.equal(gm.score, 16);
  });

  test.it("3x3 is won at 512, 4x4 and up at 2048", function () {
    var gm = h.game();
    gm.input.emit("resize", 3);
    assert.equal(gm.winTarget(), 512);
    assert.equal(gm.actuator.meta.target, 512);
    var Grid = require("../js/grid.js"), Tile = require("../js/tile.js");
    gm.grid = new Grid(3);
    gm.grid.insertTile(new Tile({ x: 0, y: 0 }, 256));
    gm.grid.insertTile(new Tile({ x: 1, y: 0 }, 256));
    gm.input.emit("move", DIR.left);
    assert.equal(gm.won, true);
    gm.input.emit("resize", 5);
    assert.equal(gm.winTarget(), 2048);
  });

  test.it("switching size clears a showing message and a pending New Game", function () {
    var gm = h.game([[2, 2, 0, 0], EMPTY, EMPTY, EMPTY]);
    gm.input.emit("move", DIR.left);
    gm.input.emit("restart"); // armed: "Sure?"
    var continued = gm.actuator.continued;
    gm.input.emit("resize", 5);
    assert.equal(gm.actuator.cancels, 1);
    assert.equal(gm.actuator.continued, continued + 1);
  });
});
