// Loads the browser scripts into Node with fake input, actuator and storage,
// so GameManager can be driven move by move.
"use strict";

function memoryStorage() {
  var data = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) { data[k] = String(v); },
    removeItem: function (k) { delete data[k]; },
    clear: function () { Object.keys(data).forEach(function (k) { delete data[k]; }); },
    keys: function () { return Object.keys(data); }
  };
}

global.window = global.window || { localStorage: memoryStorage() };
global.Tile = require("../js/tile.js");
global.Grid = require("../js/grid.js");
var GameManager = require("../js/game_manager.js");
var LocalStorageManager = require("../js/local_storage_manager.js");

function FakeInput() {
  this.events = {};
  FakeInput.last = this;
}
FakeInput.prototype.on = function (event, callback) {
  (this.events[event] = this.events[event] || []).push(callback);
};
FakeInput.prototype.emit = function (event, data) {
  (this.events[event] || []).forEach(function (cb) { cb(data); });
};

function FakeActuator() {
  this.calls = [];
  this.continued = 0;
  this.confirms = 0;
  this.cancels = 0;
}
FakeActuator.prototype.confirmRestart = function () { this.confirms++; };
FakeActuator.prototype.cancelRestartConfirm = function () { this.cancels++; };
FakeActuator.prototype.actuate = function (grid, metadata) {
  this.calls.push(metadata);
  this.meta = metadata;
};
FakeActuator.prototype.continueGame = function () { this.continued++; };

var DIR = { up: 0, right: 1, down: 2, left: 3 };
var KEYS = { bestScore: "2048-2:bestScore", gameState: "2048-2:gameState" };

/** Saved-state object from rows[y][x] (0 = empty). */
function stateFrom(rows, extra) {
  var size = rows.length;
  var cells = [];
  for (var x = 0; x < size; x++) {
    cells.push([]);
    for (var y = 0; y < size; y++) {
      var v = rows[y][x];
      cells[x].push(v ? { position: { x: x, y: y }, value: v } : null);
    }
  }
  var s = { grid: { size: size, cells: cells }, score: 0, over: false, won: false, keepPlaying: false };
  for (var k in extra || {}) s[k] = extra[k];
  return s;
}

/**
 * A GameManager on a clean storage. With rows, it starts from that board.
 * Math.random is fixed (default 0: spawns a 2 in the first free cell, x-major).
 */
function game(rows, opts) {
  opts = opts || {};
  if (!opts.keep) window.localStorage.clear(); // keep: reload the saved game
  if (opts.storage) Object.keys(opts.storage).forEach(function (k) { window.localStorage.setItem(k, opts.storage[k]); });
  if (rows) window.localStorage.setItem(opts.stateKey || KEYS.gameState, JSON.stringify(stateFrom(rows, opts.state)));
  setRandom(opts.random === undefined ? 0 : opts.random);
  var gm = new GameManager(4, FakeInput, FakeActuator, LocalStorageManager);
  gm.input = FakeInput.last;
  return gm;
}

var realRandom = Math.random;
function setRandom(v) { Math.random = typeof v === "function" ? v : function () { return v; }; }
function restoreRandom() { Math.random = realRandom; }

/** The board as rows[y][x] (0 = empty). */
function rows(gm) {
  var out = [];
  for (var y = 0; y < gm.size; y++) {
    out.push([]);
    for (var x = 0; x < gm.size; x++) {
      var t = gm.grid.cells[x][y];
      out[y].push(t ? t.value : 0);
    }
  }
  return out;
}

function tileCount(gm) {
  return rows(gm).reduce(function (n, r) { return n + r.filter(Boolean).length; }, 0);
}

module.exports = {
  GameManager: GameManager, LocalStorageManager: LocalStorageManager,
  FakeInput: FakeInput, FakeActuator: FakeActuator, DIR: DIR, KEYS: KEYS,
  game: game, rows: rows, tileCount: tileCount, stateFrom: stateFrom,
  setRandom: setRandom, restoreRandom: restoreRandom, memoryStorage: memoryStorage
};
