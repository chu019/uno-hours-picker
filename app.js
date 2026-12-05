/* ============ UNO HOURS PICKER ============ */
'use strict';

const $ = (id) => document.getElementById(id);

const COLORS = {
  red:    { hex: '#e42535' },
  yellow: { hex: '#ffd500' },
  green:  { hex: '#37b34a' },
  blue:   { hex: '#0a97d9' },
};
const COLOR_KEYS = ['red', 'yellow', 'green', 'blue'];
const UNO_PALETTE = ['#e42535', '#ffd500', '#37b34a', '#0a97d9'];
const LS_KEY = 'uno-hours-picker-v1';

/* ---------------- state ---------------- */
function freshState() {
  return { phase: 'idle', card: null, totalMs: 0, remainingMs: 0, deadline: 0 };
}
let S = freshState();
let handle = null; // interval id

/* ---------------- persistence ---------------- */
function save() {
  try {
    if (S.phase === 'idle') localStorage.removeItem(LS_KEY);
    else localStorage.setItem(LS_KEY, JSON.stringify(S));
  } catch (e) { /* storage unavailable — fate lives in memory only */ }
}

function restore() {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { return; }
  if (!data || !data.card || !data.totalMs) return;
  if (!COLORS[data.card.color]) return;
  if (!(data.card.number >= 1 && data.card.number <= 6)) return;

  S = Object.assign(freshState(), data);
  applyCard(S.card);
  $('deck').classList.add('drawn');
  $('fate').classList.remove('hidden');
  $('timerbox').classList.remove('hidden');

  if (S.phase === 'running') {
    if (Date.now() >= S.deadline) completeTimer(true); // time passed while away — it counted
    else handle = setInterval(tick, 250);
  }
  renderAll();
}

/* ---------------- card ---------------- */
function applyCard(card) {
  document.documentElement.style.setProperty('--card-color', COLORS[card.color].hex);
  $('bigNum').textContent = card.number;
  $('cornerTl').textContent = card.number;
  $('cornerBr').textContent = card.number;
  $('fateHours').textContent = card.number;
  $('fateHours').classList.toggle('yellow', card.color === 'yellow');
  $('fatePlural').style.display = card.number === 1 ? 'none' : 'inline';
}

function drawCard() {
  if (S.phase !== 'idle') { refuse(); return; }
  const number = 1 + Math.floor(Math.random() * 6); // 1..6 — zero never happens
  const color = COLOR_KEYS[Math.floor(Math.random() * 4)];
  S.card = { number, color };
  S.totalMs = number * 3600000;
  S.remainingMs = S.totalMs;
  S.deadline = 0;
  S.phase = 'ready';

  applyCard(S.card);
  $('deck').classList.add('drawn');
  sound('flip');

  setTimeout(() => {
    $('fate').classList.remove('hidden');
    $('timerbox').classList.remove('hidden');
    renderAll();
    const tb = $('timerbox');
    if (tb.getBoundingClientRect().bottom > window.innerHeight + 2) {
      tb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, 620);
  save();
}

function refuse() {
  toast(
    S.phase === 'done'
      ? 'You already survived this one — draw a new card below.'
      : 'No take-backs. The deck has spoken.'
  );
  try {
    $('deck').animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-9px)' },
        { transform: 'translateX(9px)' },
        { transform: 'translateX(-5px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 320, easing: 'ease-out' }
    );
  } catch (e) { /* Web Animations unsupported — the toast still lands */ }
}

/* ---------------- timer ---------------- */
function remainingNow() {
  if (S.phase === 'running') return Math.max(0, S.deadline - Date.now());
  return Math.max(0, S.remainingMs);
}

function startTimer() {
  if (S.phase !== 'ready' && S.phase !== 'paused') return;
  S.phase = 'running';
  S.deadline = Date.now() + S.remainingMs;
  if (handle) clearInterval(handle);
  handle = setInterval(tick, 250);
  sound('blip');
  renderAll();
  save();
}

function pauseTimer() {
  if (S.phase !== 'running') return;
  S.phase = 'paused';
  S.remainingMs = Math.max(0, S.deadline - Date.now());
  if (handle) { clearInterval(handle); handle = null; }
  renderAll();
  save();
}

function resetClock() {
  if (S.phase === 'done' || S.phase === 'idle') return;
  S.phase = 'ready';
  S.remainingMs = S.totalMs;
  S.deadline = 0;
  if (handle) { clearInterval(handle); handle = null; }
  renderAll();
  save();
  toast('Clock reset — the card stays. The deck doesn\u2019t negotiate.');
}

function completeTimer(silent) {
  S.phase = 'done';
  S.remainingMs = 0;
  if (handle) { clearInterval(handle); handle = null; }
  renderAll();
  if (!silent) {
    confetti();
    sound('done');
    try { $('doneBox').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
  }
  save();
}

function newCard() {
  S = freshState();
  if (handle) { clearInterval(handle); handle = null; }
  $('deck').classList.remove('drawn');
  $('fate').classList.add('hidden');
  $('timerbox').classList.add('hidden');
  $('doneBox').classList.add('hidden');
  renderAll();
  save();
}

function tick() {
  if (S.phase !== 'running') return;
  if (S.deadline - Date.now() <= 0) { completeTimer(false); return; }
  renderTimer();
}

/* ---------------- rendering ---------------- */
function renderAll() {
  const tb = $('timerbox');
  tb.classList.toggle('running', S.phase === 'running');
  tb.classList.toggle('paused', S.phase === 'paused');
  tb.classList.toggle('done', S.phase === 'done');

  $('startBtn').hidden = !(S.phase === 'ready' || S.phase === 'paused');
  $('startBtn').textContent = S.phase === 'paused' ? '\u25B6 RESUME' : '\u25B6 START STUDYING';
  $('pauseBtn').hidden = S.phase !== 'running';
  $('resetBtn').hidden = !(S.phase === 'ready' || S.phase === 'paused' || S.phase === 'running');
  $('doneBox').classList.toggle('hidden', S.phase !== 'done');

  const labels = {
    idle: 'The clock is armed.',
    ready: 'The clock is armed. Begin when ready.',
    running: 'Studying\u2026 the equations are watching.',
    paused: 'Paused. The equations are judging you.',
    done: 'Complete. Certified genius \u2014 temporarily.',
  };
  $('stateLabel').textContent = labels[S.phase] || '';
  renderTimer();
}

function renderTimer() {
  const rem = remainingNow();
  $('digits').textContent = fmtClock(rem);

  const pct = S.totalMs ? Math.min(100, ((S.totalMs - rem) / S.totalMs) * 100) : 0;
  $('fill').style.width = pct.toFixed(1) + '%';
  const elapsed = Math.max(0, S.totalMs - rem);
  $('progressLabel').textContent = fmtDur(elapsed) + ' of ' + fmtDur(S.totalMs) + ' served';

  if (S.phase === 'running') document.title = fmtClock(rem) + ' left \u00B7 UNO Hours Picker';
  else if (S.phase === 'done') document.title = 'DONE \u2713 \u00B7 UNO Hours Picker';
  else if (S.phase === 'paused') document.title = 'PAUSED \u00B7 UNO Hours Picker';
  else document.title = 'UNO Hours Picker';
}

function fmtClock(ms) {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  return p(h) + ':' + p(m) + ':' + p(sec);
}

function fmtDur(ms) {
  const totalMin = Math.floor(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? h + 'h ' + m + 'm' : m + 'm';
}

/* ---------------- toast ---------------- */
let toastT = null;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 2800);
}

/* ---------------- confetti ---------------- */
function confetti() {
  for (let i = 0; i < 70; i++) {
    const p = document.createElement('i');
    p.className = 'confetti';
    p.style.left = (Math.random() * 100).toFixed(2) + 'vw';
    p.style.background = i % 5 === 4 ? '#ffffff' : UNO_PALETTE[i % 4];
    p.style.setProperty('--x', ((Math.random() * 2 - 1) * 140).toFixed(0) + 'px');
    p.style.setProperty('--dur', (2.4 + Math.random() * 2.2).toFixed(2) + 's');
    p.style.setProperty('--delay', (Math.random() * 0.7).toFixed(2) + 's');
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 5600);
  }
}

/* ---------------- sound (synthesized, no assets) ---------------- */
let AC = null;
function tone(freq, t0, dur, type, vol) {
  const now = AC.currentTime;
  const o = AC.createOscillator();
  const g = AC.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, now + t0);
  g.gain.exponentialRampToValueAtTime(vol, now + t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, now + t0 + dur);
  o.connect(g);
  g.connect(AC.destination);
  o.start(now + t0);
  o.stop(now + t0 + dur + 0.05);
}
function sound(kind) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    if (kind === 'flip') { tone(340, 0, 0.07, 'square', 0.05); tone(760, 0.07, 0.1, 'triangle', 0.07); }
    if (kind === 'blip') { tone(620, 0, 0.08, 'triangle', 0.06); }
    if (kind === 'done') { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.13, 0.3, 'triangle', 0.08)); }
  } catch (e) { /* no audio — the math is silent today */ }
}

/* ---------------- background: equations & geometry ---------------- */
const EQS = [
  'E = mc<sup>2</sup>',
  'a<sup>2</sup> + b<sup>2</sup> = c<sup>2</sup>',
  'sin<sup>2</sup>\u03B8 + cos<sup>2</sup>\u03B8 = 1',
  '\u222B e<sup>x</sup> dx = e<sup>x</sup> + C',
  'x = (\u2212b \u00B1 \u221A(b<sup>2</sup> \u2212 4ac)) / 2a',
  'e<sup>i\u03C0</sup> + 1 = 0',
  '\u2211 1/n<sup>2</sup> = \u03C0<sup>2</sup>/6',
  '\u03C6 = (1 + \u221A5) / 2',
  'F = ma',
  'PV = nRT',
  '\u0394 = b<sup>2</sup> \u2212 4ac',
  'y = mx + b',
  'A = \u03C0r<sup>2</sup>',
  'i<sup>2</sup> = \u22121',
  '\u03C0 \u2248 3.14159\u2026',
  'e \u2248 2.71828\u2026',
  '\u221A2 \u2248 1.41421\u2026',
  'lim<sub>x\u21920</sub> sin x / x = 1',
  'log<sub>a</sub>(xy) = log<sub>a</sub>x + log<sub>a</sub>y',
  'P(A|B) = P(A\u2229B) / P(B)',
  '\u2207\u00B7E = \u03C1/\u03B5<sub>0</sub>',
  '\u03BB = h / mv',
  '(a+b)<sup>2</sup> = a<sup>2</sup> + 2ab + b<sup>2</sup>',
  'cos 2\u03B8 = cos<sup>2</sup>\u03B8 \u2212 sin<sup>2</sup>\u03B8',
  'SOH \u00B7 CAH \u00B7 TOA',
  '1 + 1 = 2',
  'V = (4/3)\u03C0r<sup>3</sup>',
  'f\u2033(x) &lt; 0',
  'x\u0304 = \u2211x / n',
  'dy/dx',
  '\u2202u/\u2202t = \u03B1 \u2202<sup>2</sup>u/\u2202x<sup>2</sup>',
  'a<sup>n</sup> \u00B7 a<sup>m</sup> = a<sup>n+m</sup>',
];

const GLYPHS = ['\u03C0', '\u2211', '\u222B', '\u221A', '\u221E', '\u0394', '\u03B8', '\u2202', '\u03C6', '\u03BB', '\u03BC', '\u2220', '\u00B1', '\u2248', '\u2260', '\u03A9', '\u2207', '\u03B2', '\u03C3'];

const SHAPES = [
  // circle with radius
  '<circle cx="50" cy="50" r="34"/><line x1="50" y1="50" x2="76" y2="27"/><text x="60" y="45" font-size="12" font-family="serif" fill="currentColor" stroke="none">r</text>',
  // right triangle with right-angle mark
  '<path d="M22 78 L22 26 L80 78 Z"/><path d="M22 60 h16 v18"/>',
  // pentagon
  '<path d="M50 13 L85 39 L72 82 L28 82 L15 39 Z"/>',
  // hexagon with construction lines
  '<path d="M50 11 L84 30 L84 70 L50 89 L16 70 L16 30 Z"/><line x1="50" y1="11" x2="50" y2="89" stroke-dasharray="4 5"/><line x1="16" y1="30" x2="84" y2="70" stroke-dasharray="4 5"/>',
  // square + inscribed circle
  '<rect x="22" y="22" width="56" height="56"/><circle cx="50" cy="50" r="28"/>',
  // sine wave on axis
  '<line x1="8" y1="50" x2="92" y2="50" stroke-dasharray="4 5"/><path d="M10 50 C 24 12, 38 12, 50 50 S 76 88, 90 50"/>',
  // axes + parabola
  '<line x1="50" y1="8" x2="50" y2="92"/><line x1="10" y1="72" x2="90" y2="72"/><path d="M20 28 Q 50 118 80 28"/>',
  // angle \u03B8
  '<path d="M18 78 L82 78 L58 28"/><path d="M32 78 A 14 14 0 0 0 29 71"/><text x="38" y="70" font-size="13" font-family="serif" fill="currentColor" stroke="none">\u03B8</text>',
  // protractor
  '<path d="M14 64 A 36 36 0 0 1 86 64 L14 64 Z"/><line x1="50" y1="28" x2="50" y2="37"/><line x1="26" y1="46" x2="32" y2="52"/><line x1="74" y1="46" x2="68" y2="52"/>',
  // rhombus with diagonals
  '<path d="M50 14 L84 50 L50 86 L16 50 Z"/><line x1="50" y1="14" x2="50" y2="86" stroke-dasharray="3 5"/><line x1="16" y1="50" x2="84" y2="50" stroke-dasharray="3 5"/>',
  // cube
  '<path d="M30 32 h36 v36 h-36 Z M30 32 l14 -13 h36 v36 l-14 13 M66 32 l14 -13"/>',
  // grid + line
  '<rect x="12" y="12" width="76" height="76" stroke-dasharray="2 7"/><line x1="18" y1="80" x2="82" y2="24"/><circle cx="50" cy="52" r="3" fill="currentColor" stroke="none"/>',
  // pythagorean squares on triangle sides
  '<path d="M30 70 L30 30 L70 70 Z"/><rect x="30" y="70" width="18" height="18" transform="rotate(45 30 70)"/>',
];

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function buildBg() {
  const bg = $('bg');
  const frag = document.createDocumentFragment();
  const eqs = shuffle(EQS.slice());
  const shapes = shuffle(SHAPES.slice());
  const glyphs = shuffle(GLYPHS.slice());
  const N = 46;

  for (let i = 0; i < N; i++) {
    const r = Math.random();
    const el = document.createElement('div');
    el.className = 'bg-item';
    let size;

    if (r < 0.5) { // equation
      el.innerHTML = eqs[i % eqs.length];
      size = 15 + Math.random() * 20;
      el.style.fontSize = size.toFixed(1) + 'px';
    } else if (r < 0.72) { // single glyph
      el.textContent = glyphs[i % glyphs.length];
      size = 34 + Math.random() * 40;
      el.style.fontSize = size.toFixed(0) + 'px';
    } else { // geometry shape
      size = 36 + Math.random() * 58;
      el.innerHTML =
        '<svg viewBox="0 0 100 100" width="' + size.toFixed(0) + '" height="' + size.toFixed(0) +
        '" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
        shapes[i % shapes.length] + '</svg>';
    }

    if (Math.random() < 0.16) { // a few splashes of UNO color
      el.classList.add('colored');
      el.style.setProperty('--c', UNO_PALETTE[Math.floor(Math.random() * 4)]);
    }
    el.style.left = (1 + Math.random() * 93).toFixed(2) + 'vw';
    el.style.top = (2 + Math.random() * 90).toFixed(2) + 'vh';
    el.style.opacity = (0.06 + Math.random() * 0.15).toFixed(3);
    el.style.setProperty('--r', (Math.random() * 44 - 22).toFixed(1) + 'deg');
    el.style.setProperty('--dur', (14 + Math.random() * 16).toFixed(1) + 's');
    el.style.setProperty('--delay', (-Math.random() * 20).toFixed(1) + 's');
    frag.appendChild(el);
  }
  bg.appendChild(frag);
}

/* ---------------- wiring ---------------- */
function onDeck() {
  if (S.phase === 'idle') drawCard();
  else refuse();
}

document.addEventListener('DOMContentLoaded', () => {
  buildBg();
  restore();

  const deck = $('deck');
  deck.addEventListener('click', onDeck);
  deck.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onDeck(); }
  });

  $('startBtn').addEventListener('click', startTimer);
  $('pauseBtn').addEventListener('click', pauseTimer);
  $('resetBtn').addEventListener('click', resetClock);
  $('newCardBtn').addEventListener('click', newCard);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.phase === 'running') tick();
  });
});
