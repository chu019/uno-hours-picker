/* ============ UNO HOURS PICKER — v3 (specials, tokens, to-do, stats) ============ */
'use strict';

const $ = (id) => document.getElementById(id);

const COLORS = {
  red:    { hex: '#e42535' },
  yellow: { hex: '#ffd500' },
  green:  { hex: '#37b34a' },
  blue:   { hex: '#0a97d9' },
  wild:   { hex: '#b18cff' },
};
const COLOR_KEYS = ['red', 'yellow', 'green', 'blue'];
const UNO_PALETTE = ['#e42535', '#ffd500', '#37b34a', '#0a97d9'];

const SESSION_KEY = 'uhp-session-v1';
const PROFILE_KEY = 'uhp-profile-v1';

/* ---------------- special cards ---------------- */
const SPECIALS = {
  skip:  { sym: '\u2298', name: 'SKIP', accent: '#e42535', short: 'cut 30 focus minutes from your card' },
  wild:  { sym: '\u2605', name: 'WILD', accent: '#ffd500', short: 'adds a pick-any-number card to your hand' },
  plus2: { sym: '+2',     name: '+2',   accent: '#37b34a', short: 'deals 2 extra cards into your hand' },
  plus4: { sym: '+4',     name: '+4',   accent: '#0a97d9', short: '+4 hours on your card, +4 bonus tokens if you finish' },
};
const SP_KEYS = ['skip', 'wild', 'plus2', 'plus4'];

const SP_PULL_MSG = {
  skip:  '\u2298 SKIP pulled \u2014 tap its chip to erase 30 focus minutes from your card.',
  wild:  '\u2605 WILD pulled \u2014 tap its chip to add a pick-any-number card to your hand.',
  plus2: '+2 pulled \u2014 tap its chip to deal 2 extra cards into your hand.',
  plus4: '+4 pulled \u2014 tap its chip to load 4 more hours onto your card. Finish for +4 bonus tokens.',
};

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
 * SESSION S:
 *   phase: 'idle' → 'dealt' (cards fanned, awaiting choice)
 *                → 'ready' (card chosen, timer armed)
 *                → 'running' | 'paused' → 'done'
 *   dealt: [{n, color} | {wild: true}] — the hand (3–6 cards)
 *   card: {number, color} — the chosen fate (color may be 'wild')
 *   focusMin: total focus minutes required (mutable via SKIP / +4)
 *   surge: true if +4 was applied (bonus tokens on completion)
 *   blockIdx / blockDeadline (running) / blockRemainingMs
 * PROFILE P: tokens, owned specials, session log, card history, todos, streaks
 */
function freshState() {
  return { phase: 'idle', dealt: null, card: null, focusMin: 0, surge: false, blockIdx: 0, blockDeadline: 0, blockRemainingMs: 0 };
}
let S = freshState();
let P = null;
let SCH = null;      // schedule: [{f:1|0, m:minutes}, ...]
let handle = null;   // tick interval
let lastTimelineKey = -1;
let wildModalIdx = -1;
let giveupArmT = null;

/* ---------------- pomodoro schedule ----------------
 * N minutes of pure focus, in the user's rhythm:
 *   hour 1:  25 focus / 5 break / 25 focus / 5 break
 *   hours 2+: 30 focus / 10 break, twice per hour
 *   closer:  partial final block tops it up exactly
 * Focus always sums to exactly N minutes. Works for any N,
 * so SKIP (-30) and +4 (+240) can rebuild it live. */
function buildSchedule(focusMin) {
  const blocks = [];
  const F = (m) => ({ f: 1, m });
  const B = (m) => ({ f: 0, m });
  let remaining = Math.max(0, Math.round(focusMin));
  let chunk = 0;
  while (remaining > 0) {
    const take = Math.min(chunk < 2 ? 25 : 30, remaining);
    blocks.push(F(take));
    remaining -= take;
    if (remaining > 0) blocks.push(B(chunk < 2 ? 5 : 10));
    chunk++;
  }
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
function tokensFor(cardNumber) {
  return cardNumber <= 3 ? 1 : cardNumber <= 6 ? 2 : 3;
}
function dayKey(ts) {
  const d = new Date(ts);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/* ---------------- profile (persistent: tokens, log, todos) ---------------- */
function freshProfile() {
  return {
    tokens: 1,
    specials: { skip: 0, wild: 0, plus2: 0, plus4: 0 },
    sessions: [],
    cards: { dealt: 0, chosen: 0, byNumber: {}, byColor: {}, hoursMs: 0 },
    todos: [],
    bestStreak: 0,
    lastPull: null,
    welcomed: false,
  };
}

function loadProfile() {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null'); } catch (e) { data = null; }
  P = Object.assign(freshProfile(), data || {});
  P.specials = Object.assign({ skip: 0, wild: 0, plus2: 0, plus4: 0 }, (data && data.specials) || {});
  P.cards = Object.assign({ dealt: 0, chosen: 0, byNumber: {}, byColor: {}, hoursMs: 0 }, (data && data.cards) || {});
  P.sessions = Array.isArray(P.sessions) ? P.sessions : [];
  P.todos = Array.isArray(P.todos) ? P.todos : [];
}

function saveProfile() {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(P)); } catch (e) { /* memory-only profile */ }
}

/* ---------------- persistence (session survives refresh) ---------------- */
function save() {
  try {
    if (S.phase === 'idle') localStorage.removeItem(SESSION_KEY);
    else localStorage.setItem(SESSION_KEY, JSON.stringify(S));
  } catch (e) { /* storage unavailable — fate lives in memory only */ }
}

function validDealtCard(c) {
  if (c && c.wild === true) return true;
  return !!(c && c.n >= 1 && c.n <= 10 && COLORS[c.color]);
}

function restore() {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return; }
  if (!data || typeof data !== 'object') return;
  if (!['idle', 'dealt', 'ready', 'running', 'paused', 'done'].includes(data.phase)) return;

  // validate the dealt hand
  if (data.phase === 'dealt') {
    if (!Array.isArray(data.dealt) || data.dealt.length < 3 || data.dealt.length > 6) return;
    if (!data.dealt.every(validDealtCard)) return;
  }
  // validate the chosen card
  if (['ready', 'running', 'paused', 'done'].includes(data.phase)) {
    const c = data.card;
    if (!c || !(c.number >= 1 && c.number <= 10) || !COLORS[c.color]) return;
    data.focusMin = Math.round(data.focusMin) || c.number * 60;
    SCH = buildSchedule(data.focusMin);
    if (data.phase === 'done') data.blockIdx = SCH.length - 1;
    else if (!(data.blockIdx >= 0 && data.blockIdx < SCH.length)) return;
    if (data.phase === 'running' && !(data.blockDeadline > 0)) return;
  }

  S = Object.assign(freshState(), data);

  if (S.phase === 'dealt') {
    $('deck').classList.add('dealt');
    renderFan({ instant: true });
    setHint('pick one \u2014 the only choice you get', true);
    return;
  }

  setRootColor(S.card.color);
  renderFan({ instant: true });
  setHint(null);
  $('fate').classList.remove('hidden');
  $('timerbox').classList.remove('hidden');

  if (S.phase === 'done') {
    S.blockIdx = SCH ? Math.max(0, SCH.length - 1) : 0;
    const pomos = SCH ? SCH.filter((b) => b.f).length : 0;
    const last = P.sessions[P.sessions.length - 1];
    const studied = last && last.status === 'done' ? last.studiedMs : S.focusMin * 60000;
    $('doneSub').textContent = 'You survived ' + fmtDur(studied) + ' of focus \u2014 ' + pomos + ' pomodoros strong.';
    if (last && last.tokens > 0) {
      $('doneReward').textContent = '+ ' + last.tokens + ' TOKEN' + (last.tokens === 1 ? '' : 'S') + ' EARNED \u2B21';
    } else {
      $('doneReward').textContent = '';
    }
  }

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
  // card history: every dealt card counts
  for (const c of S.dealt) {
    P.cards.dealt++;
    P.cards.byNumber[c.n] = (P.cards.byNumber[c.n] || 0) + 1;
  }
  saveProfile();
  renderFan();
  renderStats();
  sound('deal');
  setHint('pick one \u2014 the only choice you get', true);
  save();
}

function onFanCard(i) {
  if (S.phase !== 'dealt' || i < 0 || i >= S.dealt.length) return;
  const c = S.dealt[i];
  if (c.wild) { openWildModal(i); return; }
  commitChoice(i, { number: c.n, color: c.color });
}

function chooseWild(n) {
  if (wildModalIdx < 0) return;
  closeWildModal();
  commitChoice(wildModalIdx, { number: n, color: 'wild' });
}

function commitChoice(i, card) {
  S.card = card;
  S.focusMin = card.number * 60;
  S.surge = false;
  SCH = buildSchedule(S.focusMin);
  S.phase = 'ready';
  S.blockIdx = 0;
  S.blockDeadline = 0;
  S.blockRemainingMs = SCH[0].m * 60000;

  // card history: chosen cards
  P.cards.chosen++;
  P.cards.byColor[card.color] = (P.cards.byColor[card.color] || 0) + 1;
  P.cards.hoursMs += card.number * 3600000;
  saveProfile();
  renderStats();

  setRootColor(card.color);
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

/* ---------------- fan rendering (3–6 cards, wild support) ---------------- */
function fanCardHTML(c, chosenNumber) {
  if (c.wild) {
    const bigTxt = chosenNumber != null ? chosenNumber : '\u2605';
    return '<div class="flipper">' +
        '<div class="face back" aria-hidden="true"><div class="oval back-oval"></div><div class="back-logo">UNO<span>HOURS</span></div></div>' +
        '<div class="face front wild-front"><div class="oval wild-oval"></div>' +
          '<span class="corner tl">\u2605</span>' +
          '<span class="big">' + bigTxt + '</span>' +
          '<span class="corner br">\u2605</span>' +
        '</div>' +
      '</div>';
  }
  return '<div class="flipper">' +
      '<div class="face back" aria-hidden="true"><div class="oval back-oval"></div><div class="back-logo">UNO<span>HOURS</span></div></div>' +
      '<div class="face front"><div class="oval front-oval"></div>' +
        '<span class="corner tl">' + c.n + '</span>' +
        '<span class="big">' + c.n + '</span>' +
        '<span class="corner br">' + c.n + '</span>' +
      '</div>' +
    '</div>';
}

function renderFan(opts = {}) {
  const fan = $('fan');
  fan.innerHTML = '';
  if (!S.dealt) { fan.style.removeProperty('--fcw'); return; }
  const count = S.dealt.length;
  const spread = (count - 1) / 2;
  const rotStep = count <= 3 ? 9 : count === 4 ? 7.5 : 6;
  const yStep = count <= 3 ? 10 : 8;
  const fcw = count <= 3 ? null : count === 4 ? 'clamp(74px, 21vw, 126px)' : 'clamp(62px, 17vw, 108px)';
  if (fcw) fan.style.setProperty('--fcw', fcw); else fan.style.removeProperty('--fcw');

  const chosenIdx = S.card
    ? S.dealt.findIndex((d, j) => (S.card.color === 'wild' && d.wild) || (!d.wild && d.n === S.card.number && d.color === S.card.color))
    : -1;

  S.dealt.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'fan-card' + (opts.instant ? ' static' : '');
    if (!c.wild) b.style.setProperty('--card-color', COLORS[c.color].hex);
    b.style.setProperty('--frot', ((i - spread) * rotStep).toFixed(1) + 'deg');
    b.style.setProperty('--fy', (Math.abs(i - spread) * yStep).toFixed(0) + 'px');
    b.style.setProperty('--i', i);
    b.setAttribute('aria-label', c.wild ? 'Choose the wild card' : 'Choose ' + c.n + ' hours');
    const chosenNumber = (i === chosenIdx && c.wild) ? S.card.number : null;
    b.innerHTML = fanCardHTML(c, chosenNumber);
    b.addEventListener('click', () => onFanCard(i));
    fan.appendChild(b);
    if (opts.instant) b.classList.add('flipped');
    else setTimeout(() => b.classList.add('flipped'), 260 + i * 140);
  });

  // after a choice, mark chosen / rejected without animations
  if (chosenIdx >= 0) {
    [...fan.children].forEach((el, j) => {
      if (j === chosenIdx) el.classList.add('chosen');
      else { el.classList.add('rejected', 'gone'); if (opts.instant) el.classList.add('static'); }
    });
  }
}

/* ---------------- pomodoro timer ---------------- */
function blockRemaining() {
  if (S.phase === 'running') return Math.max(0, S.blockDeadline - Date.now());
  return Math.max(0, S.blockRemainingMs);
}

function focusStats() {
  let doneMs = 0;
  if (SCH) {
    for (let i = 0; i < S.blockIdx; i++) if (SCH[i].f) doneMs += SCH[i].m * 60000;
    const cur = SCH[S.blockIdx];
    if (cur && cur.f) doneMs += cur.m * 60000 - blockRemaining();
  }
  const totalMs = (S.focusMin || (S.card ? S.card.number * 60 : 0)) * 60000;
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
  if (!S.card || !['running', 'paused'].includes(S.phase)) return;
  S.phase = 'ready';
  S.blockIdx = 0;
  S.blockDeadline = 0;
  S.blockRemainingMs = SCH[0].m * 60000;
  if (handle) { clearInterval(handle); handle = null; }
  renderAll();
  save();
  toast('Session reset \u2014 the card stays. The deck doesn\u2019t negotiate.');
}

/* give up: two-tap armed, logs focus already served */
function giveUp() {
  if (!['ready', 'running', 'paused'].includes(S.phase)) return;
  const btn = $('giveupBtn');
  if (!btn.classList.contains('armed')) {
    btn.classList.add('armed');
    btn.textContent = 'SURE? TAP AGAIN';
    clearTimeout(giveupArmT);
    giveupArmT = setTimeout(() => { btn.classList.remove('armed'); btn.textContent = '\u2715 GIVE UP'; }, 2600);
    return;
  }
  clearTimeout(giveupArmT);
  btn.classList.remove('armed');
  btn.textContent = '\u2715 GIVE UP';
  const st = focusStats();
  if (st.doneMs >= 60000) {
    logSession('quit', st.doneMs, 0);
    toast('Logged ' + fmtDur(st.doneMs) + ' of focus. The deck forgets nothing.', 'gold');
  } else {
    toast('Fate abandoned. No hours logged.');
  }
  sound('toBreak');
  newHand();
}

/* ---------------- schedule surgery (SKIP / +4) ---------------- */
function reschedule(newFocusMin) {
  if (!S.card || !['ready', 'running', 'paused'].includes(S.phase)) return;
  const st = focusStats();
  let chunksDone = 0;
  for (let i = 0; i < S.blockIdx; i++) if (SCH[i].f) chunksDone++;
  const cur = SCH[S.blockIdx];
  const wasBreak = !!(!cur.f && S.phase !== 'done');
  const brkRem = wasBreak ? blockRemaining() : 0;

  S.focusMin = Math.max(0, Math.round(newFocusMin));
  if (S.focusMin * 60000 <= st.doneMs) { completeTimer(false); return; }

  SCH = buildSchedule(S.focusMin);
  lastTimelineKey = -1; // force timeline redraw

  // walk the new schedule to the same logical cursor
  let i = 0, focusSeen = 0, placed = false;
  while (i < SCH.length) {
    const b = SCH[i];
    if (b.f) {
      if (focusSeen < chunksDone) { focusSeen++; i++; continue; }
      if (wasBreak) break; // handled by the break scan below
      let beforeMs = 0;
      for (let k = 0; k < i; k++) if (SCH[k].f) beforeMs += SCH[k].m * 60000;
      const elapsedMs = st.doneMs - beforeMs;
      if (elapsedMs >= b.m * 60000) {
        // current block already fully served in the new plan → move on
        if (i + 1 < SCH.length) { S.blockIdx = i + 1; S.blockRemainingMs = SCH[i + 1].m * 60000; }
        else { completeTimer(false); return; }
      } else {
        S.blockIdx = i;
        S.blockRemainingMs = b.m * 60000 - elapsedMs;
      }
      placed = true;
      break;
    }
    i++;
  }
  if (wasBreak && !placed) {
    // find the break that follows the completed focus blocks (head is unchanged)
    let j = 0, seen = 0;
    while (j < SCH.length) {
      if (SCH[j].f) { seen++; j++; continue; }
      if (seen === chunksDone && j > 0 && SCH[j - 1].f) {
        S.blockIdx = j;
        S.blockRemainingMs = Math.min(brkRem, SCH[j].m * 60000);
        placed = true;
        break;
      }
      j++;
    }
    if (!placed) { completeTimer(false); return; }
  }

  if (S.phase === 'running') S.blockDeadline = Date.now() + S.blockRemainingMs;
  renderAll();
  save();
}

function advanceOne(effects) {
  S.blockIdx++;
  S.blockDeadline += SCH[S.blockIdx].m * 60000;
  if (effects) {
    const b = SCH[S.blockIdx];
    if (b.f) { sound('toFocus'); toast('Break\u2019s over \u2014 ' + b.m + ' minutes of focus. Back to it.'); }
    else { sound('toBreak'); toast('Focus block done \u2014 take ' + b.m + '. You earned it.', 'green'); }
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
  if (S.phase === 'done') return; // never reward twice
  const actuallyDone = focusStats().doneMs; // what was truly focused (SKIP-clear can shrink the requirement below it)
  S.phase = 'done';
  S.blockRemainingMs = 0;
  S.blockIdx = SCH ? Math.max(0, SCH.length - 1) : 0;
  if (handle) { clearInterval(handle); handle = null; }

  const pomos = SCH ? SCH.filter((b) => b.f).length : 0;
  const studied = Math.max(S.focusMin * 60000, actuallyDone);
  const reward = tokensFor(S.card.number) + (S.surge ? 4 : 0);
  P.tokens += reward;
  logSession('done', studied, reward);
  saveProfile();
  renderSpecials();
  tokenBump();

  $('doneSub').textContent = 'You survived ' + fmtDur(studied) + ' of focus \u2014 ' + pomos + ' pomodoros strong.';
  $('doneReward').textContent = '+ ' + reward + ' TOKEN' + (reward === 1 ? '' : 'S') + ' EARNED \u2B21';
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
  lastTimelineKey = -1;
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

/* ---------------- session log & stats ---------------- */
function logSession(status, studiedMs, tokens) {
  let blocks = 0;
  if (SCH) { for (let i = 0; i <= Math.min(S.blockIdx, SCH.length - 1); i++) if (SCH[i].f) blocks++; }
  P.sessions.push({
    ts: Date.now(),
    n: S.card.number,
    color: S.card.color,
    focusMin: S.focusMin,
    studiedMs: Math.round(studiedMs),
    blocks,
    tokens: tokens || 0,
    status,
  });
  if (P.sessions.length > 200) P.sessions = P.sessions.slice(-200);
  saveProfile();
  renderStats();
}

function streaks() {
  const days = new Set(P.sessions.filter((s) => s.status === 'done').map((s) => dayKey(s.ts)));
  let cur = 0;
  const d = new Date();
  if (!days.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1); // streak alive through yesterday
  while (days.has(dayKey(d.getTime()))) { cur++; d.setDate(d.getDate() - 1); }

  let best = 0, run = 0, prev = null;
  for (const k of [...days].sort()) {
    if (prev) {
      const pd = new Date(prev + 'T00:00:00');
      pd.setDate(pd.getDate() + 1);
      run = dayKey(pd.getTime()) === k ? run + 1 : 1;
    } else run = 1;
    if (run > best) best = run;
    prev = k;
  }
  if (best > (P.bestStreak || 0)) { P.bestStreak = best; saveProfile(); }
  return { cur, best: Math.max(best, P.bestStreak || 0) };
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderStats() {
  const done = P.sessions.filter((s) => s.status === 'done');
  const totalMs = P.sessions.reduce((a, s) => a + (s.studiedMs || 0), 0);
  const tokEarned = P.sessions.reduce((a, s) => a + (s.tokens || 0), 0);
  const st = streaks();
  const biggest = done.reduce((a, s) => Math.max(a, s.n), 0);
  let favColor = '—', favMax = 0;
  for (const k of Object.keys(P.cards.byColor)) {
    if (P.cards.byColor[k] > favMax) { favMax = P.cards.byColor[k]; favColor = k; }
  }

  const tiles = [
    { v: fmtDur(totalMs), l: 'total focus served', c: 'green' },
    { v: String(done.length) + (P.sessions.length > done.length ? ' (+' + (P.sessions.length - done.length) + ')' : ''), l: 'sessions finished', c: '' },
    { v: '\u2B21 ' + tokEarned, l: 'tokens earned', c: 'gold' },
    { v: String(st.cur) + 'd', l: 'current streak', c: 'violet' },
    { v: String(st.best) + 'd', l: 'best streak', c: '' },
    { v: biggest ? biggest + 'h' : '—', l: 'biggest card done', c: '' },
    { v: favMax ? favColor.toUpperCase() : '—', l: 'favorite card color', c: '' },
    { v: String(P.cards.chosen), l: 'fates chosen', c: '' },
  ];
  $('statTiles').innerHTML = tiles.map((t) =>
    '<div class="tile' + (t.c ? ' ' + t.c : '') + '"><div class="tv">' + t.v + '</div><div class="tl">' + t.l + '</div></div>'
  ).join('');

  // last 7 days bars
  const byDay = {};
  for (const s of P.sessions) {
    const k = dayKey(s.ts);
    byDay[k] = (byDay[k] || 0) + (s.studiedMs || 0);
  }
  const days = [];
  const wd = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    days.push({ label: wd[d.getDay()], key: dayKey(d.getTime()), ms: byDay[dayKey(d.getTime())] || 0 });
  }
  const max7 = Math.max(3600000, ...days.map((d) => d.ms));
  $('bars7').innerHTML = days.map((d) =>
    '<div class="b7col"><div class="b7val">' + (d.ms > 0 ? fmtDur(d.ms) : '') + '</div>' +
    '<div class="b7bar" style="height:' + Math.max(3, (d.ms / max7) * 78).toFixed(1) + '%"></div>' +
    '<div class="b7lab">' + d.label + '</div></div>'
  ).join('');

  // cards dealt by number
  const maxN = Math.max(1, ...Array.from({ length: 10 }, (_, i) => P.cards.byNumber[i + 1] || 0));
  $('barsN').innerHTML = Array.from({ length: 10 }, (_, i) => {
    const n = i + 1;
    const c = P.cards.byNumber[n] || 0;
    return '<div class="bNcol"><div class="b7val">' + (c > 0 ? c : '') + '</div>' +
      '<div class="bNbar" style="height:' + Math.max(3, (c / maxN) * 66).toFixed(1) + '%"></div>' +
      '<div class="bNlab">' + n + '</div></div>';
  }).join('');

  // card colors
  const tally = [['red', 'red'], ['yellow', 'yellow'], ['green', 'green'], ['blue', 'blue'], ['wild', 'wild']];
  $('colorTally').innerHTML = tally.map(([k]) =>
    '<span class="ct-chip" style="--c:' + COLORS[k].hex + '"><span class="ct-dot"></span>' +
    k.toUpperCase() + ' <b class="ct-n">' + (P.cards.byColor[k] || 0) + '</b></span>'
  ).join('');

  // summary line
  const summary = document.getElementById('cardsSummary');
  if (summary) summary.remove();
  const sumEl = document.createElement('p');
  sumEl.className = 'sp-note';
  sumEl.id = 'cardsSummary';
  sumEl.style.textAlign = 'center';
  sumEl.innerHTML = P.cards.dealt + ' cards dealt \u00B7 ' + P.cards.chosen + ' chosen \u00B7 ' + fmtDur(P.cards.hoursMs) + ' of fate on the table \u00B7 zero ever drawn';
  document.querySelector('.charts').after(sumEl);

  // session log table
  const rows = P.sessions.slice().reverse().slice(0, 60).map((s) => {
    const d = new Date(s.ts);
    const when = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' \u00B7 ' +
      String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const col = COLORS[s.color] ? s.color : 'wild';
    const lcd = col === 'wild' ? '<span class="lcd wild"></span>' : '<span class="lcd" style="--c:' + COLORS[col].hex + '"></span>';
    const stCls = s.status === 'done' ? '<span class="st-done">\u2713 done</span>' : '<span class="st-quit">\u2717 quit</span>';
    const rw = s.tokens > 0 ? '<span class="rw">+' + s.tokens + ' \u2B21</span>' : '<span class="rw none">\u2014</span>';
    return '<tr><td>' + when + '</td><td><span class="log-card">' + lcd + s.n + 'h</span></td><td>' + fmtDur(s.studiedMs) +
      '</td><td>' + s.blocks + '</td><td>' + rw + '</td><td>' + stCls + '</td></tr>';
  }).join('');
  $('logBody').innerHTML = rows;
  $('logEmpty').classList.toggle('hidden', rows !== '');
}

/* ---------------- specials: pull & use ---------------- */
function spCardHTML(k) {
  const s = SPECIALS[k];
  return '<div class="spcard' + (k === 'wild' ? ' wild' : '') + '" style="--a:' + s.accent + '">' +
    '<div class="sp-oval"></div>' +
    '<span class="sp-corner tl">' + s.sym + '</span>' +
    '<span class="sp-big">' + s.sym + '</span>' +
    '<span class="sp-corner br">' + s.sym + '</span>' +
  '</div>';
}

function revealSpecial(k) {
  $('spReveal').innerHTML = spCardHTML(k);
  const card = $('spReveal').querySelector('.spcard');
  if (card) card.classList.add('pop');
  $('spRevealDesc').textContent = SPECIALS[k].name + ' \u2014 ' + SPECIALS[k].short + '.';
}

function pullSpecial() {
  if (P.tokens < 1) {
    toast('No tokens left \u2014 complete your drawn hours to earn more. The deck respects nothing else.', 'gold');
    try {
      $('sdeck').animate(
        [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(7px)' }, { transform: 'translateX(0)' }],
        { duration: 300, easing: 'ease-out' }
      );
    } catch (e) {}
    return;
  }
  P.tokens--;
  const k = SP_KEYS[Math.floor(Math.random() * SP_KEYS.length)];
  P.specials[k]++;
  P.lastPull = k;
  saveProfile();
  renderSpecials();
  revealSpecial(k);
  sound('special');
  toast(SP_PULL_MSG[k], 'gold');
}

function useSpecial(k) {
  if (!(P.specials[k] > 0)) return;
  const spend = () => { P.specials[k]--; saveProfile(); renderSpecials(); };
  const active = S.card && ['ready', 'running', 'paused'].includes(S.phase);

  if (k === 'skip') {
    if (!active) { toast('\u2298 SKIP needs an active card \u2014 choose your fate first.'); return; }
    spend();
    sound('use');
    reschedule(S.focusMin - 30);
    toast('\u2298 SKIP: 30 focus minutes erased. ' + (S.phase === 'done' ? 'Card cleared \u2014 and paid in full.' : 'The universe forgives half an hour.'), 'gold');
    return;
  }
  if (k === 'wild') {
    if (S.phase !== 'dealt') { toast('\u2605 WILD works while your hand is on the table \u2014 deal first, choose later.'); return; }
    if (S.dealt.some((c) => c.wild)) { toast('There\u2019s already a \u2605 card in your hand.'); return; }
    spend();
    S.dealt.push({ wild: true });
    renderFan();
    save();
    sound('deal');
    toast('\u2605 A wild card joins your hand \u2014 tap it to choose any number from 1 to 10.', 'gold');
    return;
  }
  if (k === 'plus2') {
    if (S.phase !== 'dealt') { toast('+2 works while your hand is on the table \u2014 deal first, choose later.'); return; }
    const numbered = S.dealt.filter((c) => !c.wild).length;
    if (numbered >= 5) { toast('Hand\u2019s already maxed at five cards \u2014 no more mercy.'); return; }
    spend();
    const have = new Set(S.dealt.filter((c) => !c.wild).map((c) => c.n));
    const pool = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((n) => !have.has(n)));
    const extra = pool.slice(0, 2).map((n) => ({ n, color: COLOR_KEYS[Math.floor(Math.random() * 4)] }));
    for (const c of extra) { P.cards.dealt++; P.cards.byNumber[c.n] = (P.cards.byNumber[c.n] || 0) + 1; }
    saveProfile();
    S.dealt.push(...extra);
    renderFan();
    renderStats();
    save();
    sound('deal');
    toast('+2: two extra fates dealt. More choice, same destiny.', 'gold');
    return;
  }
  if (k === 'plus4') {
    if (!active) { toast('+4 needs an active card \u2014 choose your fate first.'); return; }
    spend();
    S.surge = true;
    sound('special');
    reschedule(S.focusMin + 240);
    toast('+4 HOURS LOADED onto your card. Finish it for +4 bonus tokens \u2014 the deck believes in you now.', 'gold');
    return;
  }
}

function renderSpecials() {
  $('tokenCount').textContent = P.tokens;
  $('pullBtn').textContent = P.tokens > 0 ? 'PULL \u00B7 1 TOKEN' : 'PULL \u00B7 NO TOKENS';
  const chips = [];
  for (const k of SP_KEYS) {
    if (P.specials[k] > 0) {
      const s = SPECIALS[k];
      chips.push('<button class="chip" data-k="' + k + '" style="--a:' + s.accent + '">' +
        s.sym + ' ' + s.name + ' <b>\u00D7' + P.specials[k] + '</b></button>');
    }
  }
  $('chips').innerHTML = chips.length ? chips.join('') : '<span class="chip-none">no specials yet \u2014 earn tokens, then pull</span>';
  [...$('chips').querySelectorAll('.chip')].forEach((b) => {
    b.addEventListener('click', () => useSpecial(b.dataset.k));
  });
}

function tokenBump() {
  const tb = $('tokenBox');
  if (!tb) return;
  tb.classList.remove('bump');
  void tb.offsetWidth;
  tb.classList.add('bump');
  setTimeout(() => tb.classList.remove('bump'), 700);
}

/* ---------------- wild modal ---------------- */
function openWildModal(i) {
  wildModalIdx = i;
  $('wildModal').classList.remove('hidden');
  sound('choose');
}
function closeWildModal() {
  $('wildModal').classList.add('hidden');
  wildModalIdx = -1;
}

/* ---------------- to-do list (survives refresh) ---------------- */
function renderTodos() {
  const list = $('todoList');
  if (!P.todos.length) {
    list.innerHTML = '<li class="todo-empty">nothing yet \u2014 add a task above</li>';
  } else {
    list.innerHTML = P.todos.map((t) =>
      '<li class="todo-item' + (t.done ? ' done' : '') + '" data-id="' + t.id + '">' +
        '<button class="todo-check" aria-label="toggle task"></button>' +
        '<span class="todo-text">' + esc(t.text) + '</span>' +
        '<button class="todo-del" aria-label="delete task">\u00D7</button>' +
      '</li>'
    ).join('');
  }
  const doneN = P.todos.filter((t) => t.done).length;
  $('todoCount').textContent = doneN + ' / ' + P.todos.length + ' done';
  $('todoClear').style.visibility = doneN ? 'visible' : 'hidden';
}

function addTodo(text) {
  text = String(text || '').trim();
  if (!text) return;
  P.todos.push({ id: Date.now() + Math.floor(Math.random() * 1000), text: text.slice(0, 140), done: false });
  if (P.todos.length > 100) P.todos = P.todos.slice(-100);
  saveProfile();
  renderTodos();
  sound('blip');
}

function wireTodos() {
  $('todoForm').addEventListener('submit', (e) => {
    e.preventDefault();
    addTodo($('todoInput').value);
    $('todoInput').value = '';
    $('todoInput').focus();
  });
  $('todoList').addEventListener('click', (e) => {
    const item = e.target.closest('.todo-item[data-id]');
    if (!item) return;
    const id = Number(item.dataset.id);
    const t = P.todos.find((x) => x.id === id);
    if (!t) return;
    if (e.target.closest('.todo-del')) {
      P.todos = P.todos.filter((x) => x.id !== id);
      saveProfile();
      renderTodos();
    } else if (e.target.closest('.todo-check') || e.target.closest('.todo-text')) {
      t.done = !t.done;
      saveProfile();
      renderTodos();
      if (t.done) { sound('choose'); toast('Task checked \u2014 dopamine delivered.', 'green'); }
    }
  });
  $('todoClear').addEventListener('click', () => {
    P.todos = P.todos.filter((t) => !t.done);
    saveProfile();
    renderTodos();
  });
}

/* ---------------- rendering ---------------- */
function setRootColor(colorKey) {
  document.documentElement.style.setProperty('--card-color', COLORS[colorKey].hex);
  $('fateHours').classList.toggle('yellow', colorKey === 'yellow' || colorKey === 'wild');
  $('fateHours').textContent = S.card ? S.card.number : '?';
  $('fatePlural').style.display = S.card && S.card.number === 1 ? 'none' : 'inline';
}

function setHint(text, steady) {
  const h = $('pullHint');
  if (!text) { h.classList.add('hidden'); return; }
  h.classList.remove('hidden');
  h.classList.toggle('steady', !!steady);
  h.textContent = text;
}

function refuse() {
  if (S.phase === 'dealt') toast('Pick one of your fates first.');
  else if (S.phase === 'done') toast('You already survived this hand \u2014 deal a new one below.');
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
  $('resetBtn').hidden = !['running', 'paused'].includes(S.phase);
  const gu = $('giveupBtn');
  gu.hidden = !['ready', 'running', 'paused'].includes(S.phase);
  if (!gu.classList.contains('armed')) gu.textContent = '\u2715 GIVE UP';
  $('doneBox').classList.toggle('hidden', S.phase !== 'done');

  const labels = {
    idle: 'The deck is waiting.',
    dealt: 'Fates on the table \u2014 pick your poison.',
    ready: 'Card chosen. Begin when ready.',
    running: cur && cur.f ? 'Focus \u2014 the equations are watching.' : 'Break: stand up, water, eyes off the screen. Brain facts below.',
    paused: 'Paused. The equations are judging you.',
    done: 'All focus hours served. Certified genius \u2014 temporarily.',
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
  if (!SCH || !SCH.length || !S.card) return;
  const cur = SCH[S.blockIdx];
  const rem = blockRemaining();

  $('blockType').textContent = cur.f ? 'FOCUS' : 'BREAK';
  $('blockInfo').textContent = 'block ' + (S.blockIdx + 1) + '/' + SCH.length + ' \u00B7 ' + cur.m + ' min';
  $('digits').textContent = S.phase === 'done' ? '0:00' : fmtMS(rem);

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
function toast(msg, kind) {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'toast show' + (kind === 'gold' ? ' gold' : kind === 'green' ? ' green' : '');
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.classList.remove('show'); }, 3200);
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
    if (kind === 'special') { tone(392, 0, 0.09, 'square', 0.05); tone(523.25, 0.08, 0.09, 'square', 0.05); tone(659.25, 0.16, 0.14, 'triangle', 0.07); }
    if (kind === 'use') { tone(620, 0, 0.08, 'triangle', 0.07); tone(930, 0.07, 0.1, 'triangle', 0.06); }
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
  loadProfile();
  renderSpecials();
  if (P.lastPull && P.specials && SPECIALS[P.lastPull]) revealSpecial(P.lastPull);
  renderStats();
  renderTodos();
  restore();

  if (!P.welcomed) {
    P.welcomed = true;
    saveProfile();
    setTimeout(() => toast('Welcome gift: 1 token \u2B21 \u2014 complete your drawn hours to earn more.', 'gold'), 900);
  }

  const deck = $('deck');
  deck.addEventListener('click', onDeck);
  deck.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onDeck(); }
  });

  $('sdeck').addEventListener('click', pullSpecial);
  $('sdeck').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pullSpecial(); }
  });
  $('pullBtn').addEventListener('click', pullSpecial);

  $('startBtn').addEventListener('click', startTimer);
  $('pauseBtn').addEventListener('click', pauseTimer);
  $('resetBtn').addEventListener('click', resetClock);
  $('giveupBtn').addEventListener('click', giveUp);
  $('newCardBtn').addEventListener('click', newHand);
  $('shuffleFactsBtn').addEventListener('click', renderFacts);

  // wild modal
  $('wildGrid').innerHTML = Array.from({ length: 10 }, (_, i) =>
    '<button class="wild-n" data-n="' + (i + 1) + '">' + (i + 1) + '</button>'
  ).join('');
  [...$('wildGrid').querySelectorAll('.wild-n')].forEach((b) => {
    b.addEventListener('click', () => chooseWild(Number(b.dataset.n)));
  });
  $('wildCancel').addEventListener('click', closeWildModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('wildModal').classList.contains('hidden')) closeWildModal();
  });

  wireTodos();

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.phase === 'running') tick();
  });
});
