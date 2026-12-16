"use strict";
// What screen readers hear: the text HTMLActuator builds from the real game.
var test = require("node:test");
var assert = require("node:assert/strict");
var h = require("./helpers.js");
var HTMLActuator = require("../js/html_actuator.js");

function said(gm) { return HTMLActuator.describeMove(gm.grid, gm.actuator.meta); }

test.afterEach(h.restoreRandom);

test.describe("announcements", function () {
  test.it("a new game lists its two tiles", function () {
    var gm = h.game();
    assert.equal(gm.actuator.meta.action, "new");
    assert.equal(said(gm), "New game, 4 by 4. Tiles: 2 at row 1, column 1 and 2 at row 2, column 1. Press B to hear the board.");
  });

  test.it("a restored game gives the score", function () {
    var gm = h.game([[2, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], { state: { score: 36 } });
    assert.equal(said(gm), "Game restored, 4 by 4. Score 36. Press B to hear the board.");
  });

  test.it("a move names the direction and the new tile", function () {
    var gm = h.game([[0, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    gm.input.emit("move", h.DIR.left);
    assert.equal(said(gm), "Left. New 2 at row 2, column 1.");
  });

  test.it("a merge gives the merged value and the score", function () {
    var gm = h.game([[2, 2, 8, 8], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    gm.input.emit("move", h.DIR.left);
    assert.equal(said(gm), "Left. Merged 16, 4. Score 20. New 2 at row 2, column 1.");
  });

  test.it("a winning move says so", function () {
    var gm = h.game([[1024, 1024, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    gm.input.emit("move", h.DIR.left);
    assert.match(said(gm), /^Left\. Merged 2048\. Score 2048\. .*You win! Keep going, or try again\.$/);
  });

  test.it("the last move says game over and the final score", function () {
    var gm = h.game([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [0, 4, 2, 4]]);
    gm.input.emit("move", h.DIR.left);
    assert.equal(gm.over, true);
    assert.equal(said(gm), "Left. New 2 at row 4, column 4. Game over! Final score 0.");
  });

  test.it("a move that changes nothing announces nothing new", function () {
    var gm = h.game([[2, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    var calls = gm.actuator.calls.length;
    gm.input.emit("move", h.DIR.left);
    assert.equal(gm.actuator.calls.length, calls);
  });
});

test.describe("reading the board", function () {
  test.it("row by row, with empty cells", function () {
    var gm = h.game([[2, 0, 0, 4], [0, 0, 0, 0], [0, 8, 0, 0], [0, 0, 0, 2048]]);
    assert.equal(HTMLActuator.describeBoard(gm.grid),
      "Row 1: 2, empty, empty, 4. Row 2: empty, empty, empty, empty. " +
      "Row 3: empty, 8, empty, empty. Row 4: empty, empty, empty, 2048.");
  });

  test.it("the readBoard event reaches the actuator with the grid and score", function () {
    var gm = h.game([[2, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], { state: { score: 12 } });
    var got = null;
    gm.actuator.readBoard = function (grid, score) { got = [grid, score]; };
    gm.input.emit("readBoard");
    assert.equal(got[0], gm.grid);
    assert.equal(got[1], 12);
  });

  test.it("an actuator without readBoard is fine", function () {
    var gm = h.game();
    assert.doesNotThrow(function () { gm.input.emit("readBoard"); });
  });
});
