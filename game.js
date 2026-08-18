/* ============================================================
   2048 – game.js
   Vanilla JS · No libraries · Mobile-first
   ============================================================ */

'use strict';

/* ============================================================
   CONSTANTS
   ============================================================ */
const GRID_SIZE       = 4;
const NEW_TILE_CHANCE = 0.9;   // 90 % → 2,  10 % → 4
const WIN_TILE        = 2048;
const LS_KEY_BEST     = '2048_best';
const LS_KEY_STATE    = '2048_state';

/* ============================================================
   STATE
   ============================================================ */
let board      = [];   // 4×4 array of numbers (0 = empty)
let score      = 0;
let bestScore  = 0;
let hasWon     = false;   // true once 2048 reached
let winShown   = false;   // so we only show win overlay once
let gameOver   = false;

/* ============================================================
   DOM REFERENCES
   ============================================================ */
const tileLayer       = document.getElementById('tile-layer');
const scoreDisplay    = document.getElementById('score-display');
const bestDisplay     = document.getElementById('best-display');
const scoreBox        = document.getElementById('score-box');
const finalScoreEl    = document.getElementById('final-score');
const winOverlay      = document.getElementById('win-overlay');
const gameoverOverlay = document.getElementById('gameover-overlay');
const newGameBtn      = document.getElementById('new-game-btn');
const continueBtn     = document.getElementById('continue-btn');
const winNewBtn       = document.getElementById('win-new-btn');
const tryAgainBtn     = document.getElementById('try-again-btn');

/* ============================================================
   BOARD LOGIC
   ============================================================ */

/**
 * Create a fresh 4×4 board filled with zeros.
 * @returns {number[][]}
 */
function createEmptyBoard() {
  return Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(0));
}

/**
 * Add a random tile (2 or 4) to a random empty cell.
 * Returns true if a tile was placed, false if the board is full.
 */
function addRandomTile() {
  const empty = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (board[r][c] === 0) empty.push({ r, c });
    }
  }
  if (empty.length === 0) return false;

  const { r, c } = empty[Math.floor(Math.random() * empty.length)];
  board[r][c] = Math.random() < NEW_TILE_CHANCE ? 2 : 4;
  return true;
}

/* ============================================================
   CORE MOVE / MERGE ALGORITHM
   ============================================================ */

/**
 * Slide and merge a single row/column array to the LEFT.
 *
 * Algorithm:
 *  1. Remove zeros (compact).
 *  2. Walk left-to-right; if current equals next, merge them
 *     (double current, zero next, mark next as merged so it
 *     cannot merge again, skip over it).
 *  3. Compact again.
 *  4. Pad with zeros to GRID_SIZE.
 *
 * Returns { row, points, moved }
 *   row    – new row array
 *   points – score earned from merges
 *   moved  – whether anything changed
 *
 * This correctly handles:
 *   [2,2,2,0] → [4,2,0,0]   (only first pair merges)
 *   [2,2,4,4] → [4,8,0,0]
 *   [4,4,4,4] → [8,8,0,0]
 */
function slideAndMerge(row) {
  const original = [...row];
  let points = 0;

  // Step 1: remove zeros
  let tiles = row.filter(v => v !== 0);

  // Step 2: merge adjacent equal tiles (left to right, one pass)
  const merged = new Array(tiles.length).fill(false);  // track which tiles already merged

  for (let i = 0; i < tiles.length - 1; i++) {
    if (!merged[i] && tiles[i] === tiles[i + 1]) {
      tiles[i]    *= 2;          // double the left tile
      points      += tiles[i];   // score = new merged value
      tiles[i + 1] = 0;          // clear the right tile
      merged[i]    = true;       // mark left as merged (already done)
      merged[i + 1]= true;       // mark right so it won't merge again
    }
  }

  // Step 3: compact again (remove the zeros we just created)
  tiles = tiles.filter(v => v !== 0);

  // Step 4: pad with zeros on the right
  while (tiles.length < GRID_SIZE) tiles.push(0);

  // Check if the row actually changed
  const moved = tiles.some((v, i) => v !== original[i]);

  return { row: tiles, points, moved };
}

/**
 * Extract column `c` from the board as an array (top-to-bottom).
 */
function getColumn(c) {
  return board.map(row => row[c]);
}

/**
 * Write an array back as column `c` in the board.
 */
function setColumn(c, arr) {
  arr.forEach((v, r) => { board[r][c] = v; });
}

/* ============================================================
   FOUR DIRECTIONAL MOVES
   ============================================================ */

/**
 * Move left: slide each row to the left.
 * Returns { moved, points }
 */
function moveLeft() {
  let moved = false;
  let points = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    const result = slideAndMerge(board[r]);
    board[r] = result.row;
    if (result.moved) moved = true;
    points += result.points;
  }
  return { moved, points };
}

/**
 * Move right: reverse each row, slide left, reverse back.
 */
function moveRight() {
  let moved = false;
  let points = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    const reversed = [...board[r]].reverse();
    const result   = slideAndMerge(reversed);
    board[r]       = result.row.reverse();
    if (result.moved) moved = true;
    points += result.points;
  }
  return { moved, points };
}

/**
 * Move up: treat each column as a row sliding left (top = left).
 */
function moveUp() {
  let moved = false;
  let points = 0;
  for (let c = 0; c < GRID_SIZE; c++) {
    const col    = getColumn(c);
    const result = slideAndMerge(col);
    setColumn(c, result.row);
    if (result.moved) moved = true;
    points += result.points;
  }
  return { moved, points };
}

/**
 * Move down: reverse each column, slide left, reverse back.
 */
function moveDown() {
  let moved = false;
  let points = 0;
  for (let c = 0; c < GRID_SIZE; c++) {
    const col     = getColumn(c).reverse();
    const result  = slideAndMerge(col);
    const newCol  = result.row.reverse();
    setColumn(c, newCol);
    if (result.moved) moved = true;
    points += result.points;
  }
  return { moved, points };
}

/* ============================================================
   MOVE DISPATCHER
   ============================================================ */

/**
 * Execute a move in the given direction.
 * 'left' | 'right' | 'up' | 'down'
 */
function move(direction) {
  if (gameOver) return;

  let result;
  switch (direction) {
    case 'left':  result = moveLeft();  break;
    case 'right': result = moveRight(); break;
    case 'up':    result = moveUp();    break;
    case 'down':  result = moveDown();  break;
    default:      return;
  }

  // Only act if the board changed
  if (!result.moved) return;

  // Update score
  updateScore(result.points);

  // Add new tile
  addRandomTile();

  // Render
  renderBoard();

  // Check win (first time we hit 2048)
  if (!winShown && checkWin()) {
    winShown = true;
    showWinOverlay();
  }

  // Check game over
  if (checkGameOver()) {
    gameOver = true;
    showGameOverOverlay();
  }

  // Persist state
  saveGame();
}

/* ============================================================
   WIN / GAME-OVER DETECTION
   ============================================================ */

/**
 * Returns true if any tile on the board equals WIN_TILE (2048).
 */
function checkWin() {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (board[r][c] >= WIN_TILE) return true;
    }
  }
  return false;
}

/**
 * Returns true when the board is completely full and no two
 * adjacent tiles (horizontal or vertical) can be merged.
 */
function checkGameOver() {
  // Any empty cell? → not over
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (board[r][c] === 0) return false;
    }
  }

  // Any horizontal merge possible?
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE - 1; c++) {
      if (board[r][c] === board[r][c + 1]) return false;
    }
  }

  // Any vertical merge possible?
  for (let r = 0; r < GRID_SIZE - 1; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (board[r][c] === board[r + 1][c]) return false;
    }
  }

  return true;   // full board, no moves left
}

/* ============================================================
   SCORE
   ============================================================ */

/**
 * Add `delta` to score; update best score if necessary.
 * Shows a floating +delta animation on the score box.
 */
function updateScore(delta) {
  if (delta === 0) return;

  score += delta;
  if (score > bestScore) {
    bestScore = score;
    bestDisplay.textContent = bestScore.toLocaleString();
  }

  scoreDisplay.textContent = score.toLocaleString();

  // Pop animation
  scoreBox.classList.remove('score-pop');
  // Force reflow so the animation re-triggers
  void scoreBox.offsetWidth;
  scoreBox.classList.add('score-pop');

  // Floating +delta label
  showScoreDelta(delta);
}

/**
 * Create a floating "+N" label above the score box.
 */
function showScoreDelta(delta) {
  const el = document.createElement('span');
  el.className = 'score-delta';
  el.textContent = `+${delta}`;
  scoreBox.style.position = 'relative';
  scoreBox.appendChild(el);
  // Remove after animation ends (~900 ms)
  el.addEventListener('animationend', () => el.remove(), { once: true });
}

/* ============================================================
   RENDERING
   ============================================================ */

/**
 * Completely re-render the tile layer from the board array.
 * We clear the layer and rebuild every tile each move.
 * Performance is fine for a 4×4 grid.
 */
function renderBoard() {
  tileLayer.innerHTML = '';

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const value = board[r][c];
      if (value === 0) continue;

      const tile = document.createElement('div');
      tile.className   = 'tile tile-new';
      tile.textContent = value.toLocaleString();

      // Set CSS grid position (1-indexed)
      tile.style.setProperty('--row', r + 1);
      tile.style.setProperty('--col', c + 1);
      tile.style.gridRow    = r + 1;
      tile.style.gridColumn = c + 1;

      // Color key: cap at 4096 for the "super" class
      tile.dataset.value = value <= 2048 ? value : 'super';

      // Aria label for screen readers
      tile.setAttribute('role', 'gridcell');
      tile.setAttribute('aria-label', `${value}`);

      tileLayer.appendChild(tile);
    }
  }
}

/* ============================================================
   OVERLAYS
   ============================================================ */

function showWinOverlay() {
  winOverlay.hidden = false;
  winOverlay.focus && winOverlay.focus();
}

function hideWinOverlay() {
  winOverlay.hidden = true;
}

function showGameOverOverlay() {
  finalScoreEl.textContent = score.toLocaleString();
  gameoverOverlay.hidden   = false;
}

function hideGameOverOverlay() {
  gameoverOverlay.hidden = true;
}

/* ============================================================
   GAME LIFECYCLE
   ============================================================ */

/**
 * Initialise (or restore) the game.
 * Called once on page load.
 */
function initGame() {
  bestScore = parseInt(localStorage.getItem(LS_KEY_BEST)) || 0;
  bestDisplay.textContent = bestScore.toLocaleString();

  // Try to restore a saved game
  if (!loadGame()) {
    resetGame();
  }
}

/**
 * Start a brand-new game (keep best score).
 */
function resetGame() {
  board    = createEmptyBoard();
  score    = 0;
  hasWon   = false;
  winShown = false;
  gameOver = false;

  addRandomTile();
  addRandomTile();

  hideWinOverlay();
  hideGameOverOverlay();

  scoreDisplay.textContent = '0';
  renderBoard();
  saveGame();
}

/* ============================================================
   LOCAL STORAGE – SAVE / LOAD
   ============================================================ */

function saveGame() {
  const state = {
    board,
    score,
    bestScore,
    hasWon,
    winShown,
    gameOver
  };
  try {
    localStorage.setItem(LS_KEY_BEST,  bestScore);
    localStorage.setItem(LS_KEY_STATE, JSON.stringify(state));
  } catch (_) { /* storage full – silently skip */ }
}

/**
 * Restore a previously saved game.
 * Returns true if a valid saved state was found and loaded.
 */
function loadGame() {
  try {
    const raw = localStorage.getItem(LS_KEY_STATE);
    if (!raw) return false;

    const state = JSON.parse(raw);
    if (!state || !Array.isArray(state.board)) return false;

    board     = state.board;
    score     = state.score    || 0;
    bestScore = state.bestScore || 0;
    hasWon    = state.hasWon   || false;
    winShown  = state.winShown || false;
    gameOver  = state.gameOver || false;

    scoreDisplay.textContent = score.toLocaleString();
    bestDisplay.textContent  = bestScore.toLocaleString();

    renderBoard();

    // Restore overlay state
    if (gameOver) showGameOverOverlay();

    return true;
  } catch (_) {
    return false;
  }
}

/* ============================================================
   KEYBOARD INPUT
   ============================================================ */

/**
 * Map keyboard events to move directions.
 * Supports Arrow keys and WASD.
 */
function handleKeyboard(e) {
  const dirMap = {
    ArrowLeft:  'left',
    ArrowRight: 'right',
    ArrowUp:    'up',
    ArrowDown:  'down',
    a: 'left', A: 'left',
    d: 'right', D: 'right',
    w: 'up',   W: 'up',
    s: 'down', S: 'down',
  };

  const dir = dirMap[e.key];
  if (!dir) return;

  // Prevent arrow keys from scrolling the page
  e.preventDefault();
  move(dir);
}

/* ============================================================
   TOUCH / SWIPE INPUT
   ============================================================ */

let touchStartX = 0;
let touchStartY = 0;
const SWIPE_THRESHOLD = 30;   // pixels

function handleTouchStart(e) {
  // Only track single finger
  if (e.touches.length !== 1) return;
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
  // Prevent scrolling while finger is on the board
  e.preventDefault();
}

function handleTouchEnd(e) {
  if (e.changedTouches.length !== 1) return;
  const dx = e.changedTouches[0].clientX - touchStartX;
  const dy = e.changedTouches[0].clientY - touchStartY;

  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  // Ignore micro-movements (taps)
  if (absDx < SWIPE_THRESHOLD && absDy < SWIPE_THRESHOLD) return;

  e.preventDefault();

  if (absDx > absDy) {
    // Horizontal swipe
    move(dx > 0 ? 'right' : 'left');
  } else {
    // Vertical swipe
    move(dy > 0 ? 'down' : 'up');
  }
}

/* ============================================================
   EVENT LISTENERS
   ============================================================ */

function attachEventListeners() {
  // Keyboard
  document.addEventListener('keydown', handleKeyboard);

  // Touch – attach to the board element
  const board_el = document.getElementById('game-board');
  board_el.addEventListener('touchstart', handleTouchStart, { passive: false });
  board_el.addEventListener('touchend',   handleTouchEnd,   { passive: false });

  // Buttons
  newGameBtn.addEventListener('click', resetGame);
  continueBtn.addEventListener('click', () => {
    hideWinOverlay();
  });
  winNewBtn.addEventListener('click', resetGame);
  tryAgainBtn.addEventListener('click', resetGame);
}

/* ============================================================
   BOOT
   ============================================================ */
(function boot() {
  attachEventListeners();
  initGame();
})();
