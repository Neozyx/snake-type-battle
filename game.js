/* ============================================================
   Snake Type Battle — a typing game for young kids (ages 5–8)
   Plain JavaScript + Canvas + WebAudio. No dependencies.
   ============================================================ */
'use strict';

/* ---------------- Word banks: ONLY simple words kids know ---------------- */
const WORD_BANKS = {
  1: ['a','b','c','d','e','f','g','h','i','j','k','l','m','n','o','p','q','r','s','t','u','v','w','x','y','z'],
  2: ['at','in','on','it','is','me','we','go','no','up','do','he','so','my','by'],
  3: ['cat','dog','sun','pig','cow','egg','ant','bee','hen','fox','bus','cup','hat','bed','red','run','jam','pie','zoo','mom','dad'],
  4: ['fish','frog','bird','lion','bear','cake','milk','book','ball','star','moon','rain','snow','duck','jump','play','tree','boat'],
  5: ['apple','happy','water','tiger','horse','house','mouse','train','smile','plant','grape','lemon','panda','zebra']
};

/* How many normal snakes to zap before the Boss appears.
   Level 1 is extra long on purpose: ~10 single letters so a total
   beginner can settle in before ever seeing a real word. */
const LEVEL_QUOTA = { 1: 10, 2: 8, 3: 8, 4: 9, 5: 9 };

/* Gentle difficulty: speed (px/sec) and spawn gap (sec) creep up
   only a little each level — never a sudden jump. */
const LEVEL_SPEED = { 1: 26, 2: 32, 3: 38, 4: 44, 5: 50 };
const LEVEL_SPAWN = { 1: 2.6, 2: 2.4, 3: 2.2, 4: 2.0, 5: 1.9 };
const LEVEL_MAX_ON_SCREEN = { 1: 1, 2: 2, 3: 2, 4: 3, 5: 3 };

const SNAKE_COLORS = [
  { body: '#2ed573', dark: '#1e9e54', belly: '#b8f4cd' },
  { body: '#54a0ff', dark: '#2e77d0', belly: '#cfe6ff' },
  { body: '#ff9f43', dark: '#d97c1e', belly: '#ffe3c2' },
  { body: '#a55eea', dark: '#7d3fc4', belly: '#ecd9ff' },
  { body: '#ff6b81', dark: '#d6455c', belly: '#ffd3da' },
  { body: '#1dd1a1', dark: '#10a37c', belly: '#c8f5e8' }
];

/* ---------------- Canvas ---------------- */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const DANGER_Y = H - 118; // snakes that pass this line reach the frog

/* ---------------- DOM ---------------- */
const $ = id => document.getElementById(id);
const hudHearts = $('hud-hearts'), hudLevel = $('hud-level'), hudScore = $('hud-score'),
      hudStars = $('hud-stars'), hudCombo = $('hud-combo'), hudComboWrap = $('hud-combo-wrap'),
      progressFill = $('progress-fill'), progressLabel = $('progress-label');
const overlays = { start: $('overlay-start'), level: $('overlay-level'), over: $('overlay-over'),
                   win: $('overlay-win'), paused: $('overlay-paused') };

function showOverlay(name) {
  for (const key in overlays) overlays[key].classList.toggle('hidden', key !== name);
  if (!name) for (const key in overlays) overlays[key].classList.add('hidden');
}

/* ---------------- Audio (WebAudio only, no files) ---------------- */
const AudioFX = {
  ctx: null, enabled: true,
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  tone(freq, dur, type, vol, when, slideTo) {
    if (!this.enabled) return;
    this.ensure();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + (when || 0);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  },
  keyGood()  { this.tone(660 + Math.random() * 120, 0.09, 'triangle', 0.12); },
  keySoft()  { this.tone(220, 0.12, 'sine', 0.06); },                       // gentle "try again"
  zap() {                                                                 // magic zap
    this.tone(880, 0.18, 'sawtooth', 0.05, 0, 1600);
    this.tone(1320, 0.22, 'triangle', 0.10, 0.02, 1980);
  },
  pop() { this.tone(520, 0.10, 'square', 0.05, 0, 900); },
  heartLost() { this.tone(392, 0.18, 'sine', 0.10); this.tone(330, 0.26, 'sine', 0.10, 0.14); },
  levelUp() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.13, i * 0.11)); },
  bossRoar() { this.tone(140, 0.4, 'sawtooth', 0.07, 0, 90); this.tone(196, 0.35, 'triangle', 0.09, 0.05); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.13, i * 0.13)); }
};

/* ---------------- Game state ---------------- */
let state = 'start'; // start | playing | celebrate | levelDone | gameOver | win | paused
let pausedFrom = 'playing';
let level, score, totalStars, hearts, combo, bestCombo;
let snakes, particles, beams, floaters, confetti;
let target = null;
let defeatedThisLevel, mistakesThisLevel, heartsLostThisLevel, levelStarsEarned;
let spawnTimer, bossSpawned, bossDefeated, timeNow = 0, lastTs = 0;
let usedWords = [];

function resetGame() {
  level = 1; score = 0; totalStars = 0; hearts = 5;
  combo = 0; bestCombo = 0;
  snakes = []; particles = []; beams = []; floaters = []; confetti = [];
  target = null;
  startLevel(1, true);
  updateHUD();
}

function startLevel(lv, fresh) {
  level = lv;
  defeatedThisLevel = 0; mistakesThisLevel = 0; heartsLostThisLevel = 0;
  levelStarsEarned = 0;
  bossSpawned = false; bossDefeated = false;
  snakes = []; target = null; usedWords = [];
  spawnTimer = fresh ? 0.8 : 1.2; // first snake comes quickly but gently
  updateHUD();
}

function pickWord(lv) {
  const bank = WORD_BANKS[lv];
  let word, guard = 0;
  do { word = bank[Math.floor(Math.random() * bank.length)]; guard++; }
  while (usedWords.indexOf(word) !== -1 && guard < 12);
  usedWords.push(word);
  if (usedWords.length > 6) usedWords.shift();
  return word;
}

/* ---------------- Snakes ---------------- */
let snakeId = 0;
function spawnSnake(isBoss) {
  const lv = level;
  const wordLevel = isBoss ? Math.min(5, lv + (lv < 5 ? 1 : 0)) : lv;
  // Boss uses a word from the NEXT level's set (level 5 boss: same set, typed twice).
  const word = isBoss && lv === 5 ? pickWord(5) : (isBoss ? pickWord(wordLevel) : pickWord(lv));
  const laneX = 90 + Math.random() * (W - 180);
  const color = SNAKE_COLORS[Math.floor(Math.random() * SNAKE_COLORS.length)];
  const snake = {
    id: ++snakeId,
    x: laneX, y: isBoss ? -150 : -70,
    word: word, progress: 0,
    speed: isBoss ? LEVEL_SPEED[lv] * 0.55 : LEVEL_SPEED[lv] * (0.9 + Math.random() * 0.2),
    color: color, boss: !!isBoss,
    hp: isBoss ? (lv >= 3 ? 2 : 1) : 1,
    phase: Math.random() * Math.PI * 2,
    wobble: 0, born: timeNow
  };
  snakes.push(snake);
  if (isBoss) AudioFX.bossRoar();
  return snake;
}

function chooseTarget() {
  // Keep typing the same snake once started.
  if (target && snakes.indexOf(target) !== -1 && target.progress > 0) return target;
  // Otherwise target the snake closest to the bottom.
  let best = null;
  for (const s of snakes) if (!best || s.y > best.y) best = s;
  target = best;
  return target;
}

function neededLetter() {
  const t = chooseTarget();
  if (!t) return null;
  return t.word[t.progress] || null;
}

/* ---------------- Particles & effects ---------------- */
function burstStars(x, y, n, colors) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 200;
    particles.push({
      x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
      life: 0.7 + Math.random() * 0.5, age: 0,
      size: 5 + Math.random() * 8,
      color: colors[Math.floor(Math.random() * colors.length)],
      star: Math.random() < 0.6
    });
  }
}
function spawnConfetti() {
  const colors = ['#ff5d8f', '#ff9f43', '#ffd32a', '#2ed573', '#54a0ff', '#a55eea'];
  for (let i = 0; i < 130; i++) {
    confetti.push({
      x: Math.random() * W, y: -20 - Math.random() * 180,
      vx: -30 + Math.random() * 60, vy: 90 + Math.random() * 130,
      w: 7 + Math.random() * 7, h: 10 + Math.random() * 8,
      rot: Math.random() * Math.PI, vr: -3 + Math.random() * 6,
      color: colors[i % colors.length]
    });
  }
}
function addFloater(x, y, text, color) {
  floaters.push({ x: x, y: y, text: text, color: color || '#ff9f43', age: 0, life: 1.0 });
}

/* ---------------- Input ---------------- */
function handleKey(rawKey) {
  if (state !== 'playing') return;
  const key = (rawKey || '').toLowerCase();
  if (!/^[a-z]$/.test(key)) return;
  AudioFX.ensure();
  const t = chooseTarget();
  flashKey(key);
  if (!t) return;
  const want = t.word[t.progress];
  if (key === want) {
    t.progress++;
    AudioFX.keyGood();
    burstStars(t.x + wiggle(t), t.y, 3, ['#ffd32a', '#ffffff']);
    if (t.progress >= t.word.length) completeWord(t);
  } else {
    // Gentle only: a soft wobble and a soft tone. No punishment.
    t.wobble = 1;
    mistakesThisLevel++;
    AudioFX.keySoft();
  }
}

function completeWord(snake) {
  AudioFX.zap();
  setTimeout(() => AudioFX.pop(), 60);
  beams.push({ x1: W / 2 + 34, y1: H - 78, x2: snake.x + wiggle(snake), y2: snake.y, age: 0, life: 0.22 });
  burstStars(snake.x + wiggle(snake), snake.y, snake.boss ? 34 : 18,
             ['#ffd32a', '#ff5d8f', '#54a0ff', '#2ed573', '#ffffff']);
  combo++;
  if (combo > bestCombo) bestCombo = combo;
  const gained = snake.word.length * 10 + Math.min(combo, 10) * 2 + (snake.boss ? 50 : 0);
  score += gained;
  addFloater(snake.x, snake.y - 56, '+' + gained);

  if (snake.boss && snake.hp > 1) {
    // Boss needs the word typed again (higher levels): give it a fresh word.
    snake.hp--;
    snake.progress = 0;
    snake.word = pickWord(Math.min(5, level + (level < 5 ? 1 : 0)));
    snake.wobble = 1;
    addFloater(snake.x, snake.y - 96, 'One more time!', '#a55eea');
    updateHUD();
    return;
  }

  snakes.splice(snakes.indexOf(snake), 1);
  if (target === snake) target = null;

  if (snake.boss) {
    bossDefeated = true;
    finishLevel();
  } else {
    defeatedThisLevel++;
  }
  updateHUD();
}

function snakeEscaped(snake) {
  snakes.splice(snakes.indexOf(snake), 1);
  if (target === snake) target = null;
  hearts--;
  heartsLostThisLevel++;
  combo = 0;
  AudioFX.heartLost();
  burstStars(snake.x, DANGER_Y + 30, 10, ['#cbd8e4', '#ffffff']);
  addFloater(snake.x, DANGER_Y - 6, 'Ouch!', '#ff4757');
  updateHUD();
  if (hearts <= 0) gameOver();
}

function finishLevel() {
  // Stars for this level: kind and simple — based on hearts lost.
  levelStarsEarned = heartsLostThisLevel === 0 ? 3 : (heartsLostThisLevel === 1 ? 2 : 1);
  totalStars += levelStarsEarned;
  state = 'celebrate';
  spawnConfetti();
  AudioFX.levelUp();
  updateHUD();
  setTimeout(() => {
    if (state !== 'celebrate') return;
    if (level >= 5) {
      state = 'win';
      $('win-score').textContent = score;
      $('win-stars-count').textContent = totalStars;
      $('win-combo').textContent = 'x' + bestCombo;
      $('win-stars').innerHTML = starRow(totalStars, 15);
      showOverlay('win');
      AudioFX.win();
    } else {
      state = 'levelDone';
      $('level-done-num').textContent = level;
      $('level-stars').innerHTML = starRow(levelStarsEarned, 3);
      $('level-done-text').textContent =
        levelStarsEarned === 3 ? 'Perfect typing! Not one snake got past you!' :
        levelStarsEarned === 2 ? 'Great typing! Ready for the next level?' :
                                 'Good job! The next level is a tiny bit faster.';
      showOverlay('level');
    }
  }, 2100);
}

function gameOver() {
  state = 'gameOver';
  $('final-score').textContent = score;
  $('final-stars').textContent = totalStars;
  $('final-combo').textContent = 'x' + bestCombo;
  showOverlay('over');
}

function starRow(earned, total) {
  let html = '';
  for (let i = 0; i < total; i++) html += '<span class="' + (i < earned ? 'on' : 'off') + '">&#9733;</span>';
  return html;
}

/* ---------------- HUD ---------------- */
function updateHUD() {
  let heartsHtml = '';
  for (let i = 0; i < 5; i++) heartsHtml += '<span class="' + (i < hearts ? 'heart-on' : 'heart-off') + '">&#10084;</span>';
  hudHearts.innerHTML = heartsHtml;
  hudLevel.textContent = level;
  hudScore.textContent = score;
  hudStars.textContent = totalStars;
  hudCombo.textContent = 'x' + combo;
  hudComboWrap.classList.toggle('hot', combo >= 3);
  const quota = LEVEL_QUOTA[level];
  progressFill.style.width = Math.min(100, defeatedThisLevel / quota * 100) + '%';
  progressLabel.textContent = bossSpawned && !bossDefeated ? 'Boss Snake!' : ('Snakes: ' + defeatedThisLevel + '/' + quota);
  markNeededKey();
}

/* ---------------- On-screen keyboard ---------------- */
const keyEls = {};
(function buildKeyboard() {
  const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const kb = $('keyboard');
  rows.forEach(row => {
    const div = document.createElement('div');
    div.className = 'kb-row';
    row.split('').forEach(ch => {
      const b = document.createElement('button');
      b.className = 'kb-key'; b.textContent = ch; b.type = 'button';
      b.setAttribute('aria-label', 'Letter ' + ch);
      b.addEventListener('pointerdown', e => { e.preventDefault(); handleKey(ch); });
      div.appendChild(b);
      keyEls[ch] = b;
    });
    kb.appendChild(div);
  });
})();

function markNeededKey() {
  for (const ch in keyEls) keyEls[ch].classList.remove('needed');
  if (state !== 'playing') return;
  const need = neededLetter();
  if (need && keyEls[need]) keyEls[need].classList.add('needed');
}
function flashKey(ch) {
  const el = keyEls[ch];
  if (!el) return;
  el.classList.add('good');
  setTimeout(() => el.classList.remove('good'), 160);
}

document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^[a-zA-Z]$/.test(e.key)) { handleKey(e.key); }
  if (e.key === ' ' && state === 'playing') e.preventDefault();
});

/* ---------------- Buttons ---------------- */
$('btn-start').addEventListener('click', () => { AudioFX.ensure(); resetGame(); state = 'playing'; showOverlay(null); updateHUD(); });
$('btn-again').addEventListener('click', () => { AudioFX.ensure(); resetGame(); state = 'playing'; showOverlay(null); updateHUD(); });
$('btn-win-again').addEventListener('click', () => { AudioFX.ensure(); resetGame(); state = 'playing'; showOverlay(null); updateHUD(); });
$('btn-next').addEventListener('click', () => {
  AudioFX.ensure();
  startLevel(level + 1, false);
  state = 'playing'; showOverlay(null); updateHUD();
});
$('btn-restart').addEventListener('click', () => { resetGame(); state = 'start'; showOverlay('start'); });
$('btn-sound').addEventListener('click', function () {
  AudioFX.enabled = !AudioFX.enabled;
  this.textContent = AudioFX.enabled ? 'Sound: On' : 'Sound: Off';
  if (AudioFX.enabled) AudioFX.keyGood();
});
function setPaused(p) {
  if (p && (state === 'playing' || state === 'celebrate')) {
    pausedFrom = state; state = 'paused'; showOverlay('paused');
  } else if (!p && state === 'paused') {
    state = pausedFrom; showOverlay(null);
  }
  $('btn-pause').textContent = state === 'paused' ? 'Resume' : 'Pause';
}
$('btn-pause').addEventListener('click', () => setPaused(state !== 'paused'));
$('btn-resume').addEventListener('click', () => setPaused(false));

/* ---------------- Drawing ---------------- */
function wiggle(s) { return Math.sin(timeNow * 3 + s.phase) * 12; }

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#8fdcff'); sky.addColorStop(0.7, '#c9f2ff'); sky.addColorStop(1, '#e8ffd9');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // soft hills
  ctx.fillStyle = '#a8e063';
  ctx.beginPath(); ctx.ellipse(W * 0.15, H + 30, 340, 110, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8fd653';
  ctx.beginPath(); ctx.ellipse(W * 0.88, H + 40, 380, 120, 0, 0, Math.PI * 2); ctx.fill();
  // ground strip where the frog stands
  ctx.fillStyle = '#7ec850'; ctx.fillRect(0, H - 92, W, 92);
  ctx.fillStyle = '#6ab840'; ctx.fillRect(0, H - 92, W, 8);
  // danger line (dashed, friendly)
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 4; ctx.setLineDash([16, 14]);
  ctx.beginPath(); ctx.moveTo(0, DANGER_Y + 26); ctx.lineTo(W, DANGER_Y + 26); ctx.stroke();
  ctx.setLineDash([]);
  // clouds
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  drawCloud(140 + Math.sin(timeNow * 0.1) * 8, 60, 1);
  drawCloud(700 + Math.cos(timeNow * 0.08) * 10, 44, 0.8);
  drawCloud(460, 110, 0.6);
  // flowers on the grass
  const flowerColors = ['#ff5d8f', '#ffd32a', '#ffffff', '#a55eea'];
  for (let i = 0; i < 14; i++) {
    const fx = (i * 173) % W, fy = H - 26 - (i % 3) * 18;
    ctx.fillStyle = flowerColors[i % 4];
    for (let p = 0; p < 5; p++) {
      const a = p / 5 * Math.PI * 2;
      ctx.beginPath(); ctx.arc(fx + Math.cos(a) * 4, fy + Math.sin(a) * 4, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ff9f43';
    ctx.beginPath(); ctx.arc(fx, fy, 2.6, 0, Math.PI * 2); ctx.fill();
  }
}
function drawCloud(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.arc(28, 6, 20, 0, Math.PI * 2); ctx.arc(-28, 8, 18, 0, Math.PI * 2);
  ctx.fill(); ctx.restore();
}

function drawStarShape(x, y, r, color) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = i / 10 * Math.PI * 2 - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath(); ctx.fill(); ctx.restore();
}

/* The player: a friendly frog wizard with a magic wand */
function drawFrog() {
  const cx = W / 2, baseY = H - 16;
  ctx.save(); ctx.translate(cx, baseY);
  const bobY = Math.sin(timeNow * 2) * 2;
  ctx.translate(0, bobY);
  // body
  ctx.fillStyle = '#3ecf6f';
  ctx.beginPath(); ctx.ellipse(0, -34, 44, 36, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9ffb8';
  ctx.beginPath(); ctx.ellipse(0, -26, 26, 22, 0, 0, Math.PI * 2); ctx.fill();
  // feet
  ctx.fillStyle = '#2eb85c';
  ctx.beginPath(); ctx.ellipse(-34, -4, 16, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(34, -4, 16, 8, 0, 0, Math.PI * 2); ctx.fill();
  // eyes on stalks
  ctx.strokeStyle = '#2eb85c'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(-16, -62); ctx.lineTo(-20, -80); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(16, -62); ctx.lineTo(20, -80); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(-21, -84, 12, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(21, -84, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#243b53';
  ctx.beginPath(); ctx.arc(-21, -83, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(21, -83, 5.5, 0, Math.PI * 2); ctx.fill();
  // smile
  ctx.strokeStyle = '#17557a'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, -52, 13, 0.25 * Math.PI, 0.75 * Math.PI); ctx.stroke();
  // cheeks
  ctx.fillStyle = 'rgba(255,120,150,0.55)';
  ctx.beginPath(); ctx.arc(-30, -48, 7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(30, -48, 7, 0, Math.PI * 2); ctx.fill();
  // wizard hat
  ctx.fillStyle = '#7d3fc4';
  ctx.beginPath();
  ctx.moveTo(-30, -66); ctx.quadraticCurveTo(-6, -118, 14, -128);
  ctx.quadraticCurveTo(10, -96, 30, -66); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5b2a99';
  ctx.beginPath(); ctx.ellipse(0, -65, 36, 8, 0, 0, Math.PI * 2); ctx.fill();
  drawStarShape(-4, -96, 7, '#ffd32a');
  drawStarShape(12, -80, 5, '#ffd32a');
  // wand arm + wand, pointing up-right toward the snakes
  ctx.strokeStyle = '#3ecf6f'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(30, -44); ctx.lineTo(46, -62); ctx.stroke();
  ctx.strokeStyle = '#a06a2c'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(44, -60); ctx.lineTo(66, -96); ctx.stroke();
  const tw = 0.6 + 0.4 * Math.sin(timeNow * 6);
  drawStarShape(68, -100, 10 * tw + 4, '#ffd32a');
  ctx.restore();
}

function drawSnake(s) {
  const headX = s.x + wiggle(s), headY = s.y;
  const segs = s.boss ? 11 : 8;
  const gap = s.boss ? 17 : 13;
  const baseR = s.boss ? 30 : 21;
  // body: slithering segments trailing upward, sine-wave offsets
  for (let i = segs; i >= 1; i--) {
    const segY = headY - i * gap;
    const segX = s.x + Math.sin(timeNow * 3 + s.phase + i * 0.55) * (8 + i * 1.6);
    const r = baseR * (1 - i / (segs + 4));
    ctx.fillStyle = i % 2 === 0 ? s.color.body : s.color.dark;
    ctx.beginPath(); ctx.arc(segX, segY, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = s.color.belly;
    ctx.beginPath(); ctx.arc(segX, segY + r * 0.35, r * 0.45, 0, Math.PI * 2); ctx.fill();
  }
  // head
  ctx.fillStyle = s.color.body;
  ctx.beginPath(); ctx.arc(headX, headY, baseR + 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = s.color.belly;
  ctx.beginPath(); ctx.ellipse(headX, headY + baseR * 0.42, baseR * 0.55, baseR * 0.34, 0, 0, Math.PI * 2); ctx.fill();
  // eyes (big and friendly)
  const eo = baseR * 0.38;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(headX - eo, headY - baseR * 0.25, baseR * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(headX + eo, headY - baseR * 0.25, baseR * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#243b53';
  ctx.beginPath(); ctx.arc(headX - eo, headY - baseR * 0.2, baseR * 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(headX + eo, headY - baseR * 0.2, baseR * 0.15, 0, Math.PI * 2); ctx.fill();
  // smile + tongue
  ctx.strokeStyle = '#17557a'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(headX, headY + baseR * 0.18, baseR * 0.42, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  ctx.strokeStyle = '#ff5d8f'; ctx.lineWidth = 3.5;
  const flick = Math.sin(timeNow * 5 + s.phase) > 0.4 ? 8 : 3;
  ctx.beginPath(); ctx.moveTo(headX, headY + baseR + 2);
  ctx.lineTo(headX, headY + baseR + 2 + flick); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(headX, headY + baseR + 2 + flick);
  ctx.lineTo(headX - 4, headY + baseR + 5 + flick); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(headX, headY + baseR + 2 + flick);
  ctx.lineTo(headX + 4, headY + baseR + 5 + flick); ctx.stroke();
  if (s.boss) { // golden crown for the boss
    ctx.fillStyle = '#ffd32a';
    const cy = headY - baseR - 12;
    ctx.beginPath();
    ctx.moveTo(headX - 20, cy + 14); ctx.lineTo(headX - 20, cy);
    ctx.lineTo(headX - 10, cy + 9); ctx.lineTo(headX, cy - 4);
    ctx.lineTo(headX + 10, cy + 9); ctx.lineTo(headX + 20, cy);
    ctx.lineTo(headX + 20, cy + 14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#d9a400'; ctx.lineWidth = 2; ctx.stroke();
  }
  drawBubble(s, headX, headY);
}

function drawBubble(s, headX, headY) {
  const word = s.word;
  const fontSize = s.boss ? 40 : 34;
  ctx.font = '800 ' + fontSize + 'px "Baloo 2", "Fredoka", sans-serif';
  const spacing = fontSize * 0.78;
  const textW = spacing * word.length;
  const padX = 20, bw = textW + padX * 2 - (spacing - fontSize * 0.6);
  const bh = fontSize + 26;
  const bx = headX - bw / 2;
  const topSegY = headY - (s.boss ? 11 : 8) * (s.boss ? 17 : 13);
  let by = topSegY - bh - 26;
  if (by < 6) by = 6;
  const shake = s.wobble > 0 ? Math.sin(timeNow * 40) * 4 * s.wobble : 0;
  const isTarget = (s === target);
  ctx.save();
  ctx.translate(shake, 0);
  // bubble
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = isTarget ? '#ff9f43' : '#cbd8e4';
  ctx.lineWidth = isTarget ? 5 : 3;
  roundRect(bx, by, bw, bh, 18); ctx.fill(); ctx.stroke();
  // little tail
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(headX - 9, by + bh - 2); ctx.lineTo(headX + 9, by + bh - 2); ctx.lineTo(headX, by + bh + 12);
  ctx.closePath(); ctx.fill();
  // letters
  ctx.textBaseline = 'middle';
  for (let i = 0; i < word.length; i++) {
    const lx = bx + padX + i * spacing;
    if (i < s.progress) ctx.fillStyle = '#2ed573';                 // done: green
    else if (i === s.progress && isTarget) ctx.fillStyle = '#ff9f43'; // next: orange
    else ctx.fillStyle = '#243b53';
    ctx.fillText(word[i], lx, by + bh / 2 + 2);
    if (i === s.progress && isTarget) { // pulsing underline on the next letter
      const uw = ctx.measureText(word[i]).width;
      ctx.fillStyle = '#ff9f43';
      const pulse = 3 + Math.sin(timeNow * 6) * 1.2;
      roundRect(lx, by + bh - 12, uw, pulse + 2, 3); ctx.fill();
    }
  }
  // boss HP hearts
  if (s.boss && s.hp > 1) {
    ctx.fillStyle = '#ff4757'; ctx.font = '20px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText('♥'.repeat(s.hp), bx + bw - 8, by - 12);
    ctx.textAlign = 'left';
  }
  ctx.restore();
  // bouncing arrow over the targeted snake
  if (isTarget && state === 'playing') {
    const ay = by - 16 + Math.sin(timeNow * 5) * 5;
    ctx.fillStyle = '#ff9f43';
    ctx.beginPath();
    ctx.moveTo(headX - 13, ay - 14); ctx.lineTo(headX + 13, ay - 14); ctx.lineTo(headX, ay + 4);
    ctx.closePath(); ctx.fill();
  }
}

function drawEffects(dt) {
  // zap beams
  beams = beams.filter(b => (b.age += dt) < b.life);
  for (const b of beams) {
    ctx.strokeStyle = 'rgba(255,211,42,0.95)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    const mx = (b.x1 + b.x2) / 2 + 14, my = (b.y1 + b.y2) / 2 - 10;
    ctx.lineTo(mx, my); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(mx, my); ctx.lineTo(b.x2, b.y2); ctx.stroke();
  }
  // sparkle particles
  particles = particles.filter(p => (p.age += dt) < p.life);
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt;
    const a = 1 - p.age / p.life;
    ctx.globalAlpha = a;
    if (p.star) drawStarShape(p.x, p.y, p.size, p.color);
    else { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  // floating score text
  floaters = floaters.filter(f => (f.age += dt) < f.life);
  for (const f of floaters) {
    ctx.globalAlpha = 1 - f.age / f.life;
    ctx.font = '800 26px "Baloo 2", sans-serif';
    ctx.fillStyle = f.color; ctx.textAlign = 'center';
    ctx.fillText(f.text, f.x, f.y - f.age * 44);
    ctx.textAlign = 'left'; ctx.globalAlpha = 1;
  }
  // confetti
  if (confetti.length) {
    confetti = confetti.filter(c => c.y < H + 30);
    for (const c of confetti) {
      c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
      ctx.fillStyle = c.color; ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
  }
}

/* ---------------- Update ---------------- */
function update(dt) {
  if (state === 'playing') {
    // spawn normal snakes until the level quota is met
    if (!bossSpawned && defeatedThisLevel < LEVEL_QUOTA[level]) {
      spawnTimer -= dt;
      const onScreen = snakes.filter(s => !s.boss).length;
      if (spawnTimer <= 0 && onScreen < LEVEL_MAX_ON_SCREEN[level]) {
        spawnSnake(false);
        spawnTimer = LEVEL_SPAWN[level] * (0.85 + Math.random() * 0.3);
      }
    } else if (!bossSpawned && defeatedThisLevel >= LEVEL_QUOTA[level] && snakes.length === 0) {
      bossSpawned = true;
      spawnSnake(true);
      addFloater(W / 2, 120, 'Here comes the Boss Snake!', '#a55eea');
    }
    for (let i = snakes.length - 1; i >= 0; i--) {
      const s = snakes[i];
      s.y += s.speed * dt;
      if (s.wobble > 0) s.wobble = Math.max(0, s.wobble - dt * 3);
      if (s.y >= DANGER_Y) snakeEscaped(s);
    }
    chooseTarget();
    markNeededKey();
  }
  if (state === 'paused') {
    ctx.fillStyle = 'rgba(36,59,83,0.55)';
    ctx.font = '700 54px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', W / 2, H / 2);
    ctx.textAlign = 'left';
  }
}

/* ---------------- Main loop ---------------- */
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0);
  lastTs = ts;
  if (state !== 'paused') timeNow += dt;
  if (state === 'playing' || state === 'celebrate' || state === 'paused') update(dt);
  drawBackground();
  // draw non-target snakes first, target last (on top)
  const ordered = snakes.slice().sort((a, b) => (a === target ? 1 : 0) - (b === target ? 1 : 0));
  for (const s of ordered) drawSnake(s);
  drawFrog();
  drawEffects(state === 'paused' ? 0 : dt);
  requestAnimationFrame(frame);
}

/* ---------------- Boot ---------------- */
resetGame();
state = 'start';
showOverlay('start');
updateHUD();
requestAnimationFrame(frame);
