/* ============ UNO HOURS PICKER — v2 (3-card deal + pomodoro) ============ */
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
const LS_KEY = 'uno-hours-picker-v2';

const FAN_ROT = ['-9deg', '0deg', '9deg'];
const FAN_Y = ['10px', '0px', '10px'];

/* ---------------- brain facts ---------------- */
const TAG_LABEL = {
  caffeine: 'CAFFEINE',
  dopamine: 'DOPAMINE',
  adrenaline: 'ADRENALINE',
  frontal: 'FRONTAL CORTEX',
  neurons: 'NEURONS',
};

const FACTS = [
  { t: 'caffeine', x: 'Caffeine doesn\u2019t give you energy \u2014 it masks tiredness: the molecule blocks adenosine, the brain\u2019s sleepiness signal, from reaching its receptors.' },
  { t: 'caffeine', x: 'Caffeine\u2019s half-life is roughly 5 hours. Half of that 4 PM coffee is still circulating at 9 PM, quietly sabotaging your sleep.' },
  { t: 'caffeine', x: 'Peak caffeine effect lands 30\u201360 minutes after drinking. Sip it right before a focus block starts, not halfway through.' },
  { t: 'dopamine', x: 'Dopamine is less a \u201Cpleasure chemical\u201D and more a motivation molecule \u2014 it spikes in anticipation of a reward, which is why starting is the hardest part.' },
  { t: 'dopamine', x: 'Every finished 25-minute block is a small win. Small wins release dopamine and reinforce the loop that makes tomorrow\u2019s start easier.' },
  { t: 'dopamine', x: 'Checking tasks off a list literally feeds your dopamine system \u2014 one reason writing subtasks down makes studying feel lighter.' },
  { t: 'adrenaline', x: 'Adrenaline (epinephrine) is the fight-or-flight hormone: within seconds it sharpens attention, speeds the heart and opens airways.' },
  { t: 'adrenaline', x: 'Deadline panic is adrenaline doing its job \u2014 great for short sprints, but chronically high stress hormones impair the hippocampus, your memory hub.' },
  { t: 'frontal', x: 'The frontal cortex \u2014 right behind your forehead \u2014 runs planning, willpower and working memory: air-traffic control for studying.' },
  { t: 'frontal', x: 'The frontal cortex isn\u2019t fully mature until roughly age 25. A pomodoro timer is external willpower: it does the discipline so your cortex doesn\u2019t have to.' },
  { t: 'neurons', x: 'Your brain packs about 86 billion neurons, and each one links to thousands of others through junctions called synapses.' },
  { t: 'neurons', x: 'How a neuron connects: an electrical impulse races down one cell\u2019s axon to its terminals, where neurotransmitter molecules cross a gap about 20\u201340 nanometres wide and dock on the next neuron\u2019s dendrites.' },
  { t: 'neurons', x: 'Myelinated axons fire at up to about 100 metres per second. Practice wraps axons in more myelin, speeding the signal \u2014 part of why recall gets faster.' },
  { t: 'neurons', x: 'Neurons that fire together wire together: every study repetition physically strengthens the synapse between two cells \u2014 memory is a structural change, not a filing cabinet.' },
  { t: 'neurons', x: 'Your brain is about 2% of your body weight but consumes around 20% of its energy \u2014 studying is expensive infrastructure.' },
  { t: 'neurons', x: 'Memory consolidation mostly happens during deep sleep. Trading sleep for late-night cramming fights the very process that stores what you learned.' },
];

/* ---------------- state ---------------- */
/*
 * phase: 'idle' → 'dealt' (3 cards fanned, awaiting choice)
 *              → 'ready' (card chosen, timer armed)
 *              → 'running' | 'paused' → 'done'
 * dealt: [{n, color}×3] — the hand
 * card: {number, color} — the chosen fate
 * blockIdx / blockDeadline (running) / blockRemainingMs (armed or paused)
 */
function freshState() {
  return { phase: 'idle', dealt: null, card: null, blockIdx: 0, blockDeadline: 0, blockRemainingMs: 0 };
}
let S = freshState();
let SCH = null;      // schedule: [{f:1|0, m:minutes}, ...]
let handle = null;   // tick interval
let lastTimelineKey = -1;

/* ---------------- pomodoro schedule ----------------
 * N hours of pure focus, in the user's rhythm:
 *   hour 1:  25 focus / 5 break / 25 focus / 5 break
 *   hours 2+: 30 focus / 10 break, twice per hour
 *   closer:  10-minute final sprint
 * Focus always sums to exactly N × 60 minutes. */
function buildSchedule(hours) {
  const blocks = [];
  const F = (m) => ({ f: 1, m });
  const B = (m) => ({ f: 0, m });
  blocks.push(F(25), B(5), F(25), B(5));
  for (let h = 2; h <= hours; h++) blocks.push(F(30), B(10), F(30), B(10));
  blocks.push(F(10));
  return blocks;
}

/* ---------------- helpers ---------------- */
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function fmtMS(ms) { // M:SS for block countdowns
  const s = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function fmtDur(ms) { // "1h 05m" / "38m"
  const totalMin = Math.floor(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? h + 'h ' + String(m).padStart(2, '0') + 'm' : m + 'm';
}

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
  if (!data || typeof data !== 'object') return;
  if (!['idle', 'dealt', 'ready', 'running', 'paused', 'done'].includes(data.phase)) return;

  // validate the dealt hand
  if (data.phase === 'dealt') {
    if (!Array.isArray(data.dealt) || data.dealt.length !== 3) return;
    for (const c of data.dealt) {
      if (!(c.n >= 1 && c.n <= 10) || !COLORS[c.color]) return;
    }
  }
  // validate the chosen card
  if (['ready', 'running', 'paused', 'done'].includes(data.phase)) {
    const c = data.card;
    if (!c || !(c.number >= 1 && c.number <= 10) || !COLORS[c.color]) return;
    SCH = buildSchedule(c.number);
    if (!(data.blockIdx >= 0 && data.blockIdx < SCH.length)) return;
    if (data.phase === 'running' && !(data.blockDeadline > 0)) return;
  }

  S = Object.assign(freshState(), data);

  if (S.phase === 'dealt') {
    $('deck').classList.add('dealt');
    renderFan({ instant: true });
    setHint('pick one — the only choice you get', true);
    return;
  }

  setRootColor(S.card.color);
  renderFan({ instant: true });
  setHint(null);
  $('fate').classList.remove('hidden');
  $('timerbox').classList.remove('hidden');

  if (S.phase === 'running') {
    // time passed while away still counts — silently catch up
    while (Date.now() >= S.blockDeadline) {
      if (S.blockIdx >= SCH.length - 1) { completeTimer(true); break; }
      S.blockIdx++;
      S.blockDeadline += SCH[S.blockIdx].m * 60000;
    }
    if (S.phase === 'running') handle = setInterval(tick, 250);
  }
  renderAll();
}

/* ---------------- dealing & choosing ---------------- */
function deal() {
  if (S.phase !== 'idle') { refuse(); return; }
  const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).slice(0, 3); // 3 distinct, 1–10, never 0
  const cols = shuffle(COLOR_KEYS.slice()).slice(0, 3);
  S.dealt = nums.map((n, i) => ({ n, color: cols[i] }));
  S.phase = 'dealt';
  $('deck').classList.add('dealt');
  renderFan();
  sound('deal');
  setHint('pick one — the only choice you get', true);
  save();
}

function choose(i) {
  if (S.phase !== 'dealt' || i < 0 || i > 2) return;
  S.card = { number: S.dealt[i].n, color: S.dealt[i].color };
  SCH = buildSchedule(S.card.number);
  S.phase = 'ready';
  S.blockIdx = 0;
  S.blockDeadline = 0;
  S.blockRemainingMs = SCH[0].m * 60000;

  setRootColor(S.card.color);
  const fan = $('fan');
  [...fan.children].forEach((el, j) => {
    if (j === i) el.classList.add('chosen');
    else el.classList.add('rejected');
  });
  // fully remove the rejected cards once their exit animation lands
  setTimeout(() => fan.querySelectorAll('.rejected').forEach((el) => el.classList.add('gone')), 600);
  sound('choose');
  setHint(null);

  setTimeout(() => {
    $('fate').classList.remove('hidden');
    $('timerbox').classList.remove('hidden');
    renderAll();
    const tb = $('timerbox');
    if (tb.getBoundingClientRect().bottom > window.innerHeight + 2) {
      tb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, 550);
  save();
}

function renderFan(opts = {}) {
  const fan = $('fan');
  fan.innerHTML = '';
  if (!S.dealt) return;
  S.dealt.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'fan-card' + (opts.instant ? ' static' : '');
    b.style.setProperty('--card-color', COLORS[c.color].hex);
    b.style.setProperty('--frot', FAN_ROT[i]);
    b.style.setProperty('--fy', FAN_Y[i]);
    b.style.setProperty('--i', i);
    b.setAttribute('aria-label', 'Choose ' + c.n + ' hours');
    b.innerHTML =
      '<div class="flipper">' +
        '<div class="face back" aria-hidden="true"><div class="oval back-oval"></div><div class="back-logo">UNO<span>HOURS</span></div></div>' +
        '<div class="face front"><div class="oval front-oval"></div>' +
          '<span class="corner tl">' + c.n + '</span>' +
          '<span class="big">' + c.n + '</span>' +
          '<span class="corner br">' + c.n + '</span>' +
        '</div>' +
      '</div>';
    b.addEventListener('click', () => choose(i));
    fan.appendChild(b);
    if (opts.instant) b.classList.add('flipped');
    else setTimeout(() => b.classList.add('flipped'), 260 + i * 140);
  });
  // after a choice, mark chosen / rejected without animations
  if (S.card) {
    const idx = S.dealt.findIndex((d) => d.n === S.card.number && d.color === S.card.color);
    if (idx >= 0) {
      [...fan.children].forEach((el, j) => {
        if (j === idx) el.classList.add('chosen');
        else { el.classList.add('rejected', 'gone'); if (opts.instant) el.classList.add('static'); }
      });
    }
  }
}

function setRootColor(colorKey) {
  document.documentElement.style.setProperty('--card-color', COLORS[colorKey].hex);
  $('fateHours').classList.toggle('yellow', colorKey === 'yellow');
  $('fateHours').textContent = S.card.number;
  $('fatePlural').style.display = S.card.number === 1 ? 'none' : 'inline';
}

function setHint(text, steady) {
  const h = $('pullHint');
  if (!text) { h.classList.add('hidden'); return; }
  h.classList.remove('hidden');
  h.classList.toggle('steady', !!steady);
  h.textContent = text;
}

function refuse() {
  if (S.phase === 'dealt') toast('Pick one of your three fates first.');
  else if (S.phase === 'done') toast('You already survived this hand — deal a new one below.');
  else toast('No take-backs. The deck has spoken.');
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

/* ---------------- pomodoro timer ---------------- */
function blockRemaining() {
  if (S.phase === 'running') return Math.max(0, S.blockDeadline - Date.now());
  return Math.max(0, S.blockRemainingMs);
}

function focusStats() {
  let doneMs = 0;
  for (let i = 0; i < S.blockIdx; i++) if (SCH[i].f) doneMs += SCH[i].m * 60000;
  const cur = SCH[S.blockIdx];
  if (cur && cur.f) doneMs += cur.m * 60000 - blockRemaining();
  const totalMs = S.card ? S.card.number * 3600000 : 0;
  return { doneMs, totalMs };
}

function startTimer() {
  if (S.phase !== 'ready' && S.phase !== 'paused') return;
  S.phase = 'running';
  S.blockDeadline = Date.now() + S.blockRemainingMs;
  if (handle) clearInterval(handle);
  handle = setInterval(tick, 250);
  sound('blip');
  renderAll();
  save();
}

function pauseTimer() {
  if (S.phase !== 'running') return;
  S.phase = 'paused';
  S.blockRemainingMs = Math.max(0, S.blockDeadline - Date.now());
  if (handle) { clearInterval(handle); handle = null; }
  renderAll();
  save();
}

function resetClock() {
  if (!S.card || S.phase === 'done' || S.phase === 'idle') return;
  S.phase = 'ready';
  S.blockIdx = 0;
  S.blockDeadline = 0;
  S.blockRemainingMs = SCH[0].m * 60000;
  if (handle) { clearInterval(handle); handle = null; }
  renderAll();
  save();
  toast('Session reset — the card stays. The deck doesn\u2019t negotiate.');
}

function advanceOne(effects) {
  S.blockIdx++;
  S.blockDeadline += SCH[S.blockIdx].m * 60000;
  if (effects) {
    const b = SCH[S.blockIdx];
    if (b.f) { sound('toFocus'); toast('Break\u2019s over — ' + b.m + ' minutes of focus. Back to it.'); }
    else { sound('toBreak'); toast('Focus block done — take ' + b.m + '. You earned it.'); }
  }
}

function tick() {
  if (S.phase !== 'running') return;
  const now = Date.now();
  if (now < S.blockDeadline) { renderTimer(); return; }
  if (S.blockIdx >= SCH.length - 1) { completeTimer(false); return; }
  advanceOne(true); // land in the next block with effects
  // if the tab slept through several blocks, catch up silently
  while (S.phase === 'running' && Date.now() >= S.blockDeadline && S.blockIdx < SCH.length - 1) {
    advanceOne(false);
  }
  if (S.blockIdx >= SCH.length - 1 && Date.now() >= S.blockDeadline) { completeTimer(false); return; }
  renderAll();
  save();
}

function completeTimer(silent) {
  S.phase = 'done';
  S.blockRemainingMs = 0;
  if (handle) { clearInterval(handle); handle = null; }
  const pomos = SCH ? SCH.filter((b) => b.f).length : 0;
  $('doneSub').textContent = 'You survived ' + S.card.number +
    (S.card.number === 1 ? ' hour' : ' hours') + ' of focus — ' + pomos + ' pomodoros strong.';
  renderAll();
  if (!silent) {
    confetti();
    sound('done');
    try { $('doneBox').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
  }
  save();
}

function newHand() {
  S = freshState();
  SCH = null;
  if (handle) { clearInterval(handle); handle = null; }
  $('fan').innerHTML = '';
  $('deck').classList.remove('dealt');
  $('fate').classList.add('hidden');
  $('timerbox').classList.add('hidden');
  $('doneBox').classList.add('hidden');
  setHint('\u25B2 tap the deck to deal your 3 fates \u25B2');
  renderAll();
  save();
  try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) {}
}

/* ---------------- rendering ---------------- */
function renderAll() {
  const tb = $('timerbox');
  const hasCard = !!S.card;
  const cur = SCH ? SCH[S.blockIdx] : null;

  tb.classList.toggle('running', S.phase === 'running');
  tb.classList.toggle('paused', S.phase === 'paused');
  tb.classList.toggle('done', S.phase === 'done');
  tb.classList.toggle('focus', !!(cur && cur.f));
  tb.classList.toggle('brk', !!(cur && !cur.f));

  $('startBtn').hidden = !(S.phase === 'ready' || S.phase === 'paused');
  $('startBtn').textContent = S.phase === 'paused' ? '\u25B6 RESUME' : '\u25B6 START STUDYING';
  $('pauseBtn').hidden = S.phase !== 'running';
  $('resetBtn').hidden = !hasCard || S.phase === 'done' || S.phase === 'idle';
  $('doneBox').classList.toggle('hidden', S.phase !== 'done');

  const labels = {
    idle: 'The deck is waiting.',
    dealt: 'Three fates on the table.',
    ready: 'Card chosen. Begin when ready.',
    running: cur && cur.f ? 'Focus — the equations are watching.' : 'Break: stand up, water, eyes off the screen. Brain facts below.',
    paused: 'Paused. The equations are judging you.',
    done: 'All focus hours served. Certified genius — temporarily.',
  };
  $('stateLabel').textContent = labels[S.phase] || '';

  renderTimeline();
  renderTimer();
}

function renderTimeline() {
  if (!SCH) return;
  const key = S.phase === 'done' ? -2 : S.blockIdx;
  if (key === lastTimelineKey) return;
  lastTimelineKey = key;
  const tl = $('timeline');
  tl.innerHTML = '';
  SCH.forEach((b, i) => {
    const seg = document.createElement('i');
    seg.className = (b.f ? 'fz' : 'bk') +
      (i < S.blockIdx || S.phase === 'done' ? ' done' : '') +
      (i === S.blockIdx && S.phase !== 'done' ? ' cur' : '');
    seg.style.flexGrow = b.m;
    tl.appendChild(seg);
  });
}

function renderTimer() {
  if (!SCH) return;
  const cur = SCH[S.blockIdx];
  const rem = blockRemaining();

  $('blockType').textContent = cur.f ? 'FOCUS' : 'BREAK';
  $('blockInfo').textContent = 'block ' + (S.blockIdx + 1) + '/' + SCH.length + ' \u00B7 ' + cur.m + ' min';
  $('digits').textContent = fmtMS(rem);

  const st = focusStats();
  $('fill').style.width = (st.totalMs ? Math.min(100, (st.doneMs / st.totalMs) * 100) : 0).toFixed(1) + '%';
  $('progressLabel').textContent = fmtDur(st.doneMs) + ' of ' + fmtDur(st.totalMs) + ' focus served';

  if (S.phase === 'running') document.title = fmtMS(rem) + ' ' + (cur.f ? 'FOCUS' : 'BREAK') + ' \u00B7 UNO Hours Picker';
  else if (S.phase === 'done') document.title = 'DONE \u2713 \u00B7 UNO Hours Picker';
  else if (S.phase === 'paused') document.title = 'PAUSED \u00B7 UNO Hours Picker';
  else document.title = 'UNO Hours Picker';
}

/* ---------------- facts ---------------- */
function renderFacts() {
  const pick = shuffle(FACTS.slice()).slice(0, 6);
  $('factsGrid').innerHTML = pick
    .map((f, i) => '<div class="fact" style="--i:' + i + '"><span class="fact-tag tag-' + f.t + '">' +
      TAG_LABEL[f.t] + '</span>' + f.x + '</div>')
    .join('');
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
    if (kind === 'deal') { tone(300, 0, 0.06, 'square', 0.05); tone(500, 0.05, 0.06, 'square', 0.05); tone(700, 0.1, 0.08, 'triangle', 0.06); }
    if (kind === 'choose') { tone(520, 0, 0.1, 'triangle', 0.08); tone(780, 0.09, 0.12, 'triangle', 0.08); }
    if (kind === 'blip') { tone(620, 0, 0.08, 'triangle', 0.06); }
    if (kind === 'toBreak') { tone(660, 0, 0.12, 'sine', 0.08); tone(440, 0.12, 0.16, 'sine', 0.08); }
    if (kind === 'toFocus') { tone(440, 0, 0.1, 'sine', 0.07); tone(660, 0.1, 0.14, 'sine', 0.08); }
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
  '<circle cx="50" cy="50" r="34"/><line x1="50" y1="50" x2="76" y2="27"/><text x="60" y="45" font-size="12" font-family="serif" fill="currentColor" stroke="none">r</text>',
  '<path d="M22 78 L22 26 L80 78 Z"/><path d="M22 60 h16 v18"/>',
  '<path d="M50 13 L85 39 L72 82 L28 82 L15 39 Z"/>',
  '<path d="M50 11 L84 30 L84 70 L50 89 L16 70 L16 30 Z"/><line x1="50" y1="11" x2="50" y2="89" stroke-dasharray="4 5"/><line x1="16" y1="30" x2="84" y2="70" stroke-dasharray="4 5"/>',
  '<rect x="22" y="22" width="56" height="56"/><circle cx="50" cy="50" r="28"/>',
  '<line x1="8" y1="50" x2="92" y2="50" stroke-dasharray="4 5"/><path d="M10 50 C 24 12, 38 12, 50 50 S 76 88, 90 50"/>',
  '<line x1="50" y1="8" x2="50" y2="92"/><line x1="10" y1="72" x2="90" y2="72"/><path d="M20 28 Q 50 118 80 28"/>',
  '<path d="M18 78 L82 78 L58 28"/><path d="M32 78 A 14 14 0 0 0 29 71"/><text x="38" y="70" font-size="13" font-family="serif" fill="currentColor" stroke="none">\u03B8</text>',
  '<path d="M14 64 A 36 36 0 0 1 86 64 L14 64 Z"/><line x1="50" y1="28" x2="50" y2="37"/><line x1="26" y1="46" x2="32" y2="52"/><line x1="74" y1="46" x2="68" y2="52"/>',
  '<path d="M50 14 L84 50 L50 86 L16 50 Z"/><line x1="50" y1="14" x2="50" y2="86" stroke-dasharray="3 5"/><line x1="16" y1="50" x2="84" y2="50" stroke-dasharray="3 5"/>',
  '<path d="M30 32 h36 v36 h-36 Z M30 32 l14 -13 h36 v36 l-14 13 M66 32 l14 -13"/>',
  '<rect x="12" y="12" width="76" height="76" stroke-dasharray="2 7"/><line x1="18" y1="80" x2="82" y2="24"/><circle cx="50" cy="52" r="3" fill="currentColor" stroke="none"/>',
  '<path d="M30 70 L30 30 L70 70 Z"/><rect x="30" y="70" width="18" height="18" transform="rotate(45 30 70)"/>',
];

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

    if (r < 0.5) {
      el.innerHTML = eqs[i % eqs.length];
      size = 15 + Math.random() * 20;
      el.style.fontSize = size.toFixed(1) + 'px';
    } else if (r < 0.72) {
      el.textContent = glyphs[i % glyphs.length];
      size = 34 + Math.random() * 40;
      el.style.fontSize = size.toFixed(0) + 'px';
    } else {
      size = 36 + Math.random() * 58;
      el.innerHTML =
        '<svg viewBox="0 0 100 100" width="' + size.toFixed(0) + '" height="' + size.toFixed(0) +
        '" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
        shapes[i % shapes.length] + '</svg>';
    }

    if (Math.random() < 0.16) {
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
  if (S.phase === 'idle') deal();
  else refuse();
}

document.addEventListener('DOMContentLoaded', () => {
  buildBg();
  renderFacts();
  restore();

  const deck = $('deck');
  deck.addEventListener('click', onDeck);
  deck.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onDeck(); }
  });

  $('startBtn').addEventListener('click', startTimer);
  $('pauseBtn').addEventListener('click', pauseTimer);
  $('resetBtn').addEventListener('click', resetClock);
  $('newCardBtn').addEventListener('click', newHand);
  $('shuffleFactsBtn').addEventListener('click', renderFacts);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.phase === 'running') tick();
  });
});
