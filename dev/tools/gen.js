// Builds src/levels.js: designs candidate lots from seeds, checks each with the solver,
// measures how often a simple "match the front rider" player jams, and keeps the candidate
// closest to each level's target so the 30 levels ramp up smoothly.
// Run: node tools/gen.js
const path = require('path');
const fs = require('fs');
const C = require(path.join(__dirname, '../src/core.js'));

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
function shuffle(r, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// Level plan: grid, car count, colors, how many cars the intended solution juggles at once (active),
// share of 3-cell wagons, share of tarped cars, and target jam rate for the greedy player.
const PLAN = [
  [4, 4, 3, 2, 1, 0, 0, 0.0],
  [4, 5, 4, 2, 2, 0.0, 0, 0.0],
  [5, 5, 6, 3, 2, 0.2, 0, 0.05],
  [5, 6, 7, 3, 3, 0.2, 0, 0.1],
  [5, 6, 8, 3, 3, 0.25, 0, 0.15],
  [6, 6, 9, 4, 3, 0.25, 0, 0.2],
  [6, 7, 10, 4, 4, 0.25, 0, 0.25],
  [6, 7, 11, 4, 4, 0.3, 0, 0.3],
  [6, 7, 11, 4, 4, 0.3, 0.25, 0.3],
  [6, 7, 12, 4, 4, 0.3, 0.25, 0.35],
  [6, 8, 12, 5, 4, 0.3, 0.25, 0.35],
  [6, 8, 13, 5, 4, 0.3, 0.25, 0.4],
  [6, 8, 13, 5, 5, 0.3, 0.3, 0.4],
  [6, 8, 14, 5, 5, 0.3, 0.3, 0.45],
  [7, 8, 14, 5, 5, 0.3, 0.3, 0.45],
  [7, 8, 15, 5, 5, 0.3, 0.3, 0.5],
  [7, 8, 15, 5, 5, 0.35, 0.3, 0.5],
  [7, 8, 16, 5, 5, 0.35, 0.35, 0.55],
  [7, 9, 16, 5, 5, 0.35, 0.35, 0.55],
  [7, 9, 17, 6, 5, 0.35, 0.35, 0.6],
  [7, 9, 17, 6, 5, 0.35, 0.35, 0.6],
  [7, 9, 18, 6, 5, 0.35, 0.4, 0.62],
  [7, 9, 18, 6, 5, 0.35, 0.4, 0.65],
  [7, 9, 19, 6, 5, 0.35, 0.4, 0.65],
  [7, 9, 19, 6, 5, 0.4, 0.4, 0.68],
  [7, 9, 20, 6, 5, 0.4, 0.45, 0.7],
  [7, 9, 20, 6, 5, 0.4, 0.45, 0.72],
  [7, 9, 21, 6, 5, 0.4, 0.45, 0.75],
  [7, 9, 21, 6, 5, 0.4, 0.5, 0.78],
  [7, 9, 22, 6, 5, 0.4, 0.5, 0.8],
  // Lots 31-50 (added Dec 9): denser lots, more tarps, the greedy player jams more often,
  // and from lot 41 the curb has only four spots (ninth value = bays).
  [7, 9, 22, 6, 5, 0.4, 0.45, 0.82],
  [7, 9, 22, 6, 5, 0.45, 0.45, 0.83],
  [7, 9, 23, 6, 5, 0.4, 0.47, 0.84],
  [7, 9, 23, 6, 5, 0.45, 0.47, 0.85],
  [7, 9, 23, 6, 5, 0.45, 0.5, 0.86],
  [7, 9, 23, 6, 5, 0.45, 0.5, 0.87],
  [7, 9, 24, 6, 5, 0.4, 0.5, 0.88],
  [7, 9, 24, 6, 5, 0.45, 0.52, 0.89],
  [7, 9, 24, 6, 5, 0.45, 0.53, 0.9],
  [7, 9, 24, 6, 5, 0.45, 0.55, 0.9],
  [7, 9, 18, 5, 4, 0.4, 0.42, 0.8, 4],
  [7, 9, 19, 5, 4, 0.4, 0.44, 0.82, 4],
  [7, 9, 20, 6, 4, 0.4, 0.45, 0.84, 4],
  [7, 9, 20, 6, 4, 0.45, 0.46, 0.86, 4],
  [7, 9, 21, 6, 4, 0.45, 0.48, 0.87, 4],
  [7, 9, 21, 6, 4, 0.45, 0.5, 0.88, 4],
  [7, 9, 22, 6, 4, 0.45, 0.5, 0.89, 4],
  [7, 9, 22, 6, 4, 0.45, 0.52, 0.9, 4],
  [7, 9, 23, 6, 4, 0.45, 0.53, 0.91, 4],
  [7, 9, 23, 6, 4, 0.45, 0.55, 0.92, 4],
  // Lots 51-70 (added Dec 22): four spots, and after dark you only see the next few riders
  // (tenth value = riders shown: 8 at dusk, 6 at night).
  [7, 9, 21, 6, 4, 0.45, 0.45, 0.86, 4, 8],
  [7, 9, 21, 6, 4, 0.45, 0.46, 0.87, 4, 8],
  [7, 9, 22, 6, 4, 0.45, 0.47, 0.88, 4, 8],
  [7, 9, 22, 6, 4, 0.45, 0.48, 0.89, 4, 8],
  [7, 9, 22, 6, 4, 0.45, 0.49, 0.9, 4, 8],
  [7, 9, 23, 6, 4, 0.45, 0.5, 0.9, 4, 8],
  [7, 9, 23, 6, 4, 0.45, 0.51, 0.91, 4, 8],
  [7, 9, 23, 6, 4, 0.45, 0.52, 0.92, 4, 8],
  [7, 9, 24, 6, 4, 0.45, 0.53, 0.92, 4, 8],
  [7, 9, 24, 6, 4, 0.45, 0.55, 0.93, 4, 8],
  [7, 9, 22, 6, 4, 0.45, 0.45, 0.88, 4, 6],
  [7, 9, 22, 6, 4, 0.45, 0.46, 0.89, 4, 6],
  [7, 9, 23, 6, 4, 0.45, 0.47, 0.9, 4, 6],
  [7, 9, 23, 6, 4, 0.45, 0.48, 0.9, 4, 6],
  [7, 9, 23, 6, 4, 0.45, 0.49, 0.91, 4, 6],
  [7, 9, 24, 6, 4, 0.45, 0.5, 0.91, 4, 6],
  [7, 9, 24, 6, 4, 0.45, 0.51, 0.92, 4, 6],
  [7, 9, 24, 6, 4, 0.45, 0.52, 0.93, 4, 6],
  [7, 9, 25, 6, 4, 0.45, 0.53, 0.93, 4, 6],
  [7, 9, 25, 6, 4, 0.45, 0.55, 0.94, 4, 6]
];
const BAYS = 5;
// Lots already shipped stay exactly as they are, so saved stars keep pointing at the same lots.
// Pass --all to regenerate everything from scratch.
const KEEP = process.argv.includes('--all') ? [] : (() => { try { delete require.cache[require.resolve('../src/levels.js')]; return require('../src/levels.js'); } catch (e) { return []; } })();

function placeCars(r, w, h, n, p3) {
  for (let attempt = 0; attempt < 400; attempt++) {
    const occ = new Int8Array(w * h);
    const cars = [];
    let tries = 0;
    while (cars.length < n && tries++ < 600) {
      const len = r() < p3 ? 3 : 2;
      const horiz = r() < 0.5;
      const x = Math.floor(r() * (horiz ? w - len + 1 : w));
      const y = Math.floor(r() * (horiz ? h : h - len + 1));
      const dir = horiz ? (r() < 0.5 ? 'R' : 'L') : (r() < 0.5 ? 'D' : 'U');
      const car = { x, y, len, dir };
      const cells = C.carCells(car);
      if (cells.some(([cx, cy]) => occ[cy * w + cx])) continue;
      // no two cars nose to nose in the same lane (instant deadlock)
      cells.forEach(([cx, cy]) => { occ[cy * w + cx] = 1; });
      cars.push(car);
    }
    if (cars.length < n) continue;
    const lvl = { w, h, cars };
    const layers = peel(lvl);
    if (layers) return { cars, layers };
  }
  return null;
}
// Peel off free cars in rounds. Returns number of rounds, or 0 if some cars can never get out.
function peel(lvl) {
  const removed = lvl.cars.map(() => false);
  let rounds = 0, left = lvl.cars.length;
  while (left) {
    const occ = C.occGrid(lvl, removed);
    const free = lvl.cars.map((_, i) => !removed[i] && C.blocker(lvl, occ, i) === -1);
    const n = free.filter(Boolean).length;
    if (!n) return 0;
    free.forEach((f, i) => { if (f) removed[i] = true; });
    left -= n; rounds++;
  }
  return rounds;
}
// A random order the cars could leave in (respecting who blocks whom).
function randomOrder(r, lvl) {
  const removed = lvl.cars.map(() => false);
  const order = [];
  while (order.length < lvl.cars.length) {
    const occ = C.occGrid(lvl, removed);
    const free = lvl.cars.map((_, i) => i).filter(i => !removed[i] && C.blocker(lvl, occ, i) === -1);
    const i = pick(r, free);
    removed[i] = true; order.push(i);
  }
  return order;
}
// Riders that the given leave-order serves with `active` cars parked at once.
function riders(r, lvl, order, active) {
  const seats = lvl.cars.map(c => C.seatsOf(c));
  const act = [];
  let next = 0, out = '';
  while (next < order.length || act.length) {
    while (act.length < active && next < order.length) act.push(order[next++]);
    // pick a color among parked cars; it boards the earliest-parked car of that color
    const colors = [...new Set(act.map(i => lvl.cars[i].c))];
    const col = pick(r, colors);
    const k = act.findIndex(i => lvl.cars[i].c === col);
    const car = act[k];
    out += col;
    if (--seats[car] === 0) act.splice(k, 1);
  }
  return out;
}
function greedyJamRate(lvl, trials, r) {
  let jams = 0;
  for (let t = 0; t < trials; t++) {
    let s = C.initState(lvl);
    while (s.status === 'play') {
      const occ = C.occGrid(lvl, s.removed);
      const free = lvl.cars.map((_, i) => i).filter(i => !s.removed[i] && C.blocker(lvl, occ, i) === -1);
      const front = +lvl.riders[s.qi];
      const match = free.filter(i => lvl.cars[i].c === front);
      const i = match.length ? pick(r, match) : pick(r, free);
      s = C.tap(lvl, s, i).state;
    }
    if (s.status !== 'win') jams++;
  }
  return jams / trials;
}

function build(idx, seed) {
  const [w, h, n, nc, active, p3, tarp, , bays = BAYS, peek = 0] = PLAN[idx];
  const r = rng(seed);
  const placed = placeCars(r, w, h, n, p3);
  if (!placed) return null;
  const cars = placed.cars;
  const cols = shuffle(r, cars.map((_, i) => i % nc));
  cars.forEach((c, i) => { c.c = cols[i]; });
  const lvl = { w, h, bays, cars };
  if (peek) lvl.peek = peek;
  const order = randomOrder(r, lvl);
  lvl.riders = riders(r, lvl, order, active);
  // tarps: only on cars that start blocked, so each one is a surprise you uncover
  if (tarp) {
    const occ = C.occGrid(lvl, cars.map(() => false));
    if (idx < 30) cars.forEach((c, i) => { if (C.blocker(lvl, occ, i) !== -1 && r() < tarp * 1.6) c.tarp = 1; });
    else {
      // lots 31+: tarp a set share of all cars (about what lot 30 has), never more than are blocked
      const blocked = shuffle(r, cars.map((_, i) => i).filter(i => C.blocker(lvl, occ, i) !== -1));
      blocked.slice(0, Math.round(tarp * cars.length)).forEach(i => { cars[i].tarp = 1; });
    }
  }
  const sol = C.solve(lvl, C.initState(lvl), 400000);
  if (!sol.solution) return null;
  // the in-game hint searches up to 300k positions; keep lots well inside that from the start
  if (sol.nodes > 120000) return null;
  lvl.nodes = sol.nodes;
  lvl.layers = placed.layers;
  return lvl;
}

const levels = [];
let report = '';
PLAN.forEach((p, idx) => {
  if (idx < KEEP.length) { const k = KEEP[idx]; levels.push(Object.assign({ w: k.w, h: k.h, bays: k.bays, riders: k.riders, cars: k.cars }, k.peek ? { peek: k.peek } : {}));  return; }
  const target = p[7];
  let best = null, bestScore = Infinity, bestRate = 0;
  const r = rng(9000 + idx);
  for (let k = 0; k < 70; k++) {
    const seed = 1000 * (idx + 1) + k;
    const lvl = build(idx, seed);
    if (!lvl) continue;
    const rate = greedyJamRate(lvl, 160, r);
    const wantLayers = Math.min(2 + Math.floor(idx / 5), 7);
    const score = Math.abs(rate - target) + 0.08 * Math.max(0, wantLayers - lvl.layers);
    if (score < bestScore) { best = lvl; bestScore = score; bestRate = rate; best.seed = seed; }
  }
  if (!best) throw new Error('no level for ' + (idx + 1));
  report += `L${idx + 1}: ${best.w}x${best.h} cars=${best.cars.length} riders=${best.riders.length} layers=${best.layers} tarps=${best.cars.filter(c => c.tarp).length} bays=${best.bays} peek=${best.peek || '-'} greedyJam=${bestRate.toFixed(2)} (target ${target}) nodes=${best.nodes} seed=${best.seed}\n`;
  delete best.layers; delete best.seed; delete best.nodes;
  levels.push(best);
});
const compact = levels.map(l => Object.assign({ w: l.w, h: l.h, bays: l.bays }, l.peek ? { peek: l.peek } : {}, { cars: l.cars.map(c => [c.x, c.y, c.len, c.dir, c.c, c.tarp ? 1 : 0]), riders: l.riders }));
fs.writeFileSync(path.join(__dirname, '../src/levels.js'),
  '// Curbside levels. Generated by tools/gen.js, each checked solvable. car = [x, y, length, facing, color, tarped]\n' +
  'const CURB_LEVELS_RAW = ' + JSON.stringify(compact) + ';\n' +
  'const CURB_LEVELS = CURB_LEVELS_RAW.map(l => ({ w: l.w, h: l.h, bays: l.bays, peek: l.peek || 0, riders: l.riders, cars: l.cars.map(([x, y, len, dir, c, tarp]) => ({ x, y, len, dir, c, tarp: !!tarp })) }));\n' +
  "if (typeof module === 'object' && module.exports) module.exports = CURB_LEVELS;\n");
console.log(report);
