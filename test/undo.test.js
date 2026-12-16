"use strict";
var test = require("node:test");
var assert = require("node:assert/strict");
var h = require("./helpers.js");
var HTMLActuator = require("../js/html_actuator.js");

var DIR = h.DIR;
var EMPTY = [0, 0, 0, 0];

test.afterEach(h.restoreRandom);

test.describe("undo", function () {
  test.it("takes back a move: board and score", function () {
    var gm = h.game([[2, 2, 0, 0], EMPTY, EMPTY, EMPTY], { state: { score: 10 } });
    gm.input.emit("move", DIR.left);
    assert.equal(gm.score, 14);
    assert.equal(gm.actuator.meta.canUndo, true);

    gm.input.emit("undo");
    assert.deepEqual(h.rows(gm), [[2, 2, 0, 0], EMPTY, EMPTY, EMPTY]);
    assert.equal(gm.score, 10);
    assert.equal(gm.actuator.meta.action, "undo");
    assert.equal(gm.actuator.meta.canUndo, false);
    assert.equal(HTMLActuator.describeMove(gm.grid, gm.actuator.meta), "Undone. Score 10.");
  });

  test.it("goes back several moves, newest first", function () {
    var gm = h.game([[2, 0, 0, 0], EMPTY, EMPTY, EMPTY]);
    var boards = [h.rows(gm)];
    gm.input.emit("move", DIR.right); boards.push(h.rows(gm));
    gm.input.emit("move", DIR.down);  boards.push(h.rows(gm));
    gm.input.emit("move", DIR.left);
    gm.input.emit("undo"); assert.deepEqual(h.rows(gm), boards[2]);
    gm.input.emit("undo"); assert.deepEqual(h.rows(gm), boards[1]);
    gm.input.emit("undo"); assert.deepEqual(h.rows(gm), boards[0]);
  });

  test.it("with nothing to undo does nothing", function () {
    var gm = h.game([[2, 0, 0, 0], EMPTY, EMPTY, EMPTY]);
    var calls = gm.actuator.calls.length;
    gm.input.emit("undo");
    assert.equal(gm.actuator.calls.length, calls);
    assert.equal(gm.actuator.meta.canUndo, false);
  });

  test.it("a move that changes nothing isn't recorded", function () {
    var gm = h.game([[2, 0, 0, 0], EMPTY, EMPTY, EMPTY]);
    gm.input.emit("move", DIR.left);
    assert.equal(gm.history.length, 0);
  });

  test.it("works after game over, and the save comes back", function () {
    var gm = h.game([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [0, 4, 2, 4]]);
    gm.input.emit("move", DIR.left);
    assert.equal(gm.over, true);
    assert.equal(window.localStorage.getItem(h.KEYS.gameState), null);

    gm.input.emit("undo");
    assert.equal(gm.over, false);
    assert.deepEqual(h.rows(gm)[3], [0, 4, 2, 4]);
    assert.equal(gm.actuator.continued > 0, true);
    assert.ok(window.localStorage.getItem(h.KEYS.gameState));
  });

  test.it("undoing the winning move clears the win; the best score stays", function () {
    var gm = h.game([[1024, 1024, 0, 0], EMPTY, EMPTY, EMPTY]);
    gm.input.emit("move", DIR.left);
    assert.equal(gm.won, true);
    gm.input.emit("undo");
    assert.equal(gm.won, false);
    assert.equal(gm.score, 0);
    assert.equal(gm.storageManager.getBestScore(), 2048);
  });

  test.it("keeps at most undoLimit positions (50), dropping the oldest", function () {
    var gm = h.game([[2, 0, 0, 0], EMPTY, EMPTY, EMPTY]);
    assert.equal(gm.undoLimit, 50);
    gm.undoLimit = 3;
    var moves = 0, dirs = [DIR.right, DIR.down, DIR.left, DIR.up];
    for (var i = 0; i < 40 && !gm.over; i++) {
      var before = gm.actuator.calls.length;
      gm.input.emit("move", dirs[i % 4]);
      if (gm.actuator.calls.length > before) moves++;
    }
    assert.ok(moves > 3, "made " + moves + " moves");
    assert.equal(gm.history.length, 3);
    assert.equal(JSON.parse(window.localStorage.getItem("2048-2:undo")).length, 3);
  });

  test.it("survives a reload", function () {
    var gm = h.game([[2, 2, 0, 0], EMPTY, EMPTY, EMPTY]);
    gm.input.emit("move", DIR.left);
    var reloaded = h.game(null, { keep: true });
    assert.equal(reloaded.history.length, 1);
    reloaded.input.emit("undo");
    assert.deepEqual(h.rows(reloaded), [[2, 2, 0, 0], EMPTY, EMPTY, EMPTY]);
  });

  test.it("a broken saved history is ignored", function () {
    var gm = h.game([[2, 0, 0, 0], EMPTY, EMPTY, EMPTY], { storage: { "2048-2:undo": "{oops" } });
    assert.equal(gm.history.length, 0);
    var gm2 = h.game([[2, 0, 0, 0], EMPTY, EMPTY, EMPTY], { storage: { "2048-2:undo": JSON.stringify([{ grid: { size: 4 } }, h.stateFrom([[4, 0, 0, 0], EMPTY, EMPTY, EMPTY])]) } });
    assert.equal(gm2.history.length, 1);
  });

  test.it("New Game clears the history", function () {
    var gm = h.game([[2, 2, 0, 0], EMPTY, EMPTY, EMPTY]);
    gm.input.emit("move", DIR.left);
    gm.input.emit("restart");
    gm.input.emit("restart"); // the "Sure?" second press
    assert.equal(gm.history.length, 0);
    assert.equal(window.localStorage.getItem("2048-2:undo"), null);
  });

  test.it("undo cancels a pending New Game", function () {
    var gm = h.game([[2, 2, 0, 0], EMPTY, EMPTY, EMPTY]);
    gm.input.emit("move", DIR.left);
    gm.input.emit("restart");
    gm.input.emit("undo");
    assert.equal(gm.actuator.cancels, 1);
  });
});
