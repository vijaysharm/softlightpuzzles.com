import { check, linkBetween, sideOf, ways } from './rules.js';

const FIRST = '2026-12-18', CELL = 56, SVG = 'http://www.w3.org/2000/svg';
const NAMES = { tracks: 'Train Tracks', loops: 'Loops' };
const $ = id => document.getElementById(id);
const dayName = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateOf = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => dayName(new Date());

// A shared link names a day and maybe a puzzle: ?day=2026-12-18&kind=loops. The website has no sudoku yet.
const asked = new URLSearchParams(location.search);
const askedDay = /^\d{4}-\d{2}-\d{2}$/.test(asked.get('day') ?? '') ? asked.get('day') : null;
const askedKind = asked.get('kind') === 'loops' || location.hash === '#loops' ? 'loops' : 'tracks';

let day, kind = askedKind, puzzle, state, past = [], cursor = 0, loading = 0;

// Saved marks stay in this browser.
const saved = {
  get(day, kind) { try { return JSON.parse(localStorage.getItem(`softlight:${day}:${kind}`)); } catch { return null; } },
  set() { try { localStorage.setItem(`softlight:${day}:${kind}`, JSON.stringify(state)); } catch { /* private windows may refuse */ } },
};

async function open(newDay, newKind) {
  // Never ahead of today, except that the first puzzles show until their day comes.
  day = newDay > today() ? today() : newDay;
  if (day < FIRST) day = FIRST;
  kind = newKind; puzzle = null; past = []; cursor = 0;
  const mine = ++loading;
  $('date').textContent = dateOf(day).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  $('before').disabled = day <= FIRST;
  $('after').disabled = day >= today();
  for (const k of ['tracks', 'loops']) {
    $(`pick-${k}`).setAttribute('aria-pressed', k === kind);
    $(`help-${k}`).hidden = k !== kind;
  }
  $('hint-text').hidden = true;
  $('grid').replaceChildren();
  $('level').textContent = '';
  say('');
  try {
    const answer = await fetch(`puzzles/${day.slice(0, 7)}.json`);
    if (!answer.ok) throw new Error(answer.status);
    const found = (await answer.json())[day]?.[kind];
    if (mine !== loading) return;
    if (!found) throw new Error('missing');
    puzzle = { ...found, kind };
  } catch {
    if (mine === loading) { buttons(); say('This puzzle didn’t load. Please try again in a moment.'); }
    return;
  }
  const kept = saved.get(day, kind);
  state = kept && typeof kept === 'object' && kept.links && kept.crosses ? kept : { links: {}, crosses: {} };
  $('level').textContent = `${NAMES[kind]}, ${puzzle.level}`;
  draw();
}

// MARKS. links: 1 drawn, 2 crossed out. crosses: squares with no track.

const given = link => puzzle.givens.includes(link);
const drawnLinks = () => new Set([...puzzle.givens, ...Object.keys(state.links).filter(l => state.links[l] === 1).map(Number)]);

function mark(link, value) {
  if (given(link)) return;
  if (value) state.links[link] = value; else delete state.links[link];
  if (value === 1 && kind === 'tracks') for (const j of ends(link)) delete state.crosses[j];
}
const ends = link => { const j = link >> 1; return [j, j + (link & 1 ? sideOf(puzzle) : 1)]; };

function remember() { past.push(JSON.stringify(state)); if (past.length > 500) past.shift(); }

/** A tap on a square (tracks): clear what's drawn there, or add or remove a cross. */
function tapSquare(joint) {
  const mine = ways(joint, sideOf(puzzle)).filter(w => state.links[w.link] === 1);
  if (mine.length) mine.forEach(w => mark(w.link, 0));
  else if (state.crosses[joint]) delete state.crosses[joint];
  else if (!check(puzzle, drawnLinks()).degree[joint]) state.crosses[joint] = 1;
}
const tapSide = link => mark(link, ((state.links[link] || 0) + 1) % 3);

// DRAWING

function add(name, attributes, parent = $('grid')) {
  const e = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v);
  return parent.appendChild(e);
}
function words(text, x, y, className) { add('text', { x, y, class: className }).textContent = text; }

const centre = joint => {
  const n = sideOf(puzzle), half = kind === 'tracks' ? CELL / 2 : 0;
  return [joint % n * CELL + half, Math.floor(joint / n) * CELL + half];
};
const STEP = { right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1] };

/** Rails and sleepers through a square. One way alone stops in the middle. */
function rails(joint, out, className) {
  const [cx, cy] = centre(joint), half = CELL / 2, gauge = 9, tie = 15;
  const straight = out.length !== 2 || STEP[out[0]][0] === -STEP[out[1]][0] && STEP[out[0]][1] === -STEP[out[1]][1];
  let d = '', ties = '';
  if (straight) {
    for (const way of out) {
      const [x, y] = STEP[way];
      for (const s of [-1, 1]) d += `M${cx - y * gauge * s} ${cy + x * gauge * s}l${x * half} ${y * half}`;
      for (const t of [0.22, 0.5, 0.78]) ties += `M${cx + x * half * t - y * tie} ${cy + y * half * t + x * tie}l${2 * y * tie} ${-2 * x * tie}`;
    }
  } else {
    const [a, b] = out.map(w => STEP[w]), kx = cx + (a[0] + b[0]) * half, ky = cy + (a[1] + b[1]) * half;
    const at = (t, r) => [kx - (b[0] * Math.cos(t) + a[0] * Math.sin(t)) * r, ky - (b[1] * Math.cos(t) + a[1] * Math.sin(t)) * r];
    const sweep = a[0] * b[1] - a[1] * b[0] > 0 ? 0 : 1;
    for (const r of [half - gauge, half + gauge]) d += `M${at(0, r)}A${r} ${r} 0 0 ${sweep} ${at(Math.PI / 2, r)}`;
    for (const t of [0.15, 0.5, 0.85]) ties += `M${at(t * Math.PI / 2, half - tie)}L${at(t * Math.PI / 2, half + tie)}`;
  }
  add('path', { d: ties, class: `tie ${className}` });
  add('path', { d, class: `rail ${className}` });
}

function cross(x, y, r) { add('path', { d: `M${x - r} ${y - r}l${2 * r} ${2 * r}M${x + r} ${y - r}l${-2 * r} ${2 * r}`, class: 'cross' }); }

function draw() {
  const svg = $('grid'), n = sideOf(puzzle), wide = puzzle.size * CELL, drawn = drawnLinks(), result = check(puzzle, drawn);
  svg.replaceChildren();
  svg.setAttribute('class', result.solved ? 'solved' : '');
  if (kind === 'tracks') {
    svg.setAttribute('viewBox', `-34 -46 ${wide + 84} ${wide + 86}`);
    for (let i = 0; i <= puzzle.size; i++) {
      add('path', { d: `M0 ${i * CELL}H${wide}M${i * CELL} 0V${wide}`, class: i % puzzle.size ? 'line' : 'line edge' });
    }
    for (let i = 0; i < puzzle.size; i++) {
      words(puzzle.clues[n + i], (i + .5) * CELL, -22, `clue ${result.clues[n + i]}`);
      words(puzzle.clues[i], wide + 25, (i + .5) * CELL, `clue ${result.clues[i]}`);
    }
    words('A', -18, (puzzle.start + .5) * CELL, 'gate');
    words('B', (puzzle.end + .5) * CELL, wide + 22, 'gate');
    const printed = new Set(puzzle.givens.flatMap(ends));
    for (let j = 0; j < n * n; j++) {
      const out = ways(j, n).filter(w => drawn.has(w.link)).map(w => w.way);
      if (j === puzzle.start * n) out.push('left');
      if (j === (n - 1) * n + puzzle.end) out.push('down');
      if (out.length) rails(j, out, out.length > 2 ? 'wrong' : printed.has(j) ? 'given' : '');
      else if (state.crosses[j]) cross(...centre(j), 8);
    }
  } else {
    svg.setAttribute('viewBox', `-20 -20 ${wide + 40} ${wide + 40}`);
    puzzle.clues.forEach((c, i) => {
      if (c !== null) words(c, (i % puzzle.size + .5) * CELL, (Math.floor(i / puzzle.size) + .5) * CELL, `clue ${result.clues[i]}`);
    });
    for (const key of Object.keys(state.links)) {
      const [a, b] = ends(+key).map(centre);
      if (state.links[key] === 2) cross((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 6);
      else add('path', { d: `M${a}L${b}`, class: 'loop' });
    }
    for (let j = 0; j < n * n; j++) {
      const [cx, cy] = centre(j);
      add('circle', { cx, cy, r: result.branches.includes(j) ? 7 : 4, class: result.branches.includes(j) ? 'dot wrong' : 'dot' });
    }
  }
  const [x, y] = centre(cursor);
  add('rect', { x: x - 22, y: y - 22, width: 44, height: 44, rx: 8, class: 'cursor' });
  svg.setAttribute('aria-label', `${NAMES[kind]} puzzle, ${puzzle.size} by ${puzzle.size}. Arrow keys move, Shift with an arrow draws${kind === 'tracks' ? ', X marks a square' : ''}.`);
  buttons(result.solved);
  if (result.solved) say(`Solved! That’s ${dateOf(day).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}’s ${NAMES[kind]}.`);
  else if ($('say').textContent.startsWith('Solved')) say('');
  return result;
}

function buttons(solved = false) {
  $('undo').disabled = !puzzle || !past.length;
  $('again').disabled = !puzzle || !Object.keys(state.links).length && !Object.keys(state.crosses).length;
  $('hint').disabled = !puzzle || solved;
  $('print').disabled = !puzzle;
  $('done').hidden = !solved;
  if (solved) $('hint-text').hidden = true;
}
function say(text) { $('say').textContent = text; }
/** After a move by the reader, `before` is how the puzzle looked. Undo and Start again leave it out, so they count nothing. */
function changed(before) {
  saved.set();
  const { solved } = draw();
  if (before === '{"links":{},"crosses":{}}') window.softlightCount?.(`played-${kind}`);
  if (before && solved) window.softlightCount?.(`solved-${kind}`);
}
const isSolved = () => check(puzzle, drawnLinks()).solved;

// POINTER. Drag to draw or rub out, tap to mark.

let stroke = null;
function place(event) {
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform($('grid').getScreenCTM().inverse());
  return [point.x, point.y];
}
function nearest([x, y]) {
  const n = sideOf(puzzle), at = v => kind === 'tracks' ? Math.floor(v / CELL) : Math.round(v / CELL);
  const column = at(x), row = at(y);
  return row >= 0 && column >= 0 && row < n && column < n ? row * n + column : null;
}
$('grid').addEventListener('pointerdown', event => {
  if (!puzzle || event.button || stroke || isSolved()) return;
  const from = place(event);
  stroke = { id: event.pointerId, from, last: from, joint: nearest(from), drew: false, value: null, before: JSON.stringify(state) };
  $('grid').setPointerCapture(event.pointerId);
});
$('grid').addEventListener('pointermove', event => {
  if (!stroke || event.pointerId !== stroke.id) return;
  const to = place(event), [x0, y0] = stroke.last, far = Math.hypot(to[0] - x0, to[1] - y0), steps = Math.ceil(far / (CELL / 6));
  for (let i = 1; i <= steps; i++) {
    const at = [x0 + (to[0] - x0) * i / steps, y0 + (to[1] - y0) * i / steps], joint = nearest(at);
    if (joint === null || joint === stroke.joint) continue;
    const link = stroke.joint === null ? undefined : linkBetween(stroke.joint, joint, sideOf(puzzle));
    stroke.joint = joint;
    if (link === undefined) continue;
    // The first side decides whether this stroke draws or rubs out.
    stroke.value ??= state.links[link] === 1 ? 0 : 1;
    mark(link, stroke.value);
    stroke.drew = true;
  }
  stroke.last = to;
  if (stroke.drew) draw();
});
$('grid').addEventListener('pointerup', event => {
  if (!stroke || event.pointerId !== stroke.id) return;
  const { from, drew, before } = stroke, to = place(event);
  stroke = null;
  if (!drew && Math.hypot(to[0] - from[0], to[1] - from[1]) < CELL / 3) {
    if (kind === 'tracks') {
      const joint = nearest(from);
      if (joint !== null) { cursor = joint; tapSquare(joint); }
    } else {
      const link = nearestSide(from);
      if (link !== null) tapSide(link);
    }
  }
  if (JSON.stringify(state) !== before) { past.push(before); changed(before); }
});
$('grid').addEventListener('pointercancel', event => {
  if (!stroke || event.pointerId !== stroke.id) return;
  state = JSON.parse(stroke.before); stroke = null; draw();
});
function nearestSide([x, y]) {
  const n = sideOf(puzzle), cell = Math.max(0, Math.min(n - 2, Math.floor(x / CELL))), row = Math.max(0, Math.min(n - 2, Math.floor(y / CELL)));
  const corner = row * n + cell, dx = x - cell * CELL, dy = y - row * CELL;
  const [far, link] = [[Math.abs(dy), corner * 2], [Math.abs(CELL - dy), (corner + n) * 2], [Math.abs(dx), corner * 2 + 1], [Math.abs(CELL - dx), (corner + 1) * 2 + 1]]
    .sort((a, b) => a[0] - b[0])[0];
  return far < CELL * .42 ? link : null;
}

// KEYBOARD
$('grid').addEventListener('keydown', event => {
  if (!puzzle || event.metaKey || event.ctrlKey || event.altKey) return;
  const way = { ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left', ArrowUp: 'up' }[event.key];
  const isMark = kind === 'tracks' && (event.key === 'x' || event.key === 'X' || event.key === ' ');
  if (!way && !isMark) return;
  event.preventDefault();
  const before = JSON.stringify(state);
  if (isMark) { if (!isSolved()) tapSquare(cursor); }
  else {
    const next = ways(cursor, sideOf(puzzle)).find(w => w.way === way);
    if (!next) return;
    if (event.shiftKey && !isSolved()) kind === 'loops' ? tapSide(next.link) : mark(next.link, state.links[next.link] === 1 ? 0 : 1);
    // Loops stays put, so the same key can go on to a cross and then nothing.
    if (!event.shiftKey || kind === 'tracks') cursor = next.to;
  }
  if (JSON.stringify(state) !== before) { past.push(before); changed(before); } else draw();
});

// BUTTONS
$('undo').addEventListener('click', () => { if (past.length) { state = JSON.parse(past.pop()); changed(); } });
$('again').addEventListener('click', () => { remember(); state = { links: {}, crosses: {} }; changed(); });
$('hint').addEventListener('click', () => { $('hint-text').hidden = false; $('hint-line').textContent = puzzle.hint; });
$('before').addEventListener('click', () => move(-1));
$('after').addEventListener('click', () => move(1));
function move(by) { const d = dateOf(day); d.setDate(d.getDate() + by); open(dayName(d), kind); }
for (const k of ['tracks', 'loops']) $(`pick-${k}`).addEventListener('click', () => { history.replaceState(null, '', `#${k}`); open(day, k); });
$('share').addEventListener('click', async () => {
  const text = `I solved Softlight’s ${NAMES[kind]} for ${dateOf(day).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}.`, url = `https://softlightpuzzles.com/daily/#${kind}`;
  try {
    if (navigator.share) await navigator.share({ text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); $('share').textContent = 'Copied'; setTimeout(() => { $('share').textContent = 'Share'; }, 2000); }
  } catch { /* the reader closed the share sheet */ }
});
// PRINT. Paper always gets the empty puzzle; the marks come back afterwards.
let set = null;
addEventListener('beforeprint', () => {
  if (!puzzle || set) return;
  set = state; state = { links: {}, crosses: {} }; draw();
  $('print-rules').replaceChildren(...[...$(`help-${kind}`).querySelectorAll('details:first-child > p')].slice(0, kind === 'tracks' ? 4 : 2).map(p => p.cloneNode(true)));
});
addEventListener('afterprint', () => { if (set) { state = set; set = null; draw(); } });
$('print').addEventListener('click', () => print());
// A page left open overnight offers the new day.
document.addEventListener('visibilitychange', () => { if (!document.hidden && day) $('after').disabled = day >= today(); });

open(askedDay ?? today(), kind);
