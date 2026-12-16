window.fakeStorage = {
  _data: {},

  setItem: function (id, val) {
    return this._data[id] = String(val);
  },

  getItem: function (id) {
    return this._data.hasOwnProperty(id) ? this._data[id] : undefined;
  },

  removeItem: function (id) {
    return delete this._data[id];
  },

  clear: function () {
    return this._data = {};
  }
};

// Keys are namespaced: every GitHub Pages project site of one user shares a
// single origin, so plain "bestScore"/"gameState" could clash with another
// page's data.
function LocalStorageManager() {
  this.bestScoreKey     = "2048-2:bestScore";
  this.gameStateKey     = "2048-2:gameState";
  this.undoKey          = "2048-2:undo";
  this.sizeKey          = "2048-2:size";

  var supported = this.localStorageSupported();
  this.storage = supported ? window.localStorage : window.fakeStorage;

  this.migrateLegacyKeys();
}

LocalStorageManager.legacyKeys = { bestScore: "bestScore", gameState: "gameState" };

// Copy saves from the old un-namespaced keys once, if they look like ours.
// The old keys are left alone: another page on this origin may own them.
LocalStorageManager.prototype.migrateLegacyKeys = function () {
  var legacy = LocalStorageManager.legacyKeys;

  if (this.storage.getItem(this.bestScoreKey) == null) {
    var best = this.parseScore(this.storage.getItem(legacy.bestScore));
    if (best > 0) this.storage.setItem(this.bestScoreKey, best);
  }

  if (this.storage.getItem(this.gameStateKey) == null) {
    var state = this.parseState(this.storage.getItem(legacy.gameState));
    if (state) this.storage.setItem(this.gameStateKey, JSON.stringify(state));
  }
};

LocalStorageManager.prototype.parseScore = function (value) {
  var score = Number(value);
  return value != null && isFinite(score) && score > 0 ? Math.floor(score) : 0;
};

// A saved game, or null if the text isn't a valid save
LocalStorageManager.prototype.parseState = function (json) {
  if (!json) return null;

  var state;
  try {
    state = JSON.parse(json);
  } catch (error) {
    return null;
  }

  return LocalStorageManager.isValidState(state) ? state : null;
};

LocalStorageManager.isValidState = function (state) {
  if (!state || !state.grid || typeof state.score !== "number") return false;

  var size  = state.grid.size;
  var cells = state.grid.cells;
  if (size !== Math.floor(size) || size < 2 || size > 8) return false;
  if (!Array.isArray(cells) || cells.length !== size) return false;

  for (var x = 0; x < size; x++) {
    if (!Array.isArray(cells[x]) || cells[x].length !== size) return false;

    for (var y = 0; y < size; y++) {
      var tile = cells[x][y];
      if (tile === null) continue;

      var value = tile && tile.value;
      var isPowerOfTwo = value >= 2 && (value & (value - 1)) === 0;
      if (!isPowerOfTwo || !tile.position ||
          tile.position.x !== x || tile.position.y !== y) {
        return false;
      }
    }
  }

  return true;
};

LocalStorageManager.prototype.localStorageSupported = function () {
  var testKey = "test";

  try {
    var storage = window.localStorage;
    storage.setItem(testKey, "1");
    storage.removeItem(testKey);
    return true;
  } catch (error) {
    return false;
  }
};

// Each board size has its own save, undo history and best score. 4x4 keeps
// the original key names, so existing saves stay where they are.
LocalStorageManager.prototype.useSize = function (size) {
  var suffix = size === 4 ? "" : ":" + size;
  this.bestScoreKey = "2048-2:bestScore" + suffix;
  this.gameStateKey = "2048-2:gameState" + suffix;
  this.undoKey      = "2048-2:undo" + suffix;
};

// The board size picked last time (3 to 6), or null
LocalStorageManager.prototype.getSize = function () {
  var value = this.storage.getItem(this.sizeKey);
  var size  = Number(value);
  return value != null && size >= 3 && size <= 6 && size === Math.floor(size) ? size : null;
};

LocalStorageManager.prototype.setSize = function (size) {
  this.storage.setItem(this.sizeKey, size);
};

// Best score getters/setters
LocalStorageManager.prototype.getBestScore = function () {
  return this.parseScore(this.storage.getItem(this.bestScoreKey));
};

LocalStorageManager.prototype.setBestScore = function (score) {
  this.storage.setItem(this.bestScoreKey, score);
};

// Game state getters/setters and clearing
// A broken save starts a new game instead of crashing the page
LocalStorageManager.prototype.getGameState = function () {
  return this.parseState(this.storage.getItem(this.gameStateKey));
};

LocalStorageManager.prototype.setGameState = function (gameState) {
  this.storage.setItem(this.gameStateKey, JSON.stringify(gameState));
};

LocalStorageManager.prototype.clearGameState = function () {
  this.storage.removeItem(this.gameStateKey);
};

// Undo history: a list of earlier saved games, oldest first. Anything that
// doesn't check out (or is for another board size) is dropped.
LocalStorageManager.prototype.getUndoHistory = function (size) {
  var list;
  try {
    list = JSON.parse(this.storage.getItem(this.undoKey));
  } catch (error) {
    return [];
  }
  if (!Array.isArray(list)) return [];

  return list.filter(function (state) {
    return LocalStorageManager.isValidState(state) &&
           (size === undefined || state.grid.size === size);
  });
};

LocalStorageManager.prototype.setUndoHistory = function (history) {
  try {
    this.storage.setItem(this.undoKey, JSON.stringify(history));
  } catch (error) {
    // Storage full: undo still works until the page is reloaded
  }
};

LocalStorageManager.prototype.clearUndoHistory = function () {
  this.storage.removeItem(this.undoKey);
};

// Let Node load this file for the tests (no effect in the browser).
if (typeof module !== "undefined" && module.exports) {
  module.exports = LocalStorageManager;
}
