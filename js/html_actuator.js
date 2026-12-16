function HTMLActuator() {
  this.tileContainer    = document.querySelector(".tile-container");
  this.scoreContainer   = document.querySelector(".score-container");
  this.bestContainer    = document.querySelector(".best-container");
  this.messageContainer = document.querySelector(".game-message");
  this.statusContainer  = document.querySelector(".game-status");
  this.boardContainer   = document.querySelector(".game-container");
  this.undoButton       = document.querySelector(".undo-button");
  this.gridContainer    = document.querySelector(".grid-container");
  this.sizeSelect       = document.querySelector(".size-select");
  this.winTargetText    = document.querySelector(".win-target");
  this.renderedSize     = null;

  this.score = 0;
}

// ---- Screen reader text (plain functions, so Node can test them) ----

HTMLActuator.directionNames = ["Up", "Right", "Down", "Left"];

HTMLActuator.cellName = function (x, y) {
  return "row " + (y + 1) + ", column " + (x + 1);
};

// "Row 1: 2, empty, empty, 4. Row 2: ..."
HTMLActuator.describeBoard = function (grid) {
  var rows = [];
  for (var y = 0; y < grid.size; y++) {
    var row = [];
    for (var x = 0; x < grid.size; x++) {
      var tile = grid.cells[x][y];
      row.push(tile ? String(tile.value) : "empty");
    }
    rows.push("Row " + (y + 1) + ": " + row.join(", ") + ".");
  }
  return rows.join(" ");
};

// What to announce after the game manager calls actuate
HTMLActuator.describeMove = function (grid, metadata) {
  var parts  = [];
  var merged = [];
  var added  = [];

  grid.eachCell(function (x, y, tile) {
    if (!tile) return;
    if (tile.mergedFrom) {
      merged.push(tile.value);
    } else if (!tile.previousPosition) {
      added.push(tile.value + " at " + HTMLActuator.cellName(x, y));
    }
  });

  var board = metadata.size ? ", " + metadata.size + " by " + metadata.size : "";

  if (metadata.action === "new") {
    parts.push("New game" + board + ". Tiles: " + added.join(" and ") + ".");
    parts.push("Press B to hear the board.");
  } else if (metadata.action === "restored") {
    parts.push("Game restored" + board + ". Score " + metadata.score + ".");
    parts.push("Press B to hear the board.");
  } else if (metadata.action === "undo") {
    parts.push("Undone. Score " + metadata.score + ".");
  } else if (metadata.action === "move") {
    parts.push((HTMLActuator.directionNames[metadata.direction] || "Moved") + ".");
    if (merged.length) {
      merged.sort(function (a, b) { return b - a; });
      parts.push("Merged " + merged.join(", ") + ". Score " + metadata.score + ".");
    }
    if (added.length) parts.push("New " + added.join(", new ") + ".");
  }

  if (metadata.terminated) {
    if (metadata.won && !metadata.keepPlaying) {
      parts.push("You win! Keep going, or try again.");
    } else if (metadata.over) {
      parts.push("Game over! Final score " + metadata.score + ".");
    }
  }

  return parts.join(" ");
};

// Speak through the hidden live region. Clearing it first makes the same
// sentence twice in a row still get read.
HTMLActuator.prototype.announce = function (text) {
  var status = this.statusContainer;
  if (!status || !text) return;

  status.textContent = "";
  window.clearTimeout(this.announceTimer);
  this.announceTimer = window.setTimeout(function () {
    status.textContent = text;
  }, 50);
};

HTMLActuator.prototype.readBoard = function (grid, score) {
  this.announce("Score " + score + ". " + HTMLActuator.describeBoard(grid));
};

HTMLActuator.prototype.actuate = function (grid, metadata) {
  var self = this;

  this.announce(HTMLActuator.describeMove(grid, metadata));

  // After an undo the tiles just appear where they were, without the pop
  this.instant = metadata.action === "undo";
  if (this.undoButton) this.undoButton.disabled = !metadata.canUndo;

  if (grid.size !== this.renderedSize) this.buildGrid(grid.size, metadata);

  window.requestAnimationFrame(function () {
    self.clearContainer(self.tileContainer);

    grid.cells.forEach(function (column) {
      column.forEach(function (cell) {
        if (cell) {
          self.addTile(cell);
        }
      });
    });

    self.updateScore(metadata.score);
    self.updateBestScore(metadata.bestScore);

    if (metadata.terminated) {
      // A win comes first, even when the winning move also ended the game
      if (metadata.won && !metadata.keepPlaying) {
        self.message(true); // You win!
      } else if (metadata.over) {
        self.message(false); // You lose
      }
    }

  });
};

// New Game was pressed on a game in progress: ask for a second press
HTMLActuator.prototype.confirmRestart = function (ms) {
  var self   = this;
  var button = document.querySelector(".restart-button");

  if (!this.restartLabel) this.restartLabel = button.textContent;
  button.textContent = "Sure?";
  button.classList.add("restart-confirm");
  this.announce("Press New Game again to start a new game.");

  window.clearTimeout(this.restartTimer);
  this.restartTimer = window.setTimeout(function () {
    self.cancelRestartConfirm();
  }, ms);
};

HTMLActuator.prototype.cancelRestartConfirm = function () {
  var button = document.querySelector(".restart-button");

  window.clearTimeout(this.restartTimer);
  if (this.restartLabel) button.textContent = this.restartLabel;
  button.classList.remove("restart-confirm");
};

// Continues the game (both restart and keep playing)
HTMLActuator.prototype.continueGame = function () {
  this.clearMessage();
};

// Draw the empty cells for a size x size board and size everything for it
HTMLActuator.prototype.buildGrid = function (size, metadata) {
  this.renderedSize = size;
  this.score = metadata.score; // no "+score" popup for the switch itself

  if (this.gridContainer) {
    this.clearContainer(this.gridContainer);
    for (var y = 0; y < size; y++) {
      var row = document.createElement("div");
      row.className = "grid-row";
      for (var x = 0; x < size; x++) {
        var cell = document.createElement("div");
        cell.className = "grid-cell";
        row.appendChild(cell);
      }
      this.gridContainer.appendChild(row);
    }
  }

  // fluid.css sizes the tiles from --cells
  document.documentElement.style.setProperty("--cells", size);
  document.documentElement.setAttribute("data-size", size);

  if (this.sizeSelect) this.sizeSelect.value = String(size);
  if (this.winTargetText && metadata.target) {
    this.winTargetText.textContent = metadata.target + " tile!";
  }
};

HTMLActuator.prototype.clearContainer = function (container) {
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }
};

HTMLActuator.prototype.addTile = function (tile) {
  var self = this;

  var wrapper   = document.createElement("div");
  var inner     = document.createElement("div");
  var position  = tile.previousPosition || { x: tile.x, y: tile.y };
  var positionClass = this.positionClass(position);

  // We can't use classlist because it somehow glitches when replacing classes
  var classes = ["tile", "tile-" + tile.value, positionClass];

  if (tile.value > 2048) classes.push("tile-super");

  this.applyClasses(wrapper, classes);

  inner.classList.add("tile-inner");
  inner.textContent = tile.value;

  if (tile.previousPosition) {
    // Make sure that the tile gets rendered in the previous position first
    window.requestAnimationFrame(function () {
      classes[2] = self.positionClass({ x: tile.x, y: tile.y });
      self.applyClasses(wrapper, classes); // Update the position
    });
  } else if (tile.mergedFrom) {
    classes.push("tile-merged");
    this.applyClasses(wrapper, classes);

    // Render the tiles that merged
    tile.mergedFrom.forEach(function (merged) {
      self.addTile(merged);
    });
  } else if (!this.instant) {
    classes.push("tile-new");
    this.applyClasses(wrapper, classes);
  }

  // Add the inner part of the tile to the wrapper
  wrapper.appendChild(inner);

  // Put the tile on the board
  this.tileContainer.appendChild(wrapper);
};

HTMLActuator.prototype.applyClasses = function (element, classes) {
  element.setAttribute("class", classes.join(" "));
};

HTMLActuator.prototype.normalizePosition = function (position) {
  return { x: position.x + 1, y: position.y + 1 };
};

HTMLActuator.prototype.positionClass = function (position) {
  position = this.normalizePosition(position);
  return "tile-position-" + position.x + "-" + position.y;
};

HTMLActuator.prototype.updateScore = function (score) {
  this.clearContainer(this.scoreContainer);

  var difference = score - this.score;
  this.score = score;

  this.setLabelledText(this.scoreContainer, "Score ", this.score);

  if (difference > 0) {
    var addition = document.createElement("div");
    addition.classList.add("score-addition");
    addition.textContent = "+" + difference;

    this.scoreContainer.appendChild(addition);
  }
};

HTMLActuator.prototype.updateBestScore = function (bestScore) {
  this.setLabelledText(this.bestContainer, "Best ", bestScore);
};

// The visible "SCORE"/"BEST" captions are CSS text, which screen readers
// may skip, so the number gets a hidden spoken label
HTMLActuator.prototype.setLabelledText = function (container, label, value) {
  this.clearContainer(container);

  var hidden = document.createElement("span");
  hidden.className = "visually-hidden";
  hidden.textContent = label;

  container.appendChild(hidden);
  container.appendChild(document.createTextNode(value));
};

HTMLActuator.prototype.message = function (won) {
  var type    = won ? "game-won" : "game-over";
  var message = won ? "You win!" : "Game over!";

  this.messageContainer.classList.add(type);
  this.messageContainer.getElementsByTagName("p")[0].textContent = message;

  // Keyboard users land on the next step: Keep going, or Try again
  var next = this.messageContainer.querySelector(won ? ".keep-playing-button" : ".retry-button");
  if (next) this.focus(next);
};

HTMLActuator.prototype.focus = function (element) {
  try {
    element.focus({ preventScroll: true });
  } catch (e) {
    element.focus();
  }
};

HTMLActuator.prototype.clearMessage = function () {
  // IE only takes one value to remove at a time.
  // Focus was on a button that is about to be hidden: return it to the board
  var hadFocus = this.messageContainer.contains(document.activeElement);

  this.messageContainer.classList.remove("game-won");
  this.messageContainer.classList.remove("game-over");

  if (hadFocus && this.boardContainer) this.focus(this.boardContainer);
};

// Let Node load this file for the tests (no effect in the browser).
if (typeof module !== "undefined" && module.exports) {
  module.exports = HTMLActuator;
}
