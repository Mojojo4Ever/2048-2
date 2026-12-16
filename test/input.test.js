"use strict";
// Drives the real KeyboardInputManager with a tiny fake DOM and fake
// pointer events.
var test = require("node:test");
var assert = require("node:assert/strict");
require("./helpers.js"); // sets up global.window
var KeyboardInputManager = require("../js/keyboard_input_manager.js");

function Target() { this.listeners = {}; }
Target.prototype.addEventListener = function (type, fn) {
  (this.listeners[type] = this.listeners[type] || []).push(fn);
};
Target.prototype.fire = function (type, props) {
  var event = Object.assign({ type: type, preventDefault: function () { this.prevented = true; } }, props);
  (this.listeners[type] || []).forEach(function (fn) { fn(event); });
  return event;
};

function setup(opts) {
  opts = opts || {};
  var board = new Target();
  board.clientWidth = opts.width || 500;
  var buttons = {};
  var win = new Target();
  win.localStorage = window.localStorage;
  if (opts.pointer !== false) win.PointerEvent = function () {};
  var doc = new Target();
  doc.querySelector = function (sel) { return (buttons[sel] = buttons[sel] || new Target()); };
  doc.getElementsByClassName = function () { return [board]; };
  global.window = win;
  global.document = doc;

  var input = new KeyboardInputManager();
  var moves = [], restarts = 0, keeps = 0;
  input.on("move", function (d) { moves.push(d); });
  input.on("restart", function () { restarts++; });
  input.on("keepPlaying", function () { keeps++; });
  return {
    input: input, board: board, win: win, doc: doc, buttons: buttons, moves: moves,
    restarts: function () { return restarts; }, keeps: function () { return keeps; },
    // a full gesture: down on the board, up on the window
    swipe: function (dx, dy, p) {
      p = Object.assign({ pointerId: 1, pointerType: "touch", isPrimary: true, button: 0 }, p);
      board.fire("pointerdown", Object.assign({ clientX: 100, clientY: 100 }, p));
      win.fire("pointerup", Object.assign({ clientX: 100 + dx, clientY: 100 + dy }, p));
    }
  };
}

var realWindow = global.window;
test.afterEach(function () { global.window = realWindow; delete global.document; });

test.describe("swipe maths", function () {
  test.it("threshold is 6% of the board, at least 16 px", function () {
    assert.equal(KeyboardInputManager.swipeThreshold(500), 30);
    assert.equal(KeyboardInputManager.swipeThreshold(200), 16);
    assert.equal(KeyboardInputManager.swipeThreshold(undefined), 16);
  });

  test.it("direction follows the longer axis", function () {
    var dir = KeyboardInputManager.swipeDirection;
    assert.equal(dir(40, 5, 16), 1);
    assert.equal(dir(-40, 5, 16), 3);
    assert.equal(dir(5, 40, 16), 2);
    assert.equal(dir(5, -40, 16), 0);
    assert.equal(dir(10, 10, 16), -1, "too short");
  });
});

test.describe("pointer gestures", function () {
  test.it("a touch swipe moves", function () {
    var s = setup();
    s.swipe(80, 0);
    s.swipe(0, -80);
    assert.deepEqual(s.moves, [1, 0]);
  });

  test.it("a mouse drag moves, a right-button drag does not", function () {
    var s = setup();
    s.swipe(-80, 0, { pointerType: "mouse" });
    s.swipe(80, 0, { pointerType: "mouse", button: 2 });
    assert.deepEqual(s.moves, [3]);
  });

  test.it("a pen drag moves", function () {
    var s = setup();
    s.swipe(0, 90, { pointerType: "pen" });
    assert.deepEqual(s.moves, [2]);
  });

  test.it("a drag shorter than the threshold does nothing", function () {
    var s = setup({ width: 500 }); // threshold 30
    s.swipe(25, 0);
    assert.deepEqual(s.moves, []);
    s.swipe(35, 0);
    assert.deepEqual(s.moves, [1]);
  });

  test.it("a drag that ends off the board still counts", function () {
    var s = setup();
    s.board.fire("pointerdown", { pointerId: 7, pointerType: "mouse", isPrimary: true, button: 0, clientX: 10, clientY: 10 });
    s.win.fire("pointerup", { pointerId: 7, pointerType: "mouse", clientX: 900, clientY: 20 });
    assert.deepEqual(s.moves, [1]);
  });

  test.it("a second finger cancels the swipe", function () {
    var s = setup();
    s.board.fire("pointerdown", { pointerId: 1, pointerType: "touch", isPrimary: true, clientX: 100, clientY: 100 });
    s.board.fire("pointerdown", { pointerId: 2, pointerType: "touch", isPrimary: false, clientX: 150, clientY: 100 });
    s.win.fire("pointerup", { pointerId: 2, pointerType: "touch", clientX: 150, clientY: 100 });
    s.win.fire("pointerup", { pointerId: 1, pointerType: "touch", clientX: 200, clientY: 100 });
    assert.deepEqual(s.moves, []);
    s.swipe(80, 0); // and the next swipe works again
    assert.deepEqual(s.moves, [1]);
  });

  test.it("pointercancel drops the gesture", function () {
    var s = setup();
    s.board.fire("pointerdown", { pointerId: 1, pointerType: "touch", isPrimary: true, clientX: 100, clientY: 100 });
    s.win.fire("pointercancel", { pointerId: 1, pointerType: "touch" });
    s.win.fire("pointerup", { pointerId: 1, pointerType: "touch", clientX: 200, clientY: 100 });
    assert.deepEqual(s.moves, []);
  });

  test.it("an up from another pointer is ignored", function () {
    var s = setup();
    s.board.fire("pointerdown", { pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, clientX: 100, clientY: 100 });
    s.win.fire("pointerup", { pointerId: 9, pointerType: "mouse", clientX: 200, clientY: 100 });
    assert.deepEqual(s.moves, []);
  });
});

test.describe("buttons and fallback", function () {
  test.it("buttons react to click only, once per tap", function () {
    var s = setup();
    var b = s.buttons[".restart-button"];
    assert.deepEqual(Object.keys(b.listeners), ["click"]);
    b.fire("click");
    s.buttons[".keep-playing-button"].fire("click");
    assert.equal(s.restarts(), 1);
    assert.equal(s.keeps(), 1);
  });

  test.it("without Pointer Events it falls back to touch events", function () {
    var s = setup({ pointer: false });
    assert.equal(s.board.listeners.pointerdown, undefined);
    var start = s.board.fire("touchstart", { touches: [{ clientX: 100, clientY: 100 }] });
    assert.equal(start.prevented, true);
    s.board.fire("touchend", { touches: [], changedTouches: [{ clientX: 100, clientY: 200 }] });
    assert.deepEqual(s.moves, [2]);
  });
});

test.describe("keys", function () {
  test.it("B asks to read the board; held B reads once", function () {
    var t = setup();
    var reads = 0;
    t.input.on("readBoard", function () { reads++; });
    t.doc.fire("keydown", { which: 66 });
    t.doc.fire("keydown", { which: 66, repeat: true });
    t.doc.fire("keydown", { which: 66, ctrlKey: true });
    assert.equal(reads, 1);
  });
});

test.describe("undo keys", function () {
  function count(t) { var n = { n: 0 }; t.input.on("undo", function () { n.n++; }); return n; }

  test.it("U, Ctrl+Z and Cmd+Z undo; held keys only once", function () {
    var t = setup(), u = count(t);
    t.doc.fire("keydown", { which: 85 });
    t.doc.fire("keydown", { which: 85, repeat: true });
    t.doc.fire("keydown", { which: 90, ctrlKey: true });
    t.doc.fire("keydown", { which: 90, metaKey: true });
    var held = t.doc.fire("keydown", { which: 90, ctrlKey: true, repeat: true });
    assert.equal(u.n, 3);
    assert.equal(held.prevented, true);
  });

  test.it("Ctrl+Shift+Z and plain Z do not undo", function () {
    var t = setup(), u = count(t);
    t.doc.fire("keydown", { which: 90, ctrlKey: true, shiftKey: true });
    t.doc.fire("keydown", { which: 90 });
    assert.equal(u.n, 0);
  });

  test.it("the Undo button undoes", function () {
    var t = setup(), u = count(t);
    t.buttons[".undo-button"].fire("click", {});
    assert.equal(u.n, 1);
  });

  test.it("keys typed into a select are left alone", function () {
    var t = setup(), u = count(t);
    var e = t.doc.fire("keydown", { which: 40, target: { tagName: "SELECT" } });
    t.doc.fire("keydown", { which: 85, target: { tagName: "SELECT" } });
    assert.equal(t.moves.length, 0);
    assert.equal(u.n, 0);
    assert.notEqual(e.prevented, true);
  });
});
