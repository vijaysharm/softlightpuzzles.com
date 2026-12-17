// The printed rules, checked without knowing the answer. Each puzzle has exactly one solution, so keeping every rule means solved.
// A joint is a square (tracks) or a dot (loops). A link is joint * 2 to the right, plus 1 for down.

export const sideOf = p => p.kind === 'tracks' ? p.size : p.size + 1;

/** The four ways out of a joint: the link, the joint it reaches, and the direction. */
export function ways(joint, n) {
  const row = Math.floor(joint / n), column = joint % n, found = [];
  if (column < n - 1) found.push({ link: joint * 2, to: joint + 1, way: 'right' });
  if (row < n - 1) found.push({ link: joint * 2 + 1, to: joint + n, way: 'down' });
  if (column > 0) found.push({ link: (joint - 1) * 2, to: joint - 1, way: 'left' });
  if (row > 0) found.push({ link: (joint - n) * 2 + 1, to: joint - n, way: 'up' });
  return found;
}

export const linkBetween = (a, b, n) => ways(a, n).find(w => w.to === b)?.link;

/** The sides of a loops square. */
export function sidesOf(clue, size) {
  const corner = Math.floor(clue / size) * (size + 1) + clue % size;
  return [corner * 2, (corner + size + 1) * 2, corner * 2 + 1, (corner + 1) * 2 + 1];
}

/** `drawn` is a Set of links. */
export function check(p, drawn) {
  const n = sideOf(p), tracks = p.kind === 'tracks';
  const exits = tracks ? [p.start * n, (n - 1) * n + p.end] : [];
  const degree = Array.from({ length: n * n }, (_, j) =>
    ways(j, n).filter(w => drawn.has(w.link)).length + exits.filter(e => e === j).length);
  const used = degree.flatMap((d, j) => d > 0 ? [j] : []);
  const branches = used.filter(j => degree[j] > 2);
  const counts = p.clues.map((_, i) => tracks
    ? used.filter(j => i < n ? Math.floor(j / n) === i : j % n === i - n).length
    : sidesOf(i, p.size).filter(l => drawn.has(l)).length);
  const clues = p.clues.map((c, i) => c === null ? null : counts[i] > c ? 'over' : counts[i] === c ? 'met' : 'under');
  const reached = new Set(used.slice(0, 1)), waiting = [...reached];
  while (waiting.length) {
    const j = waiting.pop();
    for (const w of ways(j, n)) if (drawn.has(w.link) && !reached.has(w.to)) { reached.add(w.to); waiting.push(w.to); }
  }
  const solved = used.length > 0 && used.every(j => degree[j] === 2) && reached.size === used.length
    && clues.every(c => c === null || c === 'met') && p.givens.every(l => drawn.has(l));
  return { solved, branches, clues, degree };
}
