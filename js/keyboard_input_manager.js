function KeyboardInputManager() {
  this.events = {};

  this.listen();
}

// A swipe must travel this far: 6% of the board's width, but at least 16 px
// (the old fixed 10 px made small accidental drags count as moves).
KeyboardInputManager.swipeThreshold = function (boardWidth) {
  return Math.max(16, (boardWidth || 0) * 0.06);
};

// 0: up, 1: right, 2: down, 3: left, or -1 if the gesture is too short
KeyboardInputManager.swipeDirection = function (dx, dy, threshold) {
  var absDx = Math.abs(dx);
  var absDy = Math.abs(dy);

  if (Math.max(absDx, absDy) < threshold) return -1;

  // (right : left) : (down : up)
  return absDx > absDy ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
};

KeyboardInputManager.prototype.on = function (event, callback) {
  if (!this.events[event]) {
    this.events[event] = [];
  }
  this.events[event].push(callback);
};

KeyboardInputManager.prototype.emit = function (event, data) {
  var callbacks = this.events[event];
  if (callbacks) {
    callbacks.forEach(function (callback) {
      callback(data);
    });
  }
};

KeyboardInputManager.prototype.listen = function () {
  var self = this;

  var map = {
    38: 0, // Up
    39: 1, // Right
    40: 2, // Down
    37: 3, // Left
    75: 0, // Vim up
    76: 1, // Vim right
    74: 2, // Vim down
    72: 3, // Vim left
    87: 0, // W
    68: 1, // D
    83: 2, // S
    65: 3  // A
  };

  // Respond to direction keys
  document.addEventListener("keydown", function (event) {
    // Keys typed into a form control (e.g. a <select>) are its own
    var tag = event.target && event.target.tagName;
    if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") return;

    // Ctrl+Z / Cmd+Z undoes a move
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey &&
        event.which === 90) {
      event.preventDefault();
      if (!event.repeat) self.emit("undo");
      return;
    }

    var modifiers = event.altKey || event.ctrlKey || event.metaKey ||
                    event.shiftKey;
    var mapped    = map[event.which];

    // A held key only counts once: auto-repeat could wreck a game
    if (event.repeat) {
      if (!modifiers && mapped !== undefined) event.preventDefault();
      return;
    }

    if (!modifiers) {
      if (mapped !== undefined) {
        event.preventDefault();
        self.emit("move", mapped);
      }
    }

    // U key undoes a move
    if (!modifiers && !event.repeat && event.which === 85) {
      self.emit("undo");
    }

    // B key reads the board aloud (screen readers)
    if (!modifiers && event.which === 66) {
      self.emit("readBoard");
    }

    // R key restarts the game
    if (!modifiers && event.which === 82) {
      self.restart.call(self, event);
    }
  });

  // Respond to button presses
  this.bindButtonPress(".retry-button", this.restart);
  this.bindButtonPress(".restart-button", this.restart);
  this.bindButtonPress(".keep-playing-button", this.keepPlaying);
  this.bindButtonPress(".undo-button", this.undo);

  // Board size picker. Focus goes back to the board afterwards, so the
  // arrow keys move tiles instead of changing the size again.
  var sizeSelect = document.querySelector(".size-select");
  if (sizeSelect) {
    sizeSelect.addEventListener("change", function () {
      self.emit("resize", Number(sizeSelect.value));
      var board = document.querySelector(".game-container");
      if (board && board.focus) board.focus();
    });
  }

  // Respond to swipes and drags on the board
  var gameContainer = document.getElementsByClassName("game-container")[0];

  if (window.PointerEvent) {
    this.listenPointer(gameContainer);
  } else {
    this.listenTouch(gameContainer);
  }
};

// One code path for touch, mouse and pen. The board has touch-action: none,
// so the browser doesn't scroll or zoom while a finger is on it.
KeyboardInputManager.prototype.listenPointer = function (gameContainer) {
  var self    = this;
  var start   = null; // { id, x, y } of the gesture in progress
  var touches = 0;    // touch pointers currently down

  gameContainer.addEventListener("pointerdown", function (event) {
    if (event.pointerType === "touch") touches++;

    if (touches > 1) {
      start = null; // a second finger cancels the swipe
      return;
    }
    if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) {
      return;
    }

    start = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });

  // Listen on the window so a drag that ends off the board still counts.
  // (No pointer capture: it would redirect the click on the buttons.)
  window.addEventListener("pointerup", function (event) {
    if (event.pointerType === "touch") touches = Math.max(0, touches - 1);
    if (!start || event.pointerId !== start.id) return;

    var dx = event.clientX - start.x;
    var dy = event.clientY - start.y;
    start = null;

    var threshold = KeyboardInputManager.swipeThreshold(gameContainer.clientWidth);
    var direction = KeyboardInputManager.swipeDirection(dx, dy, threshold);
    if (direction !== -1) self.emit("move", direction);
  });

  window.addEventListener("pointercancel", function (event) {
    if (event.pointerType === "touch") touches = Math.max(0, touches - 1);
    if (start && event.pointerId === start.id) start = null;
  });
};

// Fallback for browsers without Pointer Events (iOS before 13, old Android)
KeyboardInputManager.prototype.listenTouch = function (gameContainer) {
  var self = this;
  var startX, startY;

  gameContainer.addEventListener("touchstart", function (event) {
    if (event.touches.length > 1) return; // Ignore if touching with more than 1 finger

    startX = event.touches[0].clientX;
    startY = event.touches[0].clientY;
    event.preventDefault();
  });

  gameContainer.addEventListener("touchmove", function (event) {
    event.preventDefault();
  });

  gameContainer.addEventListener("touchend", function (event) {
    if (event.touches.length > 0) return; // Ignore if still touching with one or more fingers

    var dx = event.changedTouches[0].clientX - startX;
    var dy = event.changedTouches[0].clientY - startY;

    var threshold = KeyboardInputManager.swipeThreshold(gameContainer.clientWidth);
    var direction = KeyboardInputManager.swipeDirection(dx, dy, threshold);
    if (direction !== -1) self.emit("move", direction);
  });
};

KeyboardInputManager.prototype.restart = function (event) {
  event.preventDefault();
  this.emit("restart");
};

KeyboardInputManager.prototype.undo = function (event) {
  event.preventDefault();
  this.emit("undo");
};

KeyboardInputManager.prototype.keepPlaying = function (event) {
  event.preventDefault();
  this.emit("keepPlaying");
};

// "click" fires for mouse, touch, pen and the keyboard alike
KeyboardInputManager.prototype.bindButtonPress = function (selector, fn) {
  var button = document.querySelector(selector);
  button.addEventListener("click", fn.bind(this));
};

// Let Node load this file for the tests (no effect in the browser).
if (typeof module !== "undefined" && module.exports) {
  module.exports = KeyboardInputManager;
}
