"use strict";

/* ---------- Canvas / grid setup ---------- */

const canvas = document.getElementById("screen");
const ctx = canvas.getContext("2d");

const CELL = 8;
const COLS = canvas.width / CELL;   // 70
const ROWS = canvas.height / CELL;  // 48

const ARENA_W = 44;
const ARENA_H = 33;
const ARENA_X0 = Math.floor((COLS - ARENA_W) / 2); // 13
const ARENA_Y0 = 1;
const ARENA_X1 = ARENA_X0 + ARENA_W - 1; // 56
const ARENA_Y1 = ARENA_Y0 + ARENA_H - 1;

const BAR_LEFT_X = ARENA_X0 - 4;
const BAR_RIGHT_X = ARENA_X1 + 4;

const HUD_TOP_PX = (ARENA_Y1 + 2) * CELL;

/* Phosphor greens - one hue, several brightness levels only. */
const GREEN_BRIGHT = "#66ff66";
const GREEN = "#33ff33";
const GREEN_MED = "#22aa22";
const GREEN_DIM = "#146614";
const GREEN_FAINT = "#0a330a";
const BLACK = "#000000";

/* ---------- Audio (synthesized, no external files) ---------- */

const Audio8 = (() => {
  let actx = null;
  function ensure() {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === "suspended") actx.resume();
    return actx;
  }
  function tone(freq, start, dur, type = "square", vol = 0.15) {
    const ac = ensure();
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime + start);
    gain.gain.setValueAtTime(0, ac.currentTime + start);
    gain.gain.linearRampToValueAtTime(vol, ac.currentTime + start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(ac.currentTime + start);
    osc.stop(ac.currentTime + start + dur + 0.02);
  }
  return {
    unlock() { ensure(); },
    move() { tone(220, 0, 0.03, "square", 0.03); },
    eat() { tone(660, 0, 0.05, "square", 0.12); tone(990, 0.05, 0.08, "square", 0.12); },
    crash() {
      tone(180, 0, 0.15, "sawtooth", 0.18);
      tone(90, 0.1, 0.25, "sawtooth", 0.18);
    },
    gate() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.12, "square", 0.14));
    },
    extraLife() {
      [784, 988, 1175].forEach((f, i) => tone(f, i * 0.09, 0.14, "triangle", 0.15));
    },
    gameOver() {
      [400, 300, 200, 100].forEach((f, i) => tone(f, i * 0.15, 0.2, "sawtooth", 0.16));
    },
    penalty() {
      tone(150, 0, 0.2, "square", 0.12);
      tone(120, 0.1, 0.2, "square", 0.12);
    },
  };
})();

document.addEventListener("click", () => Audio8.unlock(), { once: true });
document.addEventListener("keydown", () => Audio8.unlock(), { once: true });

/* ---------- Level generation ---------- */
/* Walls are stored as local arena coordinates (0..ARENA_W-1, 0..ARENA_H-1). */

function hLine(walls, x0, x1, y) {
  for (let x = x0; x <= x1; x++) walls.add(x + "," + y);
}
function vLine(walls, y0, y1, x) {
  for (let y = y0; y <= y1; y++) walls.add(x + "," + y);
}
function removeCell(walls, x, y) {
  walls.delete(x + "," + y);
}

function borderWalls(walls) {
  hLine(walls, 0, ARENA_W - 1, 0);
  hLine(walls, 0, ARENA_W - 1, ARENA_H - 1);
  vLine(walls, 0, ARENA_H - 1, 0);
  vLine(walls, 0, ARENA_H - 1, ARENA_W - 1);
}

/* Explicit hand-authored fence patterns, roughly escalating in complexity
   like the original's 28 hand-drawn levels. Beyond these, a procedural
   generator adds more obstacles. Gate is always on the top border. */
const PATTERNS = [
  // 1: empty box
  (w) => {},
  // 2: single wall with a gap
  (w) => {
    hLine(w, 6, ARENA_W - 7, Math.floor(ARENA_H / 2));
    removeCell(w, Math.floor(ARENA_W / 2), Math.floor(ARENA_H / 2));
  },
  // 3: an L shape
  (w) => {
    hLine(w, 4, ARENA_W / 2, 10);
    vLine(w, 10, ARENA_H - 10, Math.floor(ARENA_W / 2));
  },
  // 4: plus / cross with gaps at arm ends
  (w) => {
    const cx = Math.floor(ARENA_W / 2), cy = Math.floor(ARENA_H / 2);
    hLine(w, 8, ARENA_W - 9, cy);
    vLine(w, 6, ARENA_H - 7, cx);
    removeCell(w, 8, cy);
    removeCell(w, ARENA_W - 9, cy);
    removeCell(w, cx, 6);
    removeCell(w, cx, ARENA_H - 7);
  },
  // 5: staggered S corridor
  (w) => {
    hLine(w, 0, ARENA_W - 10, 10);
    hLine(w, 9, ARENA_W - 1, 21);
    removeCell(w, ARENA_W - 10, 10);
    removeCell(w, 9, 21);
  },
  // 6: box-in-box ring with one opening
  (w) => {
    const x0 = 8, x1 = ARENA_W - 9, y0 = 8, y1 = ARENA_H - 9;
    hLine(w, x0, x1, y0);
    hLine(w, x0, x1, y1);
    vLine(w, y0, y1, x0);
    vLine(w, y0, y1, x1);
    removeCell(w, Math.floor((x0 + x1) / 2), y0);
  },
  // 7: triple zigzag
  (w) => {
    hLine(w, 0, ARENA_W - 10, 8);
    hLine(w, 9, ARENA_W - 1, 16);
    hLine(w, 0, ARENA_W - 10, 24);
    removeCell(w, ARENA_W - 10, 8);
    removeCell(w, 9, 16);
    removeCell(w, ARENA_W - 10, 24);
  },
  // 8: concentric partial rings (spiral-ish)
  (w) => {
    hLine(w, 4, ARENA_W - 5, 6);
    vLine(w, 6, ARENA_H - 7, ARENA_W - 5);
    hLine(w, 10, ARENA_W - 5, ARENA_H - 7);
    vLine(w, 12, ARENA_H - 7, 10);
    hLine(w, 10, 16, 12);
    removeCell(w, 4, 6);
    removeCell(w, 10, ARENA_H - 7);
  },
  // 9: pillar field
  (w) => {
    for (let x = 6; x < ARENA_W - 6; x += 6) {
      for (let y = 6; y < ARENA_H - 6; y += 6) {
        w.add(x + "," + y);
        w.add((x + 1) + "," + y);
      }
    }
  },
  // 10: dense zigzag + inner box combo
  (w) => {
    hLine(w, 0, ARENA_W - 10, 7);
    hLine(w, 9, ARENA_W - 1, 15);
    hLine(w, 0, ARENA_W - 10, 23);
    removeCell(w, ARENA_W - 10, 7);
    removeCell(w, 9, 15);
    removeCell(w, ARENA_W - 10, 23);
    const x0 = 16, x1 = ARENA_W - 17, y0 = 26, y1 = ARENA_H - 4;
    if (y1 > y0) {
      hLine(w, x0, x1, y0);
      vLine(w, y0, y1, x0);
      vLine(w, y0, y1, x1);
      removeCell(w, Math.floor((x0 + x1) / 2), y0);
    }
  },
  // 11: true spiral corridor
  (w) => {
    let x0 = 3, y0 = 5, x1 = ARENA_W - 4, y1 = ARENA_H - 4, turn = 0;
    while (x1 - x0 > 6 && y1 - y0 > 6) {
      hLine(w, x0, x1, y0);
      vLine(w, y0, y1, x1);
      hLine(w, x0, x1, y1);
      turn++;
      x0 += 4; y0 += 4; y1 -= 3;
      if (turn > 3) break;
    }
    removeCell(w, x0 - 4, 5);
  },
  // 12: four-quadrant chambers
  (w) => {
    const cx = Math.floor(ARENA_W / 2), cy = Math.floor(ARENA_H / 2);
    hLine(w, 3, ARENA_W - 4, cy);
    vLine(w, 3, ARENA_H - 4, cx);
    removeCell(w, cx - 6, cy);
    removeCell(w, cx + 6, cy);
    removeCell(w, cx, cy - 6);
    removeCell(w, cx, cy + 6);
  },
];

function proceduralExtra(walls, seed) {
  /* Adds extra scattered obstacles for levels beyond the hand-authored set,
     with density scaling by level so later levels stay harder. */
  let rng = seed;
  function rand() {
    rng = (rng * 1103515245 + 12345) & 0x7fffffff;
    return rng / 0x7fffffff;
  }
  const count = Math.min(40, 6 + seed);
  for (let i = 0; i < count; i++) {
    const x = 3 + Math.floor(rand() * (ARENA_W - 6));
    const y = 4 + Math.floor(rand() * (ARENA_H - 8));
    const len = 2 + Math.floor(rand() * 4);
    if (rand() < 0.5) hLine(walls, x, Math.min(ARENA_W - 4, x + len), y);
    else vLine(walls, y, Math.min(ARENA_H - 4, y + len), x);
  }
}

const GATE_X = Math.floor(ARENA_W / 2);

function generateLevel(levelNum) {
  const walls = new Set();
  borderWalls(walls);
  const idx = levelNum - 1;
  if (idx < PATTERNS.length) {
    PATTERNS[idx](walls);
  } else {
    PATTERNS[PATTERNS.length - 1](walls);
    proceduralExtra(walls, levelNum * 17 + 3);
  }
  removeCell(walls, GATE_X, 0);
  removeCell(walls, GATE_X - 1, 0);
  removeCell(walls, GATE_X + 1, 0);
  return {
    walls,
    gate: { x: GATE_X, y: 0 },
    quota: 10,
  };
}

/* ---------- Game state ---------- */

const STATE = { TITLE: 0, INTRO: 1, PLAYING: 2, LEVEL_COMPLETE: 3, DEAD: 4, GAME_OVER: 5 };

let state = STATE.TITLE;
let level = 1;
let lives = 3;
let score = 0;
let hiScore = Number(localStorage.getItem("snakebyte_hiscore") || 0);
let levelData = null;
let snake, dir, pendingDir, growPending;
let applesEaten, appleQuota, apple;
let gateOpen;
let moveAccum, moveInterval;
let timerBar, timerRate;
let stateTimer = 0;
let flashOn = true, flashAccum = 0;

function startLevel(n) {
  levelData = generateLevel(n);
  const startX = Math.floor(ARENA_W / 2);
  const startY = Math.floor(ARENA_H / 2);
  snake = [
    { x: startX, y: startY },
    { x: startX - 1, y: startY },
    { x: startX - 2, y: startY },
  ];
  dir = { x: 1, y: 0 };
  pendingDir = dir;
  growPending = 0;
  applesEaten = 0;
  appleQuota = levelData.quota;
  gateOpen = false;
  moveAccum = 0;
  moveInterval = Math.max(60, 140 - (n - 1) * 3);
  timerBar = 0;
  timerRate = 0.10 + n * 0.01;
  apple = spawnApple();
  state = STATE.INTRO;
  stateTimer = 1.1;
}

function appleValue() {
  return 10 + (level - 1) * 5;
}

function cellFree(x, y) {
  if (levelData.walls.has(x + "," + y)) return false;
  for (const s of snake) if (s.x === x && s.y === y) return false;
  return true;
}

function spawnApple() {
  let x, y, tries = 0;
  do {
    x = 2 + Math.floor(Math.random() * (ARENA_W - 4));
    y = 2 + Math.floor(Math.random() * (ARENA_H - 4));
    tries++;
  } while (!cellFree(x, y) && tries < 500);
  return { x, y };
}

function loseLife() {
  Audio8.crash();
  lives--;
  if (lives <= 0) {
    state = STATE.GAME_OVER;
    Audio8.gameOver();
    stateTimer = 0;
  } else {
    state = STATE.DEAD;
    stateTimer = 1.2;
  }
}

function respawnSnake() {
  const startX = Math.floor(ARENA_W / 2);
  const startY = Math.floor(ARENA_H / 2);
  snake = [
    { x: startX, y: startY },
    { x: startX - 1, y: startY },
    { x: startX - 2, y: startY },
  ];
  dir = { x: 1, y: 0 };
  pendingDir = dir;
  growPending = 0;
  moveAccum = 0;
  timerBar = 0;
  state = STATE.PLAYING;
}

function step() {
  dir = pendingDir;
  const head = snake[0];
  const nx = head.x + dir.x;
  const ny = head.y + dir.y;

  if (gateOpen && nx === levelData.gate.x && ny === levelData.gate.y) {
    state = STATE.LEVEL_COMPLETE;
    Audio8.gate();
    lives++;
    score += 100 * level;
    stateTimer = 1.6;
    return;
  }

  if (levelData.walls.has(nx + "," + ny)) {
    loseLife();
    return;
  }
  const bodyToCheck = growPending > 0 ? snake : snake.slice(0, -1);
  for (const s of bodyToCheck) {
    if (s.x === nx && s.y === ny) {
      loseLife();
      return;
    }
  }

  snake.unshift({ x: nx, y: ny });
  if (growPending > 0) {
    growPending--;
  } else {
    snake.pop();
  }
  Audio8.move();

  if (nx === apple.x && ny === apple.y) {
    applesEaten++;
    score += appleValue();
    if (score > hiScore) {
      hiScore = score;
      localStorage.setItem("snakebyte_hiscore", String(hiScore));
    }
    growPending += 4;
    timerBar = 0;
    Audio8.eat();
    if (applesEaten >= appleQuota) {
      gateOpen = true;
    } else {
      apple = spawnApple();
    }
    if (moveInterval > 55) moveInterval -= 1.5;
  }
}

/* ---------- Input ---------- */

const KEY_DIR = {
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
  KeyW: { x: 0, y: -1 }, KeyS: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 }, KeyD: { x: 1, y: 0 },
};

window.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    if (state === STATE.TITLE) startLevel(1);
    else if (state === STATE.GAME_OVER) {
      level = 1; lives = 3; score = 0;
      startLevel(1);
    }
    e.preventDefault();
    return;
  }
  const d = KEY_DIR[e.code];
  if (!d || state !== STATE.PLAYING) return;
  if (snake.length > 1 && d.x === -dir.x && d.y === -dir.y) return;
  pendingDir = d;
  e.preventDefault();
});

/* ---------- Rendering ---------- */

function px(c) { return c * CELL; }

function drawText(str, x, y, color, size) {
  ctx.fillStyle = color;
  ctx.font = (size || 14) + "px 'Courier New', monospace";
  ctx.textBaseline = "top";
  ctx.fillText(str, x, y);
}

/* Apple II hi-res graphics rendered fences/snake as dithered dot-pairs
   rather than solid blocks. Reproduce that texture here. */
function drawDotCell(gx, gy, color) {
  const x = px(gx), y = px(gy);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 3, 3);
  ctx.fillRect(x + 4, y + 4, 3, 3);
}

/* On real hardware the apple was a small solid violet diamond and the
   snake a clean solid-green line (the fence used a dithered NTSC color,
   the snake/apple used the hi-res "pure" colors) - so on a green
   monochrome monitor the fence reads as stippled and the snake/apple as
   solid bright green. */
function drawApple(gx, gy) {
  const cx = px(gx) + CELL / 2, cy = px(gy) + CELL / 2, r = CELL / 2;
  ctx.fillStyle = GREEN_BRIGHT;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fill();
}

function drawSnake(cells) {
  ctx.strokeStyle = GREEN_BRIGHT;
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = cells.length - 1; i >= 0; i--) {
    const cx = px(ARENA_X0 + cells[i].x) + CELL / 2;
    const cy = px(ARENA_Y0 + cells[i].y) + CELL / 2;
    if (i === cells.length - 1) ctx.moveTo(cx, cy);
    else ctx.lineTo(cx, cy);
  }
  ctx.stroke();
}

function drawBoxedWord(word, cx, cy, w, h) {
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
  ctx.strokeRect(cx - w / 2 + 4, cy - h / 2 + 4, w - 8, h - 8);
  ctx.fillStyle = GREEN_BRIGHT;
  ctx.textAlign = "center";
  ctx.font = "bold " + Math.floor(h * 0.6) + "px 'Courier New', monospace";
  ctx.textBaseline = "middle";
  ctx.fillText(word, cx, cy + 2);
}

function drawTitleSnake(cx, cy) {
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(cx - 60, cy + 70);
  ctx.bezierCurveTo(cx - 20, cy + 90, cx + 40, cy + 30, cx + 10, cy - 10);
  ctx.bezierCurveTo(cx - 20, cy - 50, cx + 30, cy - 90, cx + 70, cy - 60);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 70, cy - 60, 7, 0, Math.PI * 2);
  ctx.fillStyle = GREEN_BRIGHT;
  ctx.fill();
}

function drawTitleScreen() {
  ctx.textAlign = "center";

  ctx.font = "bold 26px 'Courier New', monospace";
  ctx.fillStyle = GREEN;
  ctx.textBaseline = "top";
  ctx.fillText("S I R I U S   P R E S E N T S", canvas.width / 2, 14);

  drawBoxedWord("SNAKE", canvas.width / 2 - 60, 110, 260, 70);
  drawBoxedWord("BYTE", canvas.width / 2 - 60, 190, 260, 70);

  drawTitleSnake(canvas.width / 2 + 150, 190);

  ctx.font = "16px 'Courier New', monospace";
  ctx.fillStyle = GREEN;
  ctx.textAlign = "center";
  ctx.fillText("BY CHUCK SOMMERVILLE", canvas.width / 2, 250);
  ctx.fillText("REIMAGINED FOR THE BROWSER", canvas.width / 2, 272);

  if (flashOn) {
    ctx.fillStyle = GREEN_BRIGHT;
    ctx.font = "18px 'Courier New', monospace";
    ctx.fillText("PRESS SPACE TO START", canvas.width / 2, 320);
  }

  ctx.font = "12px 'Courier New', monospace";
  ctx.fillStyle = GREEN_DIM;
  ctx.fillText("HOMAGE TO COPYRIGHT 1981 SIRIUS SOFTWARE INC.", canvas.width / 2, 364);
  ctx.textAlign = "left";
}

function render() {
  ctx.fillStyle = BLACK;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (levelData) {
    for (const key of levelData.walls) {
      const [x, y] = key.split(",").map(Number);
      drawDotCell(ARENA_X0 + x, ARENA_Y0 + y, GREEN);
    }

    if (gateOpen) {
      ctx.fillStyle = flashOn ? GREEN_BRIGHT : GREEN_FAINT;
      ctx.fillRect(px(ARENA_X0 + levelData.gate.x), px(ARENA_Y0 + levelData.gate.y), CELL, CELL);
    }

    if (apple) {
      drawApple(ARENA_X0 + apple.x, ARENA_Y0 + apple.y);
    }

    if (snake) drawSnake(snake);

    drawBar(BAR_LEFT_X, timerBar);
    drawBar(BAR_RIGHT_X, timerBar);
  }

  if (state !== STATE.TITLE) drawHud();

  if (state === STATE.TITLE) { drawTitleScreen(); return; }
  if (state === STATE.INTRO) overlay(["LEVEL " + level, "EAT " + appleQuota + " APPLES"]);
  if (state === STATE.DEAD) overlay(["OUCH!", "SNAKES LEFT: " + lives]);
  if (state === STATE.LEVEL_COMPLETE) overlay(["LEVEL " + level + " CLEAR!", "+1 SNAKE"]);
  if (state === STATE.GAME_OVER) overlay(["GAME OVER", "SCORE " + score, "", "PRESS SPACE TO RETRY"]);
}

function drawHud() {
  const leftX = px(ARENA_X0);
  const rightX = px(ARENA_X0) + CELL * Math.floor(ARENA_W / 2) + 20;
  const rowH = 20;
  const y0 = HUD_TOP_PX + 6;

  const applesLeft = levelData ? Math.max(0, appleQuota - applesEaten) : 0;

  drawText("SCORE: " + score, leftX, y0, GREEN, 15);
  drawText("APPLES LEFT: " + applesLeft, leftX, y0 + rowH, GREEN, 15);
  drawText("SNAKES LEFT: " + Math.max(0, lives), leftX, y0 + rowH * 2, GREEN, 15);

  drawText("HI SCORE: " + hiScore, rightX, y0, GREEN, 15);
  drawText("VALUE: " + appleValue(), rightX, y0 + rowH, GREEN, 15);
  drawText("LEVEL: " + level, rightX, y0 + rowH * 2, GREEN, 15);
}

function drawBar(x, value) {
  const top = px(ARENA_Y0);
  const bottom = px(ARENA_Y1 + 1);
  const h = bottom - top;
  const rows = Math.floor(h / CELL);
  const filled = Math.round(rows * value);
  for (let r = 0; r < rows; r++) {
    const on = r >= rows - filled;
    drawDotCell(x, ARENA_Y0 + r, on ? (value > 0.75 ? GREEN_BRIGHT : GREEN_MED) : GREEN_FAINT);
  }
}

function overlay(lines) {
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const startY = canvas.height / 2 - (lines.length * 20) / 2;
  lines.forEach((line, i) => {
    ctx.font = "20px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = GREEN_BRIGHT;
    ctx.fillText(line, canvas.width / 2, startY + i * 24);
  });
  ctx.textAlign = "left";
}

/* ---------- Main loop ---------- */

let lastTime = 0;
function loop(t) {
  const dt = Math.min(0.05, (t - lastTime) / 1000 || 0);
  lastTime = t;

  flashAccum += dt;
  if (flashAccum > 0.25) { flashAccum = 0; flashOn = !flashOn; }

  if (state === STATE.PLAYING) {
    if (!gateOpen) {
      timerBar += timerRate * dt;
      if (timerBar >= 1) {
        timerBar = 0;
        appleQuota += 3;
        Audio8.penalty();
      }
    }
    moveAccum += dt * 1000;
    while (moveAccum >= moveInterval) {
      moveAccum -= moveInterval;
      if (state === STATE.PLAYING) step();
    }
  } else if (state === STATE.INTRO) {
    stateTimer -= dt;
    if (stateTimer <= 0) state = STATE.PLAYING;
  } else if (state === STATE.DEAD) {
    stateTimer -= dt;
    if (stateTimer <= 0) respawnSnake();
  } else if (state === STATE.LEVEL_COMPLETE) {
    stateTimer -= dt;
    if (stateTimer <= 0) { level++; startLevel(level); }
  }

  render();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
