/* ============================================================
   Snake Word Battle — a picture word game for young kids (ages 5–8)
   Plain JavaScript + Canvas + WebAudio. No dependencies.

   Two snake types:
   - Missing-letter snakes (Levels 1–5): a picture card and a word
     with 1–2 letters missing. Pick the missing letter from 3 big
     choice buttons, or type it.
   - Full-word snakes (Levels 4–5 only): the whole word is hidden —
     type every letter, one by one.
   ============================================================ */
'use strict';

/* ---------------- Word banks: ONLY animals and fruit kids know ---------------- */
/* w = word, e = picture (emoji) */
const WORD_LIST = [
  // Animals
  { w: 'cat', e: '🐱' }, { w: 'dog', e: '🐶' }, { w: 'pig', e: '🐷' },
  { w: 'cow', e: '🐮' }, { w: 'hen', e: '🐔' }, { w: 'bee', e: '🐝' },
  { w: 'ant', e: '🐜' }, { w: 'fox', e: '🦊' }, { w: 'owl', e: '🦉' },
  { w: 'fish', e: '🐟' }, { w: 'frog', e: '🐸' }, { w: 'lion', e: '🦁' },
  { w: 'bear', e: '🐻' }, { w: 'duck', e: '🦆' }, { w: 'goat', e: '🐐' },
  { w: 'bird', e: '🐦' },
  { w: 'zebra', e: '🦓' }, { w: 'tiger', e: '🐯' }, { w: 'panda', e: '🐼' },
  { w: 'horse', e: '🐴' }, { w: 'mouse', e: '🐭' }, { w: 'snake', e: '🐍' },
  { w: 'monkey', e: '🐵' }, { w: 'rabbit', e: '🐰' },
  // Fruit
  { w: 'apple', e: '🍎' }, { w: 'pear', e: '🍐' }, { w: 'peach', e: '🍑' },
  { w: 'lemon', e: '🍋' }, { w: 'banana', e: '🍌' }, { w: 'grape', e: '🍇' },
  { w: 'orange', e: '🍊' }, { w: 'kiwi', e: '🥝' }, { w: 'mango', e: '🥭' },
  { w: 'cherry', e: '🍒' }, { w: 'melon', e: '🍉' }, { w: 'berry', e: '🍓' }
];
const POOLS = { 3: [], 4: [], 5: [], 6: [] };
WORD_LIST.forEach(en => { POOLS[en.w.length].push(en); });
/* Level 1 is extra gentle: 3-letter words whose MIDDLE letter is a vowel,
   and only that middle letter is missing (c_t, d_g, p_g…). */
const L1_POOL = POOLS[3].filter(en => 'aeiou'.indexOf(en.w[1]) !== -1);

function levelPool(lv) {
  if (lv === 1) return L1_POOL;
  if (lv === 2) return POOLS[3].concat(POOLS[4]);
  return POOLS[4].concat(POOLS[5]); // level 3
}
function bossPool(lv) {
  if (lv === 1) return POOLS[3].concat(POOLS[4]);
  if (lv === 2) return POOLS[4];
  if (lv === 3) return POOLS[4].concat(POOLS[5]);
  if (lv === 4) return POOLS[5];
  return POOLS[5].concat(POOLS[6]); // level 5
}

/* How many words to finish before the Boss appears. */
const LEVEL_QUOTA = { 1: 8, 2: 8, 3: 8, 4: 8, 5: 8 };

/* Gentle difficulty: snake speed (px/sec) creeps up only a little
   each level — never a sudden jump. One snake at a time, always:
   young kids think about ONE picture word at a time. */
const LEVEL_SPEED = { 1: 22, 2: 26, 3: 30, 4: 34, 5: 38 };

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
let projectiles = [];        // magic stars flying from the wand to a snake
let frogCast = 0;            // seconds left of the frog's cast animation
let mysteryTipShown = false; // "Mystery snake!" hint floater shown this run?
let target = null;
let wordsDone, mistakesThisLevel, heartsLostThisLevel, levelStarsEarned;
let spawnTimer, bossSpawned, timeNow = 0, lastTs = 0;
let usedWords = [];

function resetGame() {
  level = 1; score = 0; totalStars = 0; hearts = 5;
  combo = 0; bestCombo = 0;
  snakes = []; particles = []; beams = []; floaters = []; confetti = [];
  projectiles = []; frogCast = 0; mysteryTipShown = false;
  target = null;
  startLevel(1, true);
  updateHUD();
}

function startLevel(lv, fresh) {
  level = lv;
  wordsDone = 0; mistakesThisLevel = 0; heartsLostThisLevel = 0;
  levelStarsEarned = 0;
  bossSpawned = false;
  snakes = []; target = null; usedWords = [];
  projectiles = []; frogCast = 0;
  spawnTimer = fresh ? 0.6 : 1.0; // first snake comes quickly but gently
  updateHUD();
  syncChoiceUI();
}

function pickEntry(pool) {
  let entry, guard = 0;
  do { entry = pool[Math.floor(Math.random() * pool.length)]; guard++; }
  while (usedWords.indexOf(entry.w) !== -1 && guard < 12);
  usedWords.push(entry.w);
  if (usedWords.length > 6) usedWords.shift();
  return entry;
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function pickBlanks(word, n) {
  const positions = [];
  for (let i = 0; i < word.length; i++) positions.push(i);
  return shuffle(positions).slice(0, n).sort((a, b) => a - b);
}

/* ---------------- Snakes & words ---------------- */
let snakeId = 0;

function setWord(s, entry, kind, blanks) {
  s.word = entry.w;
  s.emoji = entry.e;
  s.kind = kind;                    // 'missing' | 'full'
  s.blanks = blanks || [];          // missing-letter positions (missing type)
  s.filledCount = 0;                // blanks filled so far (missing type)
  s.typed = 0;                      // letters typed so far (full type)
  s.wrongForBlank = 0;              // wrong picks on the current blank
  s.wrongAtPos = 0;                 // wrong keys on the current letter (full type)
  s.wrongTotal = 0;                 // wrong tries on this word (mystery reveal)
}

/* Boss words: always missing-letter type with 2 blanks (3 on Level 5) —
   EXCEPT the Level 5 boss, whose second word is a full-word type. */
function setBossWord(s, isFirstWord) {
  if (!isFirstWord && level === 5) {
    setWord(s, pickEntry(POOLS[5].concat(POOLS[6])), 'full', []);
    return;
  }
  const entry = pickEntry(bossPool(level));
  setWord(s, entry, 'missing', pickBlanks(entry.w, level === 5 ? 3 : 2));
}

function spawnSnake(isBoss) {
  const lv = level;
  const laneX = 130 + Math.random() * (W - 260);
  const color = SNAKE_COLORS[Math.floor(Math.random() * SNAKE_COLORS.length)];
  const snake = {
    id: ++snakeId,
    x: laneX, y: isBoss ? -150 : -70,
    word: '', emoji: '', kind: 'missing', blanks: [],
    filledCount: 0, typed: 0, wrongForBlank: 0, wrongAtPos: 0,
    speed: isBoss ? LEVEL_SPEED[lv] * 0.5 : LEVEL_SPEED[lv] * (0.9 + Math.random() * 0.2),
    color: color, boss: !!isBoss,
    wordsLeft: 1,
    mystery: false, revealed: false, wrongTotal: 0,
    frozen: false, hitT: 0, shotPending: false,
    phase: Math.random() * Math.PI * 2,
    wobble: 0, born: timeNow
  };
  if (isBoss) {
    snake.wordsLeft = lv >= 3 ? 2 : 1; // bosses on Levels 3+ need two words
    setBossWord(snake, true);
    AudioFX.bossRoar();
  } else if (lv <= 3) {
    const entry = pickEntry(levelPool(lv));
    let blanks;
    if (lv === 1) blanks = [1];                       // middle vowel only
    else if (lv === 2) blanks = pickBlanks(entry.w, 1);
    else blanks = pickBlanks(entry.w,                 // level 3: 1, then some 2
      (wordsDone >= Math.ceil(LEVEL_QUOTA[3] / 2) && Math.random() < 0.6) ? 2 : 1);
    setWord(snake, entry, 'missing', blanks);
  } else {
    // Levels 4–5: mix missing-letter snakes and full-word snakes, ~half each.
    if (Math.random() < 0.5) {
      const entry = pickEntry(lv === 4 ? POOLS[4].concat(POOLS[5]) : POOLS[5].concat(POOLS[6]));
      setWord(snake, entry, 'full', []);
    } else {
      const entry = pickEntry(POOLS[5].concat(POOLS[6]));
      setWord(snake, entry, 'missing', pickBlanks(entry.w, 2));
    }
  }
  // Level 5 only: about 1 in 3 regular snakes is a MYSTERY snake — the
  // picture hides behind a big "?" and the kid works from the letters
  // alone. (Bosses always keep their picture.) Two wrong tries reveal it.
  if (!isBoss && lv === 5 && Math.random() < 1 / 3) {
    snake.mystery = true;
    if (!mysteryTipShown) {
      mysteryTipShown = true;
      addFloater(W / 2, 120, 'Mystery snake! No picture — use the letters!', '#a55eea');
    }
  }
  snakes.push(snake);
  syncChoiceUI();
  return snake;
}

function chooseTarget() {
  // One snake at a time — the target is simply the snake on screen.
  let best = null;
  for (const s of snakes) if (!best || s.y > best.y) best = s;
  target = best;
  return target;
}

/* The letter the kid needs right now, or null. */
function neededLetter() {
  const t = chooseTarget();
  if (!t) return null;
  if (t.kind === 'missing') {
    const pos = t.blanks[t.filledCount];
    return pos === undefined ? null : t.word[pos];
  }
  return t.typed < t.word.length ? t.word[t.typed] : null;
}

/* ---------------- Letter choices (missing-letter snakes) ---------------- */
const VOWELS = ['a', 'e', 'i', 'o', 'u'];
/* Letters that look or sound a bit alike — plausible wrong picks. */
const SIMILAR = {
  b: ['d', 'p', 'q'], d: ['b', 'p', 't'], p: ['q', 'b', 'd'], q: ['p', 'g'],
  m: ['n', 'w'], n: ['m', 'h'], u: ['v', 'n'], v: ['u', 'w', 'f'],
  c: ['s', 'k', 'o'], s: ['c', 'z'], g: ['q', 'j'], j: ['g', 'y'],
  f: ['t', 'v'], t: ['f', 'r', 'd'], r: ['n', 'e'], l: ['i', 't'],
  k: ['c', 'x'], x: ['k', 's'], y: ['j', 'u'], z: ['s'], h: ['n', 'm'],
  w: ['m', 'v']
};

function makeChoices(correct, word) {
  let pool;
  if (VOWELS.indexOf(correct) !== -1) {
    // A missing vowel? The choices are the other plausible vowels.
    pool = VOWELS.filter(v => v !== correct);
  } else {
    pool = (SIMILAR[correct] || []).slice();
    // Alphabet neighbours are plausible too.
    const code = correct.charCodeAt(0);
    [code - 1, code + 1].forEach(c => {
      const ch = String.fromCharCode(c);
      if (/^[a-z]$/.test(ch) && ch !== correct && pool.indexOf(ch) === -1) pool.push(ch);
    });
    // And so are the word's other letters.
    word.split('').forEach(ch => {
      if (ch !== correct && pool.indexOf(ch) === -1) pool.push(ch);
    });
  }
  pool = shuffle(pool.filter(ch => ch !== correct));
  return shuffle([correct, pool[0], pool[1]]);
}

let choiceLetters = [];

/* Rebuild the 3 big choice buttons for the current blank, or hide them.
   Also manages the full-word keyboard hint (pulse the needed key after
   3 wrong tries on the same letter). Keys are NEVER pre-highlighted —
   the kid has to think first! */
function syncChoiceUI() {
  const box = $('choices');
  markNeededKey(null);
  const t = state === 'playing' ? chooseTarget() : null;
  if (!t) { box.innerHTML = ''; box.classList.add('hidden'); choiceLetters = []; return; }
  if (t.kind === 'full') {
    box.innerHTML = ''; box.classList.add('hidden'); choiceLetters = [];
    if (t.wrongAtPos >= 3) markNeededKey(t.word[t.typed]); // gentle hint
    return;
  }
  const pos = t.blanks[t.filledCount];
  if (pos === undefined) { box.innerHTML = ''; box.classList.add('hidden'); choiceLetters = []; return; }
  const correct = t.word[pos];
  choiceLetters = makeChoices(correct, t.word);
  box.innerHTML = '';
  choiceLetters.forEach(ch => {
    const b = document.createElement('button');
    b.className = 'choice-btn' + (t.wrongForBlank >= 2 && ch === correct ? ' hint' : '');
    b.type = 'button';
    b.textContent = ch;
    b.setAttribute('aria-label', 'Letter ' + ch);
    b.addEventListener('pointerdown', e => { e.preventDefault(); handleKey(ch); });
    box.appendChild(b);
  });
  box.classList.remove('hidden');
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

/* ---------------- Input: choice buttons, physical & on-screen keyboard ---------------- */
function handleKey(rawKey) {
  if (state !== 'playing') return;
  const key = (rawKey || '').toLowerCase();
  if (!/^[a-z]$/.test(key)) return;
  AudioFX.ensure();
  const t = chooseTarget();
  if (!t) return;

  if (t.kind === 'missing') {
    const pos = t.blanks[t.filledCount];
    if (pos === undefined) return;
    if (key === t.word[pos]) {
      t.filledCount++;
      t.wrongForBlank = 0;
      AudioFX.keyGood();
      flashKey(key);
      burstStars(t.x + wiggle(t), t.y - 40, 3, ['#ffd32a', '#ffffff']);
      if (t.filledCount >= t.blanks.length) completeWord(t);
      else syncChoiceUI();
    } else {
      // Gentle only: a soft wobble and a soft tone. No punishment.
      t.wobble = 1;
      t.wrongForBlank++;
      noteWrongTry(t);
      mistakesThisLevel++;
      AudioFX.keySoft();
      syncChoiceUI(); // after 2 wrong picks, the right button starts to pulse
    }
    return;
  }

  // Full-word snake: type the whole word, letter by letter, in order.
  if (t.typed >= t.word.length) return;
  if (key === t.word[t.typed]) {
    t.typed++;
    t.wrongAtPos = 0;
    AudioFX.keyGood();
    flashKey(key);
    burstStars(t.x + wiggle(t), t.y - 40, 3, ['#ffd32a', '#ffffff']);
    if (t.typed >= t.word.length) completeWord(t);
    else syncChoiceUI();
  } else {
    t.wobble = 1;
    t.wrongAtPos++;
    noteWrongTry(t);
    mistakesThisLevel++;
    AudioFX.keySoft();
    syncChoiceUI(); // after 3 wrong tries, the needed keyboard key pulses
  }
}

/* Count a wrong try. On a MYSTERY snake, the second wrong try reveals
   the hidden picture with a little sparkle — the kid tried twice, so
   now they get the clue. Never a trap, always gentle help. */
function noteWrongTry(t) {
  t.wrongTotal++;
  if (t.mystery && !t.revealed && t.wrongTotal >= 2) {
    t.revealed = true;
    burstStars(t.x + wiggle(t), Math.max(70, t.y - 120), 12, ['#ffd32a', '#ff5d8f', '#ffffff']);
    AudioFX.pop();
  }
}

/* ---------------- The frog's attack: cast -> star flight -> impact -> pop ----
   A completed word does NOT zap the snake instantly any more. First the
   frog CASTS (hop + wand wave, CAST_TIME), a golden star projectile
   FLIES from the wand to the snake (FLIGHT_TIME, snake frozen so kids
   can follow it), then IMPACT: a flash/beam and the snake shakes
   (HIT_TIME) before it bursts into stars. Total: about 0.6 seconds of
   clear, watchable action between the frog and the snake. */
const CAST_TIME = 0.45;   // frog hop + wand wave
const FLIGHT_TIME = 0.4;  // star travel time, wand -> snake
const HIT_TIME = 0.22;    // snake shake/flash between impact and pop

function completeWord(snake) {
  if (snake.shotPending) return; // a star is already flying at this snake
  snake.shotPending = true;
  snake.frozen = true;           // hold still while the star flies
  frogCast = CAST_TIME;          // drawFrog reads this and does the cast hop
  AudioFX.zap();                 // zap sound at cast time
  projectiles.push({
    snake: snake,
    x0: W / 2 + 68, y0: H - 116, // the wand star's tip (see drawFrog)
    x: W / 2 + 68, y: H - 116,
    age: 0, dur: FLIGHT_TIME
  });
  syncChoiceUI(); // the finished word needs no more letters — hide choices
}

/* Fly every projectile toward its (frozen) snake. On arrival: pop sound,
   a bright beam flash, and the snake starts its shake (hitT). If the
   snake is somehow gone (restart / level change), the star just fizzles
   out — nothing is left hanging, so the game can never soft-lock. */
function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    if (snakes.indexOf(p.snake) === -1) { projectiles.splice(i, 1); continue; }
    p.age += dt;
    const tx = p.snake.x + wiggle(p.snake), ty = p.snake.y;
    const t = Math.min(1, p.age / p.dur);
    const e = 1 - Math.pow(1 - t, 3); // ease-out: fast launch, gentle landing
    p.x = p.x0 + (tx - p.x0) * e;
    p.y = p.y0 + (ty - p.y0) * e;
    // sparkle trail behind the flying star
    particles.push({
      x: p.x + (Math.random() * 14 - 7), y: p.y + (Math.random() * 14 - 7),
      vx: 0, vy: 20, life: 0.3, age: 0, size: 3 + Math.random() * 4,
      color: Math.random() < 0.5 ? '#ffd32a' : '#ffffff', star: true
    });
    if (t >= 1) {
      projectiles.splice(i, 1);
      // IMPACT! Flash + beam, then the snake shakes before it pops.
      AudioFX.pop();
      beams.push({ x1: W / 2 + 34, y1: H - 78, x2: tx, y2: ty, age: 0, life: 0.18 });
      burstStars(tx, ty, 8, ['#ffffff', '#ffd32a']);
      p.snake.hitT = HIT_TIME;
      p.snake.wobble = 1;
    }
  }
}

/* The shake is over — NOW the score, star burst and pop actually happen
   (this is the old completeWord payoff, moved to impact time). A boss
   with words left just gets its next word and swims on. */
function resolveHit(snake) {
  snake.shotPending = false;
  snake.frozen = false;
  burstStars(snake.x + wiggle(snake), snake.y, snake.boss ? 34 : 18,
             ['#ffd32a', '#ff5d8f', '#54a0ff', '#2ed573', '#ffffff']);
  combo++;
  if (combo > bestCombo) bestCombo = combo;
  const gained = snake.word.length * 10 + Math.min(combo, 10) * 2 + (snake.boss ? 50 : 0)
               + (snake.kind === 'missing' ? snake.blanks.length * 5 : 0);
  score += gained;
  addFloater(snake.x, Math.max(70, snake.y - 190), '+' + gained);

  if (snake.boss && snake.wordsLeft > 1) {
    // The Boss needs another word before it pops!
    snake.wordsLeft--;
    setBossWord(snake, false);
    snake.wobble = 1;
    addFloater(snake.x, Math.max(70, snake.y - 240), 'One more word!', '#a55eea');
    updateHUD();
    syncChoiceUI();
    return;
  }

  snakes.splice(snakes.indexOf(snake), 1);
  if (target === snake) target = null;

  if (snake.boss) {
    finishLevel();
  } else {
    wordsDone++;
  }
  updateHUD();
  syncChoiceUI();
}

function snakeEscaped(snake) {
  snakes.splice(snakes.indexOf(snake), 1);
  if (target === snake) target = null;
  if (snake.boss) bossSpawned = false; // the Boss will try again in a moment
  hearts--;
  heartsLostThisLevel++;
  combo = 0;
  AudioFX.heartLost();
  burstStars(snake.x, DANGER_Y + 30, 10, ['#cbd8e4', '#ffffff']);
  addFloater(snake.x, DANGER_Y - 6, 'Ouch!', '#ff4757');
  spawnTimer = 0.9;
  updateHUD();
  syncChoiceUI();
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
  syncChoiceUI();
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
        levelStarsEarned === 3 ? 'Perfect! Not one snake got past you!' :
        levelStarsEarned === 2 ? 'Great word building! Ready for the next level?' :
                                 'Good job! The next level is a tiny bit harder.';
      showOverlay('level');
    }
    syncChoiceUI();
  }, 2100);
}

function gameOver() {
  state = 'gameOver';
  $('final-score').textContent = score;
  $('final-stars').textContent = totalStars;
  $('final-combo').textContent = 'x' + bestCombo;
  showOverlay('over');
  syncChoiceUI();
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
  progressFill.style.width = Math.min(100, wordsDone / quota * 100) + '%';
  const bossOut = snakes.some(s => s.boss);
  progressLabel.textContent = bossOut ? 'Boss Snake!' : ('Words: ' + wordsDone + '/' + quota);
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

/* Keys are NOT pre-highlighted — the kid thinks first. This is only
   used as a gentle hint for full-word snakes after 3 wrong tries. */
function markNeededKey(letter) {
  for (const ch in keyEls) keyEls[ch].classList.remove('needed');
  if (letter && keyEls[letter]) keyEls[letter].classList.add('needed');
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
function startPlaying() {
  AudioFX.ensure();
  resetGame();
  state = 'playing';
  showOverlay(null);
  updateHUD();
  syncChoiceUI();
}
$('btn-start').addEventListener('click', startPlaying);
$('btn-again').addEventListener('click', startPlaying);
$('btn-win-again').addEventListener('click', startPlaying);
$('btn-next').addEventListener('click', () => {
  AudioFX.ensure();
  startLevel(level + 1, false);
  state = 'playing'; showOverlay(null); updateHUD(); syncChoiceUI();
});
$('btn-restart').addEventListener('click', () => { resetGame(); state = 'start'; showOverlay('start'); syncChoiceUI(); });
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
  syncChoiceUI();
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
  // Cast animation: while frogCast runs down (progress 0 -> 1 over
  // CAST_TIME) the frog hops up, squashes, and leans into the spell.
  const castP = frogCast > 0 ? 1 - frogCast / CAST_TIME : 0;
  const castArc = Math.sin(castP * Math.PI); // 0 -> 1 -> 0 over the cast
  ctx.translate(castArc * 5, bobY - castArc * 9);
  ctx.scale(1 + castArc * 0.05, 1 - castArc * 0.05);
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
  // wand arm + wand, pointing up-right toward the snakes. While casting,
  // the wand WAVES (rotates around the hand) and its star flashes big,
  // bright and haloed — the exact moment the magic leaves the wand.
  ctx.strokeStyle = '#3ecf6f'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(30, -44); ctx.lineTo(46, -62); ctx.stroke();
  ctx.save();
  ctx.translate(46, -62); // the hand — the wand pivots here
  ctx.rotate(castArc * Math.sin(castP * Math.PI * 2) * 0.35); // wave!
  ctx.strokeStyle = '#a06a2c'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-2, 2); ctx.lineTo(20, -34); ctx.stroke();
  const tw = 0.6 + 0.4 * Math.sin(timeNow * 6);
  const starR = (10 * tw + 4) * (1 + castArc * 0.9);
  if (castArc > 0.05) { // glow halo behind the star while casting
    ctx.globalAlpha = 0.35 * castArc;
    ctx.fillStyle = '#ffd32a';
    ctx.beginPath(); ctx.arc(22, -38, starR + 12, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  drawStarShape(22, -38, starR, '#ffd32a');
  ctx.restore();
  ctx.restore();
}

function drawSnake(s) {
  const shakeX = s.hitT > 0 ? Math.sin(timeNow * 55) * 5 : 0; // zap shake!
  const headX = s.x + wiggle(s) + shakeX, headY = s.y;
  const segs = s.boss ? 11 : 8;
  const gap = s.boss ? 17 : 13;
  const baseR = s.boss ? 30 : 21;
  // body: slithering segments trailing upward, sine-wave offsets
  for (let i = segs; i >= 1; i--) {
    const segY = headY - i * gap;
    const segX = s.x + shakeX + Math.sin(timeNow * 3 + s.phase + i * 0.55) * (8 + i * 1.6);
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
  if (s.hitT > 0) { // just got zapped: a bright flash while it shakes
    ctx.globalAlpha = Math.min(0.75, s.hitT / HIT_TIME + 0.25);
    ctx.fillStyle = '#fff7cc';
    ctx.beginPath(); ctx.arc(headX, headY, baseR + 10, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  drawCard(s, headX, headY);
}

/* The picture card: a big emoji picture on top, and a row of letter
   tiles under it. Missing letters are empty tiles; letters the kid
   has filled in turn green. */
function drawCard(s, headX, headY) {
  const word = s.word;
  const tile = s.boss ? 42 : 38, gap = 6;
  const wordW = word.length * tile + (word.length - 1) * gap;
  const cardW = Math.max(wordW + 44, 168);
  const cardH = s.boss ? 196 : 182;
  const segs = s.boss ? 11 : 8, segGap = s.boss ? 17 : 13;
  const topSegY = headY - segs * segGap;
  let bx = headX - cardW / 2;
  bx = Math.max(6, Math.min(W - cardW - 6, bx));
  let by = topSegY - cardH - 14;
  if (by < 6) by = 6;
  const shake = s.wobble > 0 ? Math.sin(timeNow * 40) * 4 * s.wobble : 0;
  const isTarget = (s === target);
  ctx.save();
  ctx.translate(shake, 0);
  // card body
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = isTarget ? '#ff9f43' : '#cbd8e4';
  ctx.lineWidth = isTarget ? 5 : 3;
  roundRect(bx, by, cardW, cardH, 20); ctx.fill(); ctx.stroke();
  // little tail pointing down to the snake
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(headX - 9, by + cardH - 2); ctx.lineTo(headX + 9, by + cardH - 2); ctx.lineTo(headX, by + cardH + 12);
  ctx.closePath(); ctx.fill();
  // the big picture — a MYSTERY snake hides it behind a big friendly "?"
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (s.mystery && !s.revealed) {
    ctx.font = '800 ' + (s.boss ? 84 : 76) + 'px "Baloo 2", "Fredoka", sans-serif';
    ctx.fillStyle = '#ff9f43';
    ctx.fillText('?', bx + cardW / 2, by + (s.boss ? 62 : 58));
  } else {
    ctx.font = (s.boss ? 84 : 76) + 'px "Apple Color Emoji", "Segoe UI Emoji", "Noto Sans Color Emoji", sans-serif';
    ctx.fillText(s.emoji, bx + cardW / 2, by + (s.boss ? 62 : 58));
  }
  // letter tiles
  const tileY = by + cardH - tile - 16;
  const startX = bx + (cardW - wordW) / 2;
  ctx.font = '800 ' + (tile - 8) + 'px "Baloo 2", "Fredoka", sans-serif';
  for (let i = 0; i < word.length; i++) {
    const x = startX + i * (tile + gap);
    const blankIdx = s.kind === 'missing' ? s.blanks.indexOf(i) : -1;
    const isBlank = s.kind === 'full' || blankIdx !== -1;
    const isFilled = s.kind === 'full' ? i < s.typed : (blankIdx !== -1 && blankIdx < s.filledCount);
    const isCurrent = isTarget && state === 'playing' &&
      ((s.kind === 'missing' && blankIdx === s.filledCount) || (s.kind === 'full' && i === s.typed));
    if (isFilled) {
      ctx.fillStyle = '#2ed573';
      roundRect(x, tileY, tile, tile, 10); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(word[i], x + tile / 2, tileY + tile / 2 + 2);
    } else if (isBlank) {
      ctx.fillStyle = '#f2f8fd';
      roundRect(x, tileY, tile, tile, 10); ctx.fill();
      if (isCurrent) {
        ctx.strokeStyle = '#ff9f43'; ctx.lineWidth = 3.5 + Math.sin(timeNow * 6) * 1;
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = '#a8c4dc'; ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 5]);
      }
      roundRect(x, tileY, tile, tile, 10); ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // a given letter of a missing-letter word
      ctx.fillStyle = '#eef6ff';
      roundRect(x, tileY, tile, tile, 10); ctx.fill();
      ctx.fillStyle = '#243b53';
      ctx.fillText(word[i], x + tile / 2, tileY + tile / 2 + 2);
    }
  }
  // boss words-left hearts
  if (s.boss && s.wordsLeft > 1) {
    ctx.fillStyle = '#ff4757'; ctx.font = '20px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText('♥'.repeat(s.wordsLeft), bx + cardW - 10, by + 18);
    ctx.textAlign = 'left';
  }
  ctx.restore();
  // bouncing arrow over the targeted snake's card
  if (isTarget && state === 'playing' && by > 24) {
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
  // magic star projectiles flying from the wand to a snake: a glowing
  // golden star with a pale heart (its sparkle trail is real particles,
  // spawned in updateProjectiles)
  for (const p of projectiles) {
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = '#ffd32a';
    ctx.beginPath(); ctx.arc(p.x, p.y, 17, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    drawStarShape(p.x, p.y, 11, '#ffd32a');
    drawStarShape(p.x, p.y, 6, '#fff7cc');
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
    // the frog's attack: cast timer, flying stars, and hit shakes.
    // (update() does not run while paused, so all of this freezes too.)
    if (frogCast > 0) frogCast = Math.max(0, frogCast - dt);
    updateProjectiles(dt);
    for (const s of snakes.slice()) { // a zapped snake shakes, THEN pops
      if (s.hitT > 0) {
        s.hitT -= dt;
        if (s.hitT <= 0) resolveHit(s);
      }
    }
    // one snake at a time: spawn the next when the screen is clear
    if (snakes.length === 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        if (!bossSpawned && wordsDone < LEVEL_QUOTA[level]) {
          spawnSnake(false);
          spawnTimer = 1.0;
        } else if (!bossSpawned && wordsDone >= LEVEL_QUOTA[level]) {
          bossSpawned = true;
          spawnSnake(true);
          addFloater(W / 2, 120, 'Here comes the Boss Snake!', '#a55eea');
        }
      }
    }
    for (let i = snakes.length - 1; i >= 0; i--) {
      const s = snakes[i];
      if (!s.frozen) { // a frozen snake holds still while a star flies at it
        s.y += s.speed * dt;
        if (s.y >= DANGER_Y) snakeEscaped(s);
      }
      if (s.wobble > 0) s.wobble = Math.max(0, s.wobble - dt * 3);
    }
    chooseTarget();
  }
}

/* ---------------- Main loop ---------------- */
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0);
  lastTs = ts;
  if (state !== 'paused') timeNow += dt;
  if (state === 'playing' || state === 'celebrate' || state === 'paused') update(dt);
  drawBackground();
  const ordered = snakes.slice().sort((a, b) => (a === target ? 1 : 0) - (b === target ? 1 : 0));
  for (const s of ordered) drawSnake(s);
  drawFrog();
  drawEffects(state === 'paused' ? 0 : dt);
  if (state === 'paused') {
    ctx.fillStyle = 'rgba(36,59,83,0.55)';
    ctx.font = '700 54px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', W / 2, H / 2);
    ctx.textAlign = 'left';
  }
  requestAnimationFrame(frame);
}

/* ---------------- Boot ---------------- */
resetGame();
state = 'start';
showOverlay('start');
updateHUD();
syncChoiceUI();
requestAnimationFrame(frame);
