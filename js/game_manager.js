function GameManager(size, InputManager, Actuator, StorageManager) {
  this.size           = size; // Size of the grid
  this.inputManager   = new InputManager;
  this.storageManager = new StorageManager;
  this.actuator       = new Actuator;

  // The board size picked last time, if any; each size has its own save
  var savedSize = this.storageManager.getSize ? this.storageManager.getSize() : null;
  if (savedSize) this.size = savedSize;
  if (this.storageManager.useSize) this.storageManager.useSize(this.size);

  this.startTiles     = 2;

  // New Game / R on a game in progress must be pressed twice within this time
  this.restartConfirmMs = 3000;
  this.restartArmedAt   = 0;

  // Undo keeps this many earlier positions (saved, so a reload keeps them)
  this.undoLimit = 50;
  this.history   = [];

  this.inputManager.on("move", this.move.bind(this));
  this.inputManager.on("restart", this.restart.bind(this));
  this.inputManager.on("keepPlaying", this.keepGoing.bind(this));
  this.inputManager.on("readBoard", this.readBoard.bind(this));
  this.inputManager.on("undo", this.undo.bind(this));
  this.inputManager.on("resize", this.changeSize.bind(this));

  this.setup();
}

// Restart the game. A game in progress asks for a second press first.
GameManager.prototype.restart = function () {
  if (this.needsRestartConfirm()) {
    var now = Date.now();
    if (!this.restartArmedAt || now - this.restartArmedAt > this.restartConfirmMs) {
      this.restartArmedAt = now;
      if (this.actuator.confirmRestart) {
        this.actuator.confirmRestart(this.restartConfirmMs);
      }
      return;
    }
  }

  this.disarmRestart();
  this.storageManager.clearGameState();
  this.storageManager.clearUndoHistory();
  this.actuator.continueGame(); // Clear the game won/lost message
  this.setup();
};

// Is there progress that a restart would throw away?
GameManager.prototype.needsRestartConfirm = function () {
  if (this.isGameTerminated()) return false; // the end message is showing
  var tiles = this.size * this.size - this.grid.availableCells().length;
  return this.score > 0 || tiles > this.startTiles;
};

GameManager.prototype.disarmRestart = function () {
  if (!this.restartArmedAt) return;
  this.restartArmedAt = 0;
  if (this.actuator.cancelRestartConfirm) this.actuator.cancelRestartConfirm();
};

// Keep playing after winning (allows going over 2048). Named keepGoing so it
// doesn't clash with the keepPlaying flag stored on the same object.
GameManager.prototype.keepGoing = function () {
  this.keepPlaying = true;
  this.actuator.continueGame(); // Clear the game won/lost message

  // Won and lost on the same move: now that the win was seen, show game over
  if (this.over) {
    this.action = "keepGoing";
    this.actuate();
  }
};

// Read the whole board aloud (screen readers), on request
GameManager.prototype.readBoard = function () {
  if (this.actuator.readBoard) this.actuator.readBoard(this.grid, this.score);
};

// Return true if the game is lost, or has won and the user hasn't kept playing
GameManager.prototype.isGameTerminated = function () {
  return this.over || (this.won && !this.keepPlaying);
};

GameManager.sizes = [3, 4, 5, 6];

// The tile that wins: 2048, but 512 on the small 3x3 board
GameManager.prototype.winTarget = function () {
  return this.size === 3 ? 512 : 2048;
};

// Switch board size. The game on the old size stays saved and comes back
// when that size is picked again.
GameManager.prototype.changeSize = function (size) {
  size = Number(size);
  if (GameManager.sizes.indexOf(size) === -1 || size === this.size) return;

  this.disarmRestart();
  this.size = size;
  this.storageManager.setSize(size);
  this.storageManager.useSize(size);

  this.actuator.continueGame(); // Clear the game won/lost message
  this.setup();
};

// Set up the game
GameManager.prototype.setup = function () {
  var previousState = this.storageManager.getGameState();
  if (previousState && previousState.grid.size !== this.size) previousState = null;

  // Reload the game from a previous game if present
  if (previousState) {
    this.restoreState(previousState);
    this.history = this.storageManager.getUndoHistory(this.size);
  } else {
    this.history     = [];
    this.storageManager.clearUndoHistory();
    this.grid        = new Grid(this.size);
    this.score       = 0;
    this.over        = false;
    this.won         = false;
    this.keepPlaying = false;

    // Add the initial tiles
    this.addStartTiles();
  }

  // What the actuator should announce
  this.action = previousState ? "restored" : "new";

  // Update the actuator
  this.actuate();
};

GameManager.prototype.restoreState = function (state) {
  this.grid        = new Grid(state.grid.size, state.grid.cells);
  this.score       = state.score;
  this.over        = state.over;
  this.won         = state.won;
  this.keepPlaying = state.keepPlaying;
};

// Take back the last move. Works after game over and after a win too; the
// best score stays as it is.
GameManager.prototype.undo = function () {
  if (!this.history.length) return;

  this.disarmRestart();
  this.restoreState(this.history.pop());
  this.storageManager.setUndoHistory(this.history);

  this.actuator.continueGame(); // Clear the game won/lost message
  this.action = "undo";
  this.actuate();
};

// Set up the initial tiles to start the game with
GameManager.prototype.addStartTiles = function () {
  for (var i = 0; i < this.startTiles; i++) {
    this.addRandomTile();
  }
};

// Adds a tile in a random position
GameManager.prototype.addRandomTile = function () {
  if (this.grid.cellsAvailable()) {
    var value = Math.random() < 0.9 ? 2 : 4;
    var tile = new Tile(this.grid.randomAvailableCell(), value);

    this.grid.insertTile(tile);
  }
};

// Sends the updated grid to the actuator
GameManager.prototype.actuate = function () {
  if (this.storageManager.getBestScore() < this.score) {
    this.storageManager.setBestScore(this.score);
  }

  // Clear the state when the game is over (game over only, not win). A win
  // on the last possible move is kept until the player has seen it.
  var showingWin = this.won && !this.keepPlaying;

  if (this.over && !showingWin) {
    this.storageManager.clearGameState();
  } else {
    this.storageManager.setGameState(this.serialize());
  }

  this.actuator.actuate(this.grid, {
    score:      this.score,
    over:       this.over,
    won:        this.won,
    keepPlaying: this.keepPlaying,
    bestScore:  this.storageManager.getBestScore(),
    terminated: this.isGameTerminated(),
    canUndo:    this.history.length > 0,
    size:       this.size,
    target:     this.winTarget(),
    action:     this.action,
    direction:  this.direction
  });

};

// Represent the current game as an object
GameManager.prototype.serialize = function () {
  return {
    grid:        this.grid.serialize(),
    score:       this.score,
    over:        this.over,
    won:         this.won,
    keepPlaying: this.keepPlaying
  };
};

// Save all tile positions and remove merger info
GameManager.prototype.prepareTiles = function () {
  this.grid.eachCell(function (x, y, tile) {
    if (tile) {
      tile.mergedFrom = null;
      tile.savePosition();
    }
  });
};

// Move a tile and its representation
GameManager.prototype.moveTile = function (tile, cell) {
  this.grid.cells[tile.x][tile.y] = null;
  this.grid.cells[cell.x][cell.y] = tile;
  tile.updatePosition(cell);
};

// Move tiles on the grid in the specified direction
GameManager.prototype.move = function (direction) {
  // 0: up, 1: right, 2: down, 3: left
  var self = this;

  if (this.isGameTerminated()) return; // Don't do anything if the game's over

  this.disarmRestart(); // playing on cancels a pending New Game

  var cell, tile;
  var before     = this.serialize(); // for undo, if this move does anything

  var vector     = this.getVector(direction);
  var traversals = this.buildTraversals(vector);
  var moved      = false;

  // Save the current tile positions and remove merger information
  this.prepareTiles();

  // Traverse the grid in the right direction and move tiles
  traversals.x.forEach(function (x) {
    traversals.y.forEach(function (y) {
      cell = { x: x, y: y };
      tile = self.grid.cellContent(cell);

      if (tile) {
        var positions = self.findFarthestPosition(cell, vector);
        var next      = self.grid.cellContent(positions.next);

        // Only one merger per row traversal?
        if (next && next.value === tile.value && !next.mergedFrom) {
          var merged = new Tile(positions.next, tile.value * 2);
          merged.mergedFrom = [tile, next];

          self.grid.insertTile(merged);
          self.grid.removeTile(tile);

          // Converge the two tiles' positions
          tile.updatePosition(positions.next);

          // Update the score
          self.score += merged.value;

          // The mighty 2048 tile
          if (merged.value === self.winTarget()) self.won = true;
        } else {
          self.moveTile(tile, positions.farthest);
        }

        if (!self.positionsEqual(cell, tile)) {
          moved = true; // The tile moved from its original cell!
        }
      }
    });
  });

  if (moved) {
    this.history.push(before);
    if (this.history.length > this.undoLimit) this.history.shift();
    this.storageManager.setUndoHistory(this.history);

    this.addRandomTile();

    if (!this.movesAvailable()) {
      this.over = true; // Game over!
    }

    this.action    = "move";
    this.direction = direction;
    this.actuate();
  }
};

// Get the vector representing the chosen direction
GameManager.prototype.getVector = function (direction) {
  // Vectors representing tile movement
  var map = {
    0: { x: 0,  y: -1 }, // Up
    1: { x: 1,  y: 0 },  // Right
    2: { x: 0,  y: 1 },  // Down
    3: { x: -1, y: 0 }   // Left
  };

  return map[direction];
};

// Build a list of positions to traverse in the right order
GameManager.prototype.buildTraversals = function (vector) {
  var traversals = { x: [], y: [] };

  for (var pos = 0; pos < this.size; pos++) {
    traversals.x.push(pos);
    traversals.y.push(pos);
  }

  // Always traverse from the farthest cell in the chosen direction
  if (vector.x === 1) traversals.x = traversals.x.reverse();
  if (vector.y === 1) traversals.y = traversals.y.reverse();

  return traversals;
};

GameManager.prototype.findFarthestPosition = function (cell, vector) {
  var previous;

  // Progress towards the vector direction until an obstacle is found
  do {
    previous = cell;
    cell     = { x: previous.x + vector.x, y: previous.y + vector.y };
  } while (this.grid.withinBounds(cell) &&
           this.grid.cellAvailable(cell));

  return {
    farthest: previous,
    next: cell // Used to check if a merge is required
  };
};

GameManager.prototype.movesAvailable = function () {
  return this.grid.cellsAvailable() || this.tileMatchesAvailable();
};

// Check for available matches between tiles (more expensive check)
GameManager.prototype.tileMatchesAvailable = function () {
  var self = this;

  var tile;

  for (var x = 0; x < this.size; x++) {
    for (var y = 0; y < this.size; y++) {
      tile = this.grid.cellContent({ x: x, y: y });

      if (tile) {
        for (var direction = 0; direction < 4; direction++) {
          var vector = self.getVector(direction);
          var cell   = { x: x + vector.x, y: y + vector.y };

          var other  = self.grid.cellContent(cell);

          if (other && other.value === tile.value) {
            return true; // These two tiles can be merged
          }
        }
      }
    }
  }

  return false;
};

GameManager.prototype.positionsEqual = function (first, second) {
  return first.x === second.x && first.y === second.y;
};

// Let Node load this file for the tests (no effect in the browser).
if (typeof module !== "undefined" && module.exports) {
  module.exports = GameManager;
}
