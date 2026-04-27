// ──────────────────────────────────────────────────────────────
// PUFF!  horizontal pufferfish maze game
// ──────────────────────────────────────────────────────────────

const MAZE = [
  "#######################",
  "#o.........#.........o#",
  "#.###.####.#.####.###.#",
  "#.....................#",
  "#.#.####.#...#.####.#.#",
  "#.#...#.#.....#.#...#.#",
  "#.#.#.#.#.###.#.#.#.#.#",
  "#...#...#.GGG.#...#...#",
  "#.#.#.#.#.###.#.#.#.#.#",
  "#.#...#.#.....#.#...#.#",
  "#.###.####.#.####.###.#",
  "#o.........P.........o#",
  "#######################"
];
const COLS = MAZE[0].length;
const ROWS = MAZE.length;
const CELL = 30;

const PRED_BASE_SPEED = 0.092;
const PRED_RANDOMNESS = 0.05;
const DOLPHIN_BASE_SPEED = 0.12;
const INFLATE_DURATION = 5 * 60;
const SUB_STEP = CELL * 0.1;

let walls, bubbles, kelps;
let pufferStart, predStarts;
let puffer, predators;
let dolphin = null;
let score = 0, lives = 3, totalDots = 0, eatenDots = 0, hiScore = 0;
let inflateTime = 0;
let gameState = 'ready';
let paused = false;
let muted = false;
let particles = [];
let popups = [];
let rageBanner = { text: '', life: 0 };
let lastRageLevel = 0;

let bgSparkles = [];
let corals = [];
let seaweeds = [];
let jellyfish = [];
let schools = [];

let pufferSize = 1;
let pufferColor = [255, 200, 80];
let oceanFlags = { coral: true, seaweed: true, jellyfish: false, schools: false, ambient: true };
let dolphinEnabled = false;

let audioCtx = null;
let audioReady = false;

// ──────────────────────────────────────────────────────────────
// Setup
// ──────────────────────────────────────────────────────────────
function setup() {
  createCanvas(COLS * CELL, ROWS * CELL);
  parseMaze();
  resetGame();
  initSparkles();
  initCorals();
  initSeaweeds();
  initJellyfish();
  initSchools();
  setupControls();
  updateStatsDOM();
}

// ──────────────────────────────────────────────────────────────
// Maze
// ──────────────────────────────────────────────────────────────
function parseMaze() {
  walls = []; bubbles = []; kelps = []; predStarts = [];
  for (let y = 0; y < ROWS; y++) {
    walls.push([]);
    for (let x = 0; x < COLS; x++) {
      const c = MAZE[y][x];
      walls[y].push(c === '#');
      if (c === '.') bubbles.push({ x, y, eaten: false });
      if (c === 'o') kelps.push({ x, y, eaten: false });
      if (c === 'P') pufferStart = { x, y };
      if (c === 'G') predStarts.push({ x, y });
    }
  }
  totalDots = bubbles.length + kelps.length;
}

function resetGame() {
  if (score > hiScore) hiScore = score;
  score = 0; lives = 3; inflateTime = 0; eatenDots = 0; paused = false;
  particles = []; popups = [];
  rageBanner.life = 0;
  lastRageLevel = 0;
  for (const b of bubbles) b.eaten = false;
  for (const k of kelps) k.eaten = false;
  resetPositions();
  if (dolphinEnabled) spawnDolphin();
  else dolphin = null;
}

function resetPositions() {
  puffer = {
    x: pufferStart.x * CELL + CELL / 2,
    y: pufferStart.y * CELL + CELL / 2,
    dir: { x: 0, y: 0 },
    nextDir: { x: 0, y: 0 },
    speed: CELL * 0.1,
    radius: CELL * 0.4,
    _r: CELL * 0.4 * pufferSize
  };
  const palette = [[255, 110, 130], [120, 220, 255], [255, 180, 90]];
  const startDirs = [{x:-1,y:0},{x:1,y:0},{x:-1,y:0}];
  predators = predStarts.map((s, i) => ({
    x: s.x * CELL + CELL / 2,
    y: s.y * CELL + CELL / 2,
    dir: startDirs[i % 3],
    renderAngle: atan2(startDirs[i % 3].y, startDirs[i % 3].x),
    speed: CELL * PRED_BASE_SPEED,
    color: palette[i % 3],
    scared: false, eaten: false,
    startX: s.x * CELL + CELL / 2,
    startY: s.y * CELL + CELL / 2,
    wiggle: random(TWO_PI)
  }));
  if (dolphin) {
    dolphin.x = dolphin.startX;
    dolphin.y = dolphin.startY;
    dolphin.dir = { x: 1, y: 0 };
    dolphin.renderAngle = 0;
    dolphin.scared = false;
    dolphin.eaten = false;
  }
}

function spawnDolphin() {
  const sx = 1 * CELL + CELL / 2;
  const sy = 1 * CELL + CELL / 2;
  dolphin = {
    x: sx, y: sy,
    startX: sx, startY: sy,
    dir: { x: 1, y: 0 },
    renderAngle: 0,
    speed: CELL * DOLPHIN_BASE_SPEED,
    scared: false,
    eaten: false,
    wiggle: random(TWO_PI)
  };
}

// ──────────────────────────────────────────────────────────────
// Rage escalation
// ──────────────────────────────────────────────────────────────
function getRageMultiplier() {
  const progress = totalDots > 0 ? eatenDots / totalDots : 0;
  if (progress >= 0.9) return 1.15;
  if (progress >= 0.75) return 1.10;
  if (progress >= 0.5) return 1.05;
  return 1.0;
}

function checkRageEscalation() {
  const rage = getRageMultiplier();
  let level = 0;
  if (rage >= 1.15) level = 3;
  else if (rage >= 1.10) level = 2;
  else if (rage >= 1.05) level = 1;
  if (level > lastRageLevel) {
    sfxRageUp();
    if (level === 1) showRageBanner('PREDATORS SPEED UP');
    else if (level === 2) showRageBanner('PREDATORS ENRAGE');
    else showRageBanner('FULL DANGER MODE');
    lastRageLevel = level;
  }
}

function showRageBanner(text) {
  rageBanner.text = text;
  rageBanner.life = 1.0;
}

// ──────────────────────────────────────────────────────────────
// Decor init
// ──────────────────────────────────────────────────────────────
function initSparkles() {
  bgSparkles = [];
  for (let i = 0; i < 36; i++) {
    bgSparkles.push({
      x: random(width), y: random(height),
      r: random(0.5, 2.2), s: random(0.05, 0.3), a: random(40, 130)
    });
  }
}
function initCorals() {
  corals = [];
  for (let i = 0; i < 7; i++) {
    let x, y, attempts = 0;
    do {
      x = floor(random(2, COLS - 2));
      y = floor(random(2, ROWS - 2));
      attempts++;
    } while (walls[y][x] && attempts < 50);
    corals.push({
      cx: x * CELL + CELL/2 + random(-3, 3),
      cy: y * CELL + CELL/2 + random(-3, 3),
      branches: 4 + floor(random(3)),
      tone: floor(random(3)),
      size: random(7, 11)
    });
  }
}
function initSeaweeds() {
  seaweeds = [];
  for (let i = 0; i < 9; i++) {
    seaweeds.push({
      x: random(width),
      h: random(35, 80),
      segs: 7,
      phase: random(TWO_PI),
      speed: random(0.018, 0.04)
    });
  }
}
function initJellyfish() {
  jellyfish = [];
  for (let i = 0; i < 3; i++) {
    jellyfish.push({
      x: random(width), y: random(height),
      vx: random(-0.3, 0.3), vy: random(-0.45, -0.1),
      size: random(14, 20),
      pulse: random(TWO_PI),
      hue: floor(random(3))
    });
  }
}
function initSchools() {
  schools = [];
  for (let s = 0; s < 2; s++) {
    const fish = [];
    for (let i = 0; i < 9; i++) {
      fish.push({
        offsetX: random(-30, 60),
        offsetY: random(-15, 15),
        flicker: random(TWO_PI)
      });
    }
    const dir = random([-1, 1]);
    schools.push({
      x: random(-100, width),
      y: random(40, height - 40),
      vx: dir * random(0.6, 1.2),
      fish, dir,
      color: [random(120, 255), random(150, 220), random(80, 180)]
    });
  }
}

// ──────────────────────────────────────────────────────────────
// Movement helpers
// ──────────────────────────────────────────────────────────────
function tileIsWall(tx, ty) {
  if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) return true;
  return walls[ty][tx];
}
function canOccupy(x, y, r) {
  return !tileIsWall(floor((x - r) / CELL), floor((y - r) / CELL))
      && !tileIsWall(floor((x + r) / CELL), floor((y - r) / CELL))
      && !tileIsWall(floor((x - r) / CELL), floor((y + r) / CELL))
      && !tileIsWall(floor((x + r) / CELL), floor((y + r) / CELL));
}
function snapToCenter(p) { return floor(p / CELL) * CELL + CELL / 2; }
function nearCenter(x, y, tol) {
  return abs(x - snapToCenter(x)) < tol && abs(y - snapToCenter(y)) < tol;
}

function easeAngle(current, target, k) {
  let diff = target - current;
  while (diff > PI) diff -= TWO_PI;
  while (diff < -PI) diff += TWO_PI;
  return current + diff * k;
}

// ──────────────────────────────────────────────────────────────
// Updates
// ──────────────────────────────────────────────────────────────
function updatePuffer() {
  const r = puffer.radius * 0.85;
  if (puffer.nextDir.x !== 0 || puffer.nextDir.y !== 0) {
    if (nearCenter(puffer.x, puffer.y, max(3, CELL * 0.15))) {
      const cx = snapToCenter(puffer.x);
      const cy = snapToCenter(puffer.y);
      const tx = cx + puffer.nextDir.x * CELL * 0.6;
      const ty = cy + puffer.nextDir.y * CELL * 0.6;
      if (canOccupy(tx, ty, r)) {
        puffer.x = cx; puffer.y = cy;
        puffer.dir = { ...puffer.nextDir };
        puffer.nextDir = { x: 0, y: 0 };
      }
    }
  }
  const nx = puffer.x + puffer.dir.x * puffer.speed;
  const ny = puffer.y + puffer.dir.y * puffer.speed;
  if (canOccupy(nx, ny, r)) { puffer.x = nx; puffer.y = ny; }
  else {
    if (puffer.dir.x !== 0) puffer.x = snapToCenter(puffer.x);
    if (puffer.dir.y !== 0) puffer.y = snapToCenter(puffer.y);
  }
}

function chasePathing(p, randomness) {
  const cx = snapToCenter(p.x);
  const cy = snapToCenter(p.y);
  const dx = p.x - cx;
  const dy = p.y - cy;
  const tol = max(2, CELL * 0.15);

  // Not in the snap-zone of any cell center
  if (abs(dx) >= tol || abs(dy) >= tol) return;

  // Already past center moving in the current direction — don't snap backward.
  // This is the key check that keeps the dolphin (and predators) from
  // oscillating between "snapped to center" and "moved one step out".
  const pastX = p.dir.x !== 0 && p.dir.x * dx > 0.5;
  const pastY = p.dir.y !== 0 && p.dir.y * dy > 0.5;
  if (pastX || pastY) return;

  // Snap to the center, then pick a new heading
  p.x = cx;
  p.y = cy;
  const cardinals = [{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:0,y:-1}];
  const valid = cardinals.filter(d => {
    if (d.x === -p.dir.x && d.y === -p.dir.y && (p.dir.x !== 0 || p.dir.y !== 0)) return false;
    return canOccupy(p.x + d.x * CELL * 0.7, p.y + d.y * CELL * 0.7, CELL * 0.3);
  });
  if (valid.length === 0) { p.dir = { x: -p.dir.x, y: -p.dir.y }; return; }
  let best = valid[0];
  let bestDist = p.scared ? -Infinity : Infinity;
  for (const d of valid) {
    const tx = p.x + d.x * CELL, ty = p.y + d.y * CELL;
    const dd = (tx - puffer.x) ** 2 + (ty - puffer.y) ** 2;
    if (p.scared ? dd > bestDist : dd < bestDist) { bestDist = dd; best = d; }
  }
  if (randomness > 0 && random() < randomness) best = random(valid);
  p.dir = best;
}

// Sub-step movement. With the directional check inside chasePathing,
// it's safe to call every sub-step — it only snaps when actually approaching
// a cell center, never backward. Any snap distance gets deducted from the
// frame's remaining motion so the entity can't get a free boost.
function moveEntitySmooth(p, totalSp, randomness) {
  let remaining = totalSp;
  let safety = 30;
  while (remaining > 0.001 && safety-- > 0) {
    const oldX = p.x, oldY = p.y;
    chasePathing(p, randomness);
    const snapDist = abs(p.x - oldX) + abs(p.y - oldY);
    if (snapDist > 0.001) {
      remaining -= snapDist;
      if (remaining <= 0.001) break;
    }
    const step = min(SUB_STEP, remaining);
    const nx = p.x + p.dir.x * step;
    const ny = p.y + p.dir.y * step;
    if (canOccupy(nx, ny, CELL * 0.3)) {
      p.x = nx;
      p.y = ny;
      remaining -= step;
    } else {
      // Wall hit (rare — chasePathing usually routes around) — stop here
      if (p.dir.x !== 0) p.x = snapToCenter(p.x);
      if (p.dir.y !== 0) p.y = snapToCenter(p.y);
      remaining = 0;
    }
  }
}

function updatePredators() {
  const rage = getRageMultiplier();
  for (const p of predators) {
    p.wiggle += 0.2;
    if (p.eaten) {
      const dx = p.startX - p.x, dy = p.startY - p.y;
      const d = sqrt(dx*dx + dy*dy);
      if (d < CELL * 0.2) { p.x = p.startX; p.y = p.startY; p.eaten = false; p.scared = false; }
      else { const sp = CELL * 0.18; p.x += (dx/d) * sp; p.y += (dy/d) * sp; }
      continue;
    }
    const baseSp = p.scared ? p.speed * 0.55 : p.speed * rage;
    moveEntitySmooth(p, baseSp, PRED_RANDOMNESS);
  }
}

function updateDolphin() {
  if (!dolphin) return;
  const rage = getRageMultiplier();
  dolphin.wiggle += 0.28;
  if (dolphin.eaten) {
    const dx = dolphin.startX - dolphin.x, dy = dolphin.startY - dolphin.y;
    const d = sqrt(dx*dx + dy*dy);
    if (d < CELL * 0.2) {
      dolphin.x = dolphin.startX; dolphin.y = dolphin.startY;
      dolphin.eaten = false; dolphin.scared = false;
    } else {
      const sp = CELL * 0.22;
      dolphin.x += (dx/d) * sp;
      dolphin.y += (dy/d) * sp;
    }
    return;
  }
  const baseSp = dolphin.scared ? dolphin.speed * 0.6 : dolphin.speed * rage;
  moveEntitySmooth(dolphin, baseSp, 0);
}

function checkCollisions() {
  for (const b of bubbles) {
    if (b.eaten) continue;
    const bx = b.x * CELL + CELL / 2, by = b.y * CELL + CELL / 2;
    if ((puffer.x - bx) ** 2 + (puffer.y - by) ** 2 < (puffer.radius * 0.85) ** 2) {
      b.eaten = true; score += 10; eatenDots++;
      spawnBubbleParticles(bx, by); sfxBubble();
      checkRageEscalation();
    }
  }
  for (const k of kelps) {
    if (k.eaten) continue;
    const kx = k.x * CELL + CELL / 2, ky = k.y * CELL + CELL / 2;
    if ((puffer.x - kx) ** 2 + (puffer.y - ky) ** 2 < (puffer.radius * 1.1) ** 2) {
      k.eaten = true; score += 50; eatenDots++;
      inflateTime = INFLATE_DURATION;
      for (const p of predators) if (!p.eaten) p.scared = true;
      if (dolphin && !dolphin.eaten) dolphin.scared = true;
      spawnKelpParticles(kx, ky); sfxKelp();
      checkRageEscalation();
    }
  }
  for (const p of predators) {
    if (p.eaten) continue;
    const d2 = (puffer.x - p.x) ** 2 + (puffer.y - p.y) ** 2;
    const hit = (puffer.radius + CELL * 0.3) ** 2 * 0.55;
    if (d2 < hit) {
      if (p.scared) {
        p.eaten = true; score += 200;
        addPopup(p.x, p.y, '+200', [255, 240, 130]);
        spawnEatBurst(p.x, p.y); sfxEatPredator();
      } else { die(); return; }
    }
  }
  if (dolphin && !dolphin.eaten) {
    const d2 = (puffer.x - dolphin.x) ** 2 + (puffer.y - dolphin.y) ** 2;
    const hit = (puffer.radius + CELL * 0.4) ** 2 * 0.55;
    if (d2 < hit) {
      if (dolphin.scared) {
        dolphin.eaten = true; score += 500;
        addPopup(dolphin.x, dolphin.y, '+500', [180, 255, 220]);
        spawnEatBurst(dolphin.x, dolphin.y);
        sfxEatPredator();
      } else { die(); return; }
    }
  }
  if (eatenDots >= totalDots) { gameState = 'win'; sfxWin(); }
}

function die() {
  lives--; sfxLose();
  if (lives <= 0) { gameState = 'lose'; sfxGameOver(); }
  else { inflateTime = 0; resetPositions(); }
}

// ──────────────────────────────────────────────────────────────
// Particles + popups
// ──────────────────────────────────────────────────────────────
function spawnBubbleParticles(x, y) {
  for (let i = 0; i < 4; i++) particles.push({
    x, y, vx: random(-0.5, 0.5), vy: random(-1.8, -0.4),
    life: 1, decay: random(0.04, 0.06), r: random(2, 4),
    color: [180, 230, 255]
  });
}
function spawnKelpParticles(x, y) {
  for (let i = 0; i < 14; i++) {
    const a = random(TWO_PI);
    particles.push({
      x, y, vx: cos(a) * random(0.6, 2), vy: sin(a) * random(0.6, 1.8) - 1,
      life: 1, decay: random(0.018, 0.03), r: random(2.5, 5),
      color: [120, 235, 145]
    });
  }
}
function spawnEatBurst(x, y) {
  for (let i = 0; i < 18; i++) {
    const a = random(TWO_PI);
    particles.push({
      x, y, vx: cos(a) * random(1.5, 4), vy: sin(a) * random(1.5, 4),
      life: 1, decay: random(0.025, 0.04), r: random(2, 4.5),
      color: [255, 230, 140]
    });
  }
}
function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy;
    p.vy *= 0.98; p.vx *= 0.98;
    p.life -= p.decay;
    if (p.life <= 0) particles.splice(i, 1);
  }
}
function drawParticles() {
  noStroke();
  for (const p of particles) {
    fill(p.color[0], p.color[1], p.color[2], 230 * p.life);
    circle(p.x, p.y, p.r * 2 * (0.5 + p.life * 0.5));
  }
}

function addPopup(x, y, text, color) { popups.push({ x, y, text, color, life: 1 }); }
function updatePopups() {
  for (let i = popups.length - 1; i >= 0; i--) {
    popups[i].y -= 0.7;
    popups[i].life -= 0.018;
    if (popups[i].life <= 0) popups.splice(i, 1);
  }
}
function drawPopups() {
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(14);
  for (const p of popups) {
    const a = 255 * constrain(p.life * 1.4, 0, 1);
    fill(0, 0, 0, a * 0.5);
    text(p.text, p.x + 1, p.y + 1);
    fill(p.color[0], p.color[1], p.color[2], a);
    text(p.text, p.x, p.y);
  }
  textStyle(NORMAL);
}

function drawRageBanner() {
  if (rageBanner.life <= 0) return;
  push();
  textAlign(CENTER, CENTER);
  textFont('Courier New');
  textStyle(BOLD);
  const a = 255 * constrain(rageBanner.life, 0, 1);
  fill(0, 0, 0, a * 0.6);
  textSize(28);
  text(rageBanner.text, width / 2 + 2, height * 0.32 + 2);
  fill(255, 80, 80, a);
  text(rageBanner.text, width / 2, height * 0.32);
  rageBanner.life -= 0.012;
  pop();
}

// ──────────────────────────────────────────────────────────────
// Decor drawing
// ──────────────────────────────────────────────────────────────
function drawAmbientSparkles() {
  if (!oceanFlags.ambient) return;
  noStroke();
  for (const s of bgSparkles) {
    s.y -= s.s;
    if (s.y < -5) { s.y = height + 5; s.x = random(width); }
    fill(180, 220, 255, s.a * (0.6 + 0.4 * sin(frameCount * 0.04 + s.x)));
    circle(s.x, s.y, s.r);
  }
}
function drawCorals() {
  if (!oceanFlags.coral) return;
  noStroke();
  const tones = [[255, 130, 150], [255, 170, 110], [240, 140, 200]];
  for (const c of corals) {
    const col = tones[c.tone];
    push();
    translate(c.cx, c.cy);
    for (let i = 0; i < c.branches; i++) {
      const a = (TWO_PI / c.branches) * i + frameCount * 0.005;
      const len = c.size + sin(frameCount * 0.04 + i) * 1.2;
      fill(col[0], col[1], col[2], 90);
      ellipse(cos(a) * len * 0.55, sin(a) * len * 0.55, len * 0.55, len * 0.85);
    }
    fill(col[0], col[1] + 20, col[2], 130);
    circle(0, 0, c.size * 0.85);
    pop();
  }
}
function drawSeaweeds() {
  if (!oceanFlags.seaweed) return;
  noFill();
  strokeWeight(2);
  for (const s of seaweeds) {
    stroke(60, 180, 110, 130);
    beginShape();
    const baseY = height + 4;
    for (let i = 0; i <= s.segs; i++) {
      const t = i / s.segs;
      const wave = sin(frameCount * s.speed + s.phase + t * 4) * 7 * t;
      vertex(s.x + wave, baseY - i * (s.h / s.segs));
    }
    endShape();
  }
  noStroke();
}
function updateJellyfish() {
  if (!oceanFlags.jellyfish) return;
  for (const j of jellyfish) {
    j.x += j.vx; j.y += j.vy;
    j.pulse += 0.05;
    if (j.x < -30) j.x = width + 30;
    if (j.x > width + 30) j.x = -30;
    if (j.y < -40) j.y = height + 40;
    if (j.y > height + 40) j.y = -40;
  }
}
function drawJellyfish() {
  if (!oceanFlags.jellyfish) return;
  const palettes = [[255, 180, 220], [200, 170, 255], [170, 230, 240]];
  for (const j of jellyfish) {
    const col = palettes[j.hue];
    push();
    translate(j.x, j.y);
    const pulseScale = 1 + sin(j.pulse) * 0.1;
    stroke(col[0], col[1], col[2], 100);
    strokeWeight(1.2);
    noFill();
    for (let t = 0; t < 5; t++) {
      const tx = (-j.size / 2 + (t / 4) * j.size) * pulseScale;
      beginShape();
      for (let i = 0; i < 6; i++) {
        const wx = tx + sin(j.pulse * 1.5 + t + i * 0.3) * 2;
        vertex(wx, j.size * 0.5 + i * j.size * 0.25);
      }
      endShape();
    }
    noStroke();
    fill(col[0], col[1], col[2], 110);
    arc(0, 0, j.size * 1.7 * pulseScale, j.size * 1.7 * pulseScale, PI, TWO_PI);
    fill(255, 255, 255, 90);
    arc(0, 0, j.size * 1.0 * pulseScale, j.size * 1.0 * pulseScale, PI, TWO_PI);
    pop();
  }
}
function updateSchools() {
  if (!oceanFlags.schools) return;
  for (const s of schools) {
    s.x += s.vx;
    s.y += sin(frameCount * 0.02 + s.x * 0.01) * 0.4;
    if (s.vx > 0 && s.x > width + 100) { s.x = -100; s.y = random(40, height - 40); }
    if (s.vx < 0 && s.x < -100) { s.x = width + 100; s.y = random(40, height - 40); }
  }
}
function drawSchools() {
  if (!oceanFlags.schools) return;
  for (const s of schools) {
    push();
    translate(s.x, s.y);
    noStroke();
    fill(s.color[0], s.color[1], s.color[2], 180);
    for (const f of s.fish) {
      const wobble = sin(frameCount * 0.1 + f.flicker) * 1.5;
      const fx = f.offsetX, fy = f.offsetY + wobble;
      ellipse(fx, fy, 7, 3.5);
      const tdir = s.dir > 0 ? -1 : 1;
      triangle(fx + tdir * 3, fy, fx + tdir * 5, fy - 1.6, fx + tdir * 5, fy + 1.6);
    }
    pop();
  }
}

// ──────────────────────────────────────────────────────────────
// Maze drawing
// ──────────────────────────────────────────────────────────────
function drawMaze() {
  noStroke();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (walls[y][x]) { fill(14, 28, 60); rect(x * CELL, y * CELL, CELL, CELL); }
    }
  }
  stroke(80, 170, 255, 200);
  strokeWeight(1.5);
  noFill();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (!walls[y][x]) continue;
      const px = x * CELL, py = y * CELL;
      const inset = 2.5;
      if (y === 0 || !walls[y - 1][x]) line(px + 2, py + inset, px + CELL - 2, py + inset);
      if (y === ROWS - 1 || !walls[y + 1][x]) line(px + 2, py + CELL - inset, px + CELL - 2, py + CELL - inset);
      if (x === 0 || !walls[y][x - 1]) line(px + inset, py + 2, px + inset, py + CELL - 2);
      if (x === COLS - 1 || !walls[y][x + 1]) line(px + CELL - inset, py + 2, px + CELL - inset, py + CELL - 2);
    }
  }
}
function drawBubbles() {
  noStroke();
  for (const b of bubbles) {
    if (b.eaten) continue;
    const bx = b.x * CELL + CELL / 2, by = b.y * CELL + CELL / 2;
    const t = sin(frameCount * 0.05 + b.x + b.y) * 0.5;
    fill(180, 230, 255, 230);
    circle(bx, by, 5 + t);
    fill(255, 255, 255, 200);
    circle(bx - 1, by - 1.4, 1.8);
  }
}
function drawKelp() {
  noStroke();
  for (const k of kelps) {
    if (k.eaten) continue;
    const kx = k.x * CELL + CELL / 2, ky = k.y * CELL + CELL / 2;
    const pulse = sin(frameCount * 0.1 + k.x) * 2;
    for (let i = 4; i > 0; i--) {
      fill(110, 230, 130, 18);
      circle(kx, ky, 18 + pulse + i * 5);
    }
    fill(80, 200, 110);
    circle(kx, ky, 13 + pulse);
    fill(180, 255, 200);
    circle(kx - 2, ky - 2, 5);
  }
}

// ──────────────────────────────────────────────────────────────
// Pufferfish
// ──────────────────────────────────────────────────────────────
function drawPuffer() {
  push();
  translate(puffer.x, puffer.y);
  const inflated = inflateTime > 0;
  const flashing = inflated && inflateTime < 90 && floor(frameCount / 6) % 2 === 0;
  const baseR = puffer.radius * pufferSize;
  const targetR = inflated ? baseR * 1.6 : baseR;
  puffer._r += (targetR - puffer._r) * 0.18;
  const r = puffer._r;
  const [pr, pg, pb] = pufferColor;

  const spikeFactor = constrain((r - baseR) / (baseR * 0.6), 0, 1);
  if (spikeFactor > 0.05) {
    stroke(pr * 0.9, pg * 0.7, pb * 0.5, 230);
    strokeWeight(2);
    for (let i = 0; i < 14; i++) {
      const a = (TWO_PI / 14) * i + frameCount * 0.015;
      const len = 9 * spikeFactor;
      line(cos(a) * (r * 0.95), sin(a) * (r * 0.95), cos(a) * (r + len), sin(a) * (r + len));
    }
  }
  noStroke();
  const boost = inflated ? 15 : 0;
  fill(min(255, pr + boost), min(255, pg + boost), pb);
  circle(0, 0, r * 2);
  fill(min(255, pr + 50), min(255, pg + 50), min(255, pb + 80), 200);
  ellipse(0, r * 0.25, r * 1.4, r * 0.85);
  fill(255, 130, 110, 130);
  circle(-r * 0.55, r * 0.05, r * 0.35);
  circle(r * 0.55, r * 0.05, r * 0.35);
  const fx = puffer.dir.x, fy = puffer.dir.y;
  const eyeOff = r * 0.12;
  fill(255);
  circle(-r * 0.3 + fx * eyeOff, -r * 0.18 + fy * eyeOff, r * 0.42);
  circle(r * 0.3 + fx * eyeOff, -r * 0.18 + fy * eyeOff, r * 0.42);
  fill(20, 20, 30);
  circle(-r * 0.3 + fx * eyeOff * 2.4, -r * 0.18 + fy * eyeOff * 2.4, r * 0.22);
  circle(r * 0.3 + fx * eyeOff * 2.4, -r * 0.18 + fy * eyeOff * 2.4, r * 0.22);
  fill(255, 255, 255, 220);
  circle(-r * 0.27 + fx * eyeOff * 2.4, -r * 0.22 + fy * eyeOff * 2.4, r * 0.08);
  circle(r * 0.33 + fx * eyeOff * 2.4, -r * 0.22 + fy * eyeOff * 2.4, r * 0.08);
  noFill();
  stroke(180, 90, 80);
  strokeWeight(1.5);
  if (inflated) {
    fill(120, 40, 60);
    ellipse(0, r * 0.4, r * 0.32, r * 0.28);
    noFill();
  } else {
    arc(0, r * 0.32, r * 0.5, r * 0.3, 0.25, PI - 0.25);
  }
  if (flashing) { noStroke(); fill(255, 255, 255, 80); circle(0, 0, r * 2); }
  pop();
}

// ──────────────────────────────────────────────────────────────
// Predators
// ──────────────────────────────────────────────────────────────
function drawPredators() {
  const rage = getRageMultiplier();
  const showRage = rage > 1.0;
  const rageIntensity = (rage - 1) / 0.15;
  for (const p of predators) {
    push();
    translate(p.x, p.y);
    const r = CELL * 0.42;

    if (showRage && !p.scared && !p.eaten) {
      noStroke();
      const pulse = 0.7 + 0.3 * sin(frameCount * 0.15 + p.wiggle);
      for (let i = 3; i > 0; i--) {
        fill(255, 60, 60, 22 * rageIntensity * pulse);
        circle(0, 0, r * (2.0 + i * 0.45));
      }
    }

    let targetAngle = atan2(p.dir.y, p.dir.x);
    if (p.dir.x === 0 && p.dir.y === 0) targetAngle = p.renderAngle;
    p.renderAngle = easeAngle(p.renderAngle, targetAngle, 0.25);
    rotate(p.renderAngle);

    let bodyCol;
    if (p.eaten) bodyCol = color(70, 90, 120, 140);
    else if (p.scared) {
      const flash = inflateTime < 90 && floor(frameCount / 6) % 2 === 0;
      bodyCol = flash ? color(220, 230, 255) : color(70, 100, 220);
    } else if (showRage) {
      const tint = rageIntensity * 30;
      bodyCol = color(p.color[0] + tint, p.color[1] - tint * 0.4, p.color[2] - tint * 0.4);
    } else bodyCol = color(p.color[0], p.color[1], p.color[2]);
    const tailWag = sin(p.wiggle) * 0.3;
    noStroke();
    fill(bodyCol);
    push();
    translate(-r * 0.9, 0);
    rotate(tailWag);
    triangle(0, 0, -r * 0.7, -r * 0.55, -r * 0.7, r * 0.55);
    pop();
    ellipse(0, 0, r * 2.1, r * 1.3);
    fill(red(bodyCol) * 0.7, green(bodyCol) * 0.7, blue(bodyCol) * 0.7);
    triangle(0, -r * 0.55, -r * 0.4, -r * 0.95, r * 0.25, -r * 0.55);
    if (!p.eaten && !p.scared) { fill(255, 255, 255, 70); ellipse(0, 0, r * 1.6, r * 0.4); }
    fill(255);
    circle(r * 0.5, -r * 0.18, r * 0.38);
    fill(p.scared ? color(255, 100, 100) : color(20, 20, 30));
    circle(r * 0.55, -r * 0.18, r * 0.2);
    fill(255);
    circle(r * 0.6, -r * 0.22, r * 0.07);
    if (p.scared && !p.eaten) {
      stroke(20);
      strokeWeight(1.2);
      noFill();
      arc(r * 0.4, r * 0.15, r * 0.4, r * 0.25, PI + 0.3, TWO_PI - 0.3);
    }
    pop();
  }
}

// ──────────────────────────────────────────────────────────────
// Dolphin
// ──────────────────────────────────────────────────────────────
function drawDolphin() {
  if (!dolphin) return;
  const rage = getRageMultiplier();
  const showRage = rage > 1.0;
  const rageIntensity = (rage - 1) / 0.15;
  push();
  translate(dolphin.x, dolphin.y);
  const r = CELL * 0.45;

  if (showRage && !dolphin.scared && !dolphin.eaten) {
    noStroke();
    const pulse = 0.7 + 0.3 * sin(frameCount * 0.15 + dolphin.wiggle);
    for (let i = 3; i > 0; i--) {
      fill(255, 60, 60, 22 * rageIntensity * pulse);
      circle(0, 0, r * (2.0 + i * 0.45));
    }
  }

  let targetAngle = atan2(dolphin.dir.y, dolphin.dir.x);
  if (dolphin.dir.x === 0 && dolphin.dir.y === 0) targetAngle = dolphin.renderAngle;
  dolphin.renderAngle = easeAngle(dolphin.renderAngle, targetAngle, 0.22);
  rotate(dolphin.renderAngle);

  let bodyCol;
  if (dolphin.eaten) bodyCol = color(80, 100, 130, 140);
  else if (dolphin.scared) {
    const flash = inflateTime < 90 && floor(frameCount / 6) % 2 === 0;
    bodyCol = flash ? color(220, 230, 255) : color(80, 110, 200);
  } else bodyCol = color(120, 145, 175);
  const tailWag = sin(dolphin.wiggle) * 0.4;
  noStroke();
  push();
  translate(-r * 1.0, 0);
  rotate(tailWag);
  fill(red(bodyCol) * 0.85, green(bodyCol) * 0.85, blue(bodyCol) * 0.85);
  triangle(0, 0, -r * 0.55, -r * 0.7, -r * 0.45, 0);
  triangle(0, 0, -r * 0.55, r * 0.7, -r * 0.45, 0);
  pop();
  fill(bodyCol);
  ellipse(0, 0, r * 2.4, r * 1.0);
  fill(225, 235, 245, 200);
  ellipse(0, r * 0.25, r * 1.8, r * 0.4);
  fill(red(bodyCol) * 0.78, green(bodyCol) * 0.78, blue(bodyCol) * 0.78);
  triangle(0, -r * 0.42, -r * 0.45, -r * 0.95, r * 0.3, -r * 0.5);
  fill(bodyCol);
  triangle(r * 1.0, -r * 0.16, r * 1.0, r * 0.16, r * 1.4, 0);
  if (!dolphin.eaten) {
    fill(255);
    circle(r * 0.55, -r * 0.12, r * 0.3);
    fill(dolphin.scared ? color(255, 100, 100) : color(20, 20, 30));
    circle(r * 0.62, -r * 0.12, r * 0.16);
    fill(255);
    circle(r * 0.66, -r * 0.16, r * 0.06);
    if (dolphin.scared) {
      stroke(20); strokeWeight(1.2); noFill();
      arc(r * 0.85, r * 0.18, r * 0.22, r * 0.18, PI + 0.3, TWO_PI - 0.3);
    } else {
      stroke(40, 60, 90); strokeWeight(1.2); noFill();
      arc(r * 0.85, r * 0.13, r * 0.32, r * 0.2, -0.2, PI + 0.2);
    }
  }
  pop();
}

// ──────────────────────────────────────────────────────────────
// Screens
// ──────────────────────────────────────────────────────────────
function drawReadyScreen() {
  push();
  fill(0, 10, 30, 200);
  rect(0, 0, width, height);
  textAlign(CENTER, CENTER);
  textFont('Courier New');
  fill(255, 215, 90);
  textStyle(BOLD);
  textSize(34);
  text('PUFF!', width / 2, 48);
  fill(200, 230, 255);
  textStyle(NORMAL);
  textSize(11);
  text('a pufferfish maze game', width / 2, 76);
  fill(255, 220, 130);
  textStyle(BOLD);
  textSize(12);
  text('YOUR MISSION', width / 2, 108);
  textAlign(LEFT, CENTER);
  fill(220, 235, 255);
  textStyle(NORMAL);
  textSize(11);
  const colL = 90;
  const colR = width / 2 + 30;
  text('▸  Eat ALL the plankton', colL, 140);
  text('▸  Grab GREEN KELP to puff up', colR, 140);
  text('▸  Inflated, you can EAT predators', colL, 168);
  text('▸  3 lives total. Don\'t lose them all', colR, 168);
  textAlign(CENTER, CENTER);
  fill(255, 140, 130);
  textStyle(BOLD);
  textSize(10);
  text('WARNING: predators speed up as you progress', width / 2, 202);
  fill(150, 200, 240);
  textStyle(BOLD);
  textSize(10);
  text('CONTROLS', width / 2, 232);
  fill(200, 230, 255);
  textStyle(NORMAL);
  textSize(11);
  text('arrow keys or WASD to swim', width / 2, 252);
  const pulse = 0.85 + 0.15 * sin(frameCount * 0.06);
  fill(255, 230, 120, 220 * pulse);
  textStyle(BOLD);
  textSize(20);
  text('PRESS SPACE TO BEGIN', width / 2, 322);
  pop();
}

function drawPausedScreen() {
  push();
  fill(0, 10, 30, 180);
  rect(0, 0, width, height);
  textAlign(CENTER, CENTER);
  textFont('Courier New');
  textStyle(BOLD);
  fill(220, 230, 255);
  textSize(38);
  text('PAUSED', width / 2, height * 0.45);
  fill(150, 200, 240);
  textStyle(NORMAL);
  textSize(12);
  text('press P to resume', width / 2, height * 0.58);
  pop();
}

function drawWinScreen() {
  push();
  fill(0, 10, 30, 215);
  rect(0, 0, width, height);
  textAlign(CENTER, CENTER);
  textFont('Courier New');
  textStyle(BOLD);
  fill(140, 255, 170);
  textSize(32);
  text('MISSION COMPLETE!', width / 2, 70);
  fill(255, 245, 200);
  textStyle(NORMAL);
  textSize(12);
  text('You cleared the entire reef of plankton.', width / 2, 100);
  text('The ocean is safe again.', width / 2, 120);
  drawStatsCard(width / 2, 210, true);
  const pulse = 0.85 + 0.15 * sin(frameCount * 0.06);
  fill(255, 230, 120, 220 * pulse);
  textStyle(BOLD);
  textSize(16);
  text('PRESS SPACE FOR A NEW ROUND', width / 2, 340);
  pop();
}

function drawLoseScreen() {
  push();
  fill(0, 10, 30, 215);
  rect(0, 0, width, height);
  textAlign(CENTER, CENTER);
  textFont('Courier New');
  textStyle(BOLD);
  fill(255, 130, 140);
  textSize(38);
  text('GAME OVER', width / 2, 70);
  fill(255, 200, 220);
  textStyle(NORMAL);
  textSize(12);
  text('The predators got you.', width / 2, 100);
  text('Try again. The kelp helps you fight back.', width / 2, 120);
  drawStatsCard(width / 2, 210, false);
  const pulse = 0.85 + 0.15 * sin(frameCount * 0.06);
  fill(255, 230, 120, 220 * pulse);
  textStyle(BOLD);
  textSize(16);
  text('PRESS SPACE TO TRY AGAIN', width / 2, 340);
  pop();
}

function drawStatsCard(cx, cy, isWin) {
  push();
  noStroke();
  fill(20, 40, 70, 220);
  rectMode(CENTER);
  rect(cx, cy, 320, 100, 4);
  rectMode(CORNER);
  textAlign(LEFT, CENTER);
  textFont('Courier New');
  const lx = cx - 140;
  const rx = cx + 140;
  let row = cy - 32;
  const rowH = 22;
  fill(150, 200, 240);
  textStyle(NORMAL);
  textSize(10);
  text('PLANKTON', lx, row);
  textAlign(RIGHT, CENTER);
  fill(255);
  textStyle(BOLD);
  textSize(13);
  const pct = totalDots > 0 ? round((eatenDots / totalDots) * 100) : 0;
  text(eatenDots + '/' + totalDots + '  (' + pct + '%)', rx, row);
  row += rowH;
  textAlign(LEFT, CENTER);
  fill(150, 200, 240);
  textStyle(NORMAL);
  textSize(10);
  text('SCORE', lx, row);
  textAlign(RIGHT, CENTER);
  fill(255, 230, 130);
  textStyle(BOLD);
  textSize(13);
  text(String(score), rx, row);
  row += rowH;
  textAlign(LEFT, CENTER);
  fill(150, 200, 240);
  textStyle(NORMAL);
  textSize(10);
  text('BEST', lx, row);
  textAlign(RIGHT, CENTER);
  const isNewBest = score > hiScore;
  fill(isNewBest ? color(140, 255, 170) : color(255, 220, 130));
  textStyle(BOLD);
  textSize(13);
  text(String(max(hiScore, score)) + (isNewBest ? '  NEW!' : ''), rx, row);
  pop();
}

// ──────────────────────────────────────────────────────────────
// Audio
// ──────────────────────────────────────────────────────────────
function initAudio() {
  if (audioReady) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    audioReady = true;
  } catch (e) { audioReady = false; }
}
function playTone({freq=440, freqEnd=null, duration=0.1, type='sine', volume=0.1, attack=0.005}) {
  if (!audioReady || muted) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (freqEnd != null) osc.frequency.exponentialRampToValueAtTime(max(20, freqEnd), now + duration);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(volume, now + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}
function sfxBubble() { playTone({freq: 1000 + random(-150, 250), duration: 0.07, type: 'sine', volume: 0.05}); }
function sfxKelp() {
  playTone({freq: 220, freqEnd: 880, duration: 0.35, type: 'triangle', volume: 0.13});
  setTimeout(() => playTone({freq: 660, freqEnd: 1320, duration: 0.28, type: 'sine', volume: 0.07}), 50);
}
function sfxEatPredator() { playTone({freq: 600, freqEnd: 150, duration: 0.32, type: 'sawtooth', volume: 0.1}); }
function sfxLose() { playTone({freq: 350, freqEnd: 90, duration: 0.5, type: 'square', volume: 0.12}); }
function sfxGameOver() {
  [400, 320, 250, 180].forEach((f, i) => setTimeout(() =>
    playTone({freq: f, duration: 0.22, type: 'triangle', volume: 0.12}), i * 130));
}
function sfxWin() {
  [600, 800, 1000, 1300, 1500].forEach((f, i) => setTimeout(() =>
    playTone({freq: f, duration: 0.22, type: 'triangle', volume: 0.13}), i * 110));
}
function sfxRageUp() {
  playTone({freq: 180, freqEnd: 380, duration: 0.45, type: 'sawtooth', volume: 0.13});
  setTimeout(() => playTone({freq: 280, freqEnd: 540, duration: 0.4, type: 'square', volume: 0.08}), 100);
}

// ──────────────────────────────────────────────────────────────
// Main loop
// ──────────────────────────────────────────────────────────────
function draw() {
  background(3, 16, 38);
  drawAmbientSparkles();
  drawCorals();
  drawSeaweeds();
  drawSchools();
  drawMaze();
  drawBubbles();
  drawKelp();

  if (gameState === 'play' && !paused) {
    updatePuffer();
    updatePredators();
    updateDolphin();
    checkCollisions();
    updateParticles();
    updatePopups();
    updateJellyfish();
    updateSchools();
    if (inflateTime > 0) {
      inflateTime--;
      if (inflateTime === 0) {
        for (const p of predators) p.scared = false;
        if (dolphin) dolphin.scared = false;
      }
    }
  }

  drawPredators();
  drawDolphin();
  drawPuffer();
  drawParticles();
  drawJellyfish();
  drawPopups();
  drawRageBanner();

  if (gameState === 'ready') drawReadyScreen();
  else if (gameState === 'win') drawWinScreen();
  else if (gameState === 'lose') drawLoseScreen();
  else if (paused) drawPausedScreen();

  updateStatsDOM();
}

// ──────────────────────────────────────────────────────────────
// Input
// ──────────────────────────────────────────────────────────────
function mousePressed() {
  initAudio();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  if (mouseX < 0 || mouseX > width || mouseY < 0 || mouseY > height) return;
  if (gameState === 'ready') { gameState = 'play'; return; }
  if (gameState === 'win' || gameState === 'lose') { resetGame(); gameState = 'ready'; return; }
}

function keyPressed() {
  initAudio();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  if (key === 'm' || key === 'M') { toggleMute(); return; }
  if (key === 'p' || key === 'P') { if (gameState === 'play') paused = !paused; return; }
  if (gameState === 'ready') {
    if (key === ' ' || keyCode === ENTER) gameState = 'play';
    return;
  }
  if (gameState === 'win' || gameState === 'lose') {
    if (key === ' ') { resetGame(); gameState = 'ready'; }
    return;
  }
  if (paused) return;
  if (keyCode === LEFT_ARROW || key === 'a' || key === 'A') puffer.nextDir = { x: -1, y: 0 };
  else if (keyCode === RIGHT_ARROW || key === 'd' || key === 'D') puffer.nextDir = { x: 1, y: 0 };
  else if (keyCode === UP_ARROW || key === 'w' || key === 'W') puffer.nextDir = { x: 0, y: -1 };
  else if (keyCode === DOWN_ARROW || key === 's' || key === 'S') puffer.nextDir = { x: 0, y: 1 };
  if ([32, 37, 38, 39, 40].includes(keyCode)) return false;
}

// ──────────────────────────────────────────────────────────────
// DOM controls + stats
// ──────────────────────────────────────────────────────────────
function setupControls() {
  document.getElementById('size').addEventListener('input', e => {
    pufferSize = parseFloat(e.target.value);
  });
  document.querySelectorAll('.swatch').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.swatch').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      pufferColor = btn.dataset.color.split(',').map(Number);
    });
  });
  ['coral', 'seaweed', 'jellyfish', 'schools', 'ambient'].forEach(id => {
    const el = document.getElementById(id);
    el.addEventListener('change', () => { oceanFlags[id] = el.checked; });
  });
  document.getElementById('dolphin').addEventListener('change', e => {
    dolphinEnabled = e.target.checked;
    if (dolphinEnabled) spawnDolphin();
    else dolphin = null;
  });
  document.getElementById('pause').addEventListener('click', () => {
    if (gameState === 'play') paused = !paused;
  });
  document.getElementById('mute').addEventListener('click', toggleMute);
  document.getElementById('restart').addEventListener('click', () => {
    resetGame();
    gameState = 'ready';
  });
}

function toggleMute() {
  muted = !muted;
  document.getElementById('mute').textContent = muted ? 'Unmute (M)' : 'Mute (M)';
}

function getTaskText() {
  if (gameState === 'ready') return 'Press space to start your mission';
  if (gameState === 'win') return 'Mission complete. Well done!';
  if (gameState === 'lose') return 'Game over. Click restart to try again';
  if (paused) return 'Paused. Press P to resume';
  if (inflateTime > 0) return 'Puffed up! Eat predators for bonus points';
  const rage = getRageMultiplier();
  if (rage >= 1.15) return 'DANGER! Predators at top speed';
  if (rage >= 1.10) return 'Predators are enraged. Stay sharp';
  if (rage >= 1.05) return 'Predators are speeding up';
  if (eatenDots < totalDots * 0.3) return 'Task: Eat the green kelp to puff up';
  return 'Keep collecting plankton, watch out for predators';
}

function updateStatsDOM() {
  const sEl = document.getElementById('score');
  const lEl = document.getElementById('lives');
  const pEl = document.getElementById('puffed');
  const bEl = document.getElementById('best');
  const tEl = document.getElementById('task');
  const prEl = document.getElementById('progress');
  if (!sEl) return;
  sEl.textContent = String(score).padStart(5, '0');
  lEl.textContent = '●'.repeat(max(0, lives)) + '○'.repeat(max(0, 3 - lives));
  pEl.textContent = inflateTime > 0 ? ceil(inflateTime / 60) + 's' : '—';
  bEl.textContent = String(max(hiScore, score)).padStart(5, '0');
  tEl.textContent = getTaskText();
}