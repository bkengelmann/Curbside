// Curbside game rules and solver. Pure logic, no DOM. Works in the browser (window.CurbCore) and in Node (require).
(function (root) {
  'use strict';
  const DIRS = { R: [1, 0], L: [-1, 0], D: [0, 1], U: [0, -1] };
  const SEATS = { 2: 4, 3: 6 };

  function carCells(car) {
    const horiz = car.dir === 'R' || car.dir === 'L';
    const out = [];
    for (let k = 0; k < car.len; k++) out.push(horiz ? [car.x + k, car.y] : [car.x, car.y + k]);
    return out;
  }
  function frontCell(car) {
    const cs = carCells(car);
    return (car.dir === 'R' || car.dir === 'D') ? cs[cs.length - 1] : cs[0];
  }
  function seatsOf(car) { return SEATS[car.len] || car.len * 2; }

  function occGrid(level, removed) {
    const g = new Int16Array(level.w * level.h).fill(-1);
    level.cars.forEach((car, i) => {
      if (removed[i]) return;
      for (const [x, y] of carCells(car)) g[y * level.w + x] = i;
    });
    return g;
  }
  // Cells between the car's nose and the lot edge. Returns index of the first blocking car, or -1 if clear.
  function blocker(level, occ, i) {
    const car = level.cars[i];
    const [dx, dy] = DIRS[car.dir];
    let [x, y] = frontCell(car);
    x += dx; y += dy;
    while (x >= 0 && y >= 0 && x < level.w && y < level.h) {
      const o = occ[y * level.w + x];
      if (o !== -1) return o;
      x += dx; y += dy;
    }
    return -1;
  }
  // How many open cells the car can roll before hitting the blocker (for the bump animation).
  function rollRoom(level, occ, i) {
    const car = level.cars[i];
    const [dx, dy] = DIRS[car.dir];
    let [x, y] = frontCell(car);
    let n = 0;
    x += dx; y += dy;
    while (x >= 0 && y >= 0 && x < level.w && y < level.h && occ[y * level.w + x] === -1) { n++; x += dx; y += dy; }
    return n;
  }
  function distToEdge(level, i) {
    const car = level.cars[i];
    const [x, y] = frontCell(car);
    if (car.dir === 'R') return level.w - 1 - x;
    if (car.dir === 'L') return x;
    if (car.dir === 'D') return level.h - 1 - y;
    return y;
  }

  function initState(level) {
    return {
      removed: level.cars.map(() => false),
      slots: Array(level.bays).fill(null),
      qi: 0, t: 0, status: 'play'
    };
  }
  function cloneState(s) {
    return { removed: s.removed.slice(), slots: s.slots.map(x => x && Object.assign({}, x)), qi: s.qi, t: s.t, status: s.status };
  }
  function canMove(level, s, i) {
    if (s.status !== 'play' || s.removed[i]) return false;
    return blocker(level, occGrid(level, s.removed), i) === -1;
  }
  function boardLoop(level, s, events) {
    const R = level.riders;
    while (s.qi < R.length) {
      const color = +R[s.qi];
      let best = -1;
      s.slots.forEach((b, k) => {
        if (b && level.cars[b.car].c === color && b.left > 0 && (best < 0 || b.t < s.slots[best].t)) best = k;
      });
      if (best < 0) break;
      const b = s.slots[best];
      b.left--; s.qi++;
      events.push({ type: 'board', slot: best, car: b.car, rider: s.qi - 1, left: b.left });
      if (b.left === 0) { events.push({ type: 'depart', slot: best, car: b.car }); s.slots[best] = null; }
    }
    if (s.qi >= R.length) { s.status = 'win'; events.push({ type: 'win' }); return; }
    if (s.slots.every(Boolean)) { s.status = 'jam'; events.push({ type: 'jam' }); }
  }
  // Tap car i. Returns { state, events, moved }. Never mutates the given state.
  function tap(level, state, i) {
    const s = cloneState(state);
    const events = [];
    if (s.status !== 'play' || s.removed[i]) return { state: s, events, moved: false };
    const occ = occGrid(level, s.removed);
    const blk = blocker(level, occ, i);
    if (blk !== -1) { events.push({ type: 'bump', car: i, by: blk, room: rollRoom(level, occ, i) }); return { state: s, events, moved: false }; }
    const slot = s.slots.indexOf(null);
    if (slot < 0) { events.push({ type: 'full', car: i }); return { state: s, events, moved: false }; }
    s.removed[i] = true;
    s.slots[slot] = { car: i, left: seatsOf(level.cars[i]), t: s.t++ };
    events.push({ type: 'leave', car: i, slot });
    boardLoop(level, s, events);
    return { state: s, events, moved: true };
  }

  // ---------- Solver ----------
  function key(s) {
    let k = '';
    for (let i = 0; i < s.removed.length; i++) k += s.removed[i] ? '1' : '0';
    k += '|' + s.qi + '|';
    // slot positions don't change what can happen next, only arrival order and seats left matter
    const live = s.slots.filter(Boolean).sort((a, b) => a.t - b.t);
    for (const b of live) k += b.car + ':' + b.left + ',';
    return k;
  }
  // Depth-first search for a winning tap sequence from state s. Returns array of car indexes, or null.
  function solve(level, start, limit) {
    limit = limit || 2e6;
    const dead = new Set();
    let nodes = 0;
    const path = [];
    function rec(s) {
      if (s.status === 'win') return true;
      if (s.status !== 'play') return false;
      if (++nodes > limit) throw new Error('limit');
      const k = key(s);
      if (dead.has(k)) return false;
      const occ = occGrid(level, s.removed);
      const front = +level.riders[s.qi];
      const moves = [];
      for (let i = 0; i < level.cars.length; i++) {
        if (s.removed[i] || blocker(level, occ, i) !== -1) continue;
        moves.push(i);
      }
      // try cars that match the front rider first, then others
      moves.sort((a, b) => (level.cars[b].c === front) - (level.cars[a].c === front));
      for (const i of moves) {
        const r = tap(level, s, i);
        if (!r.moved) continue;
        path.push(i);
        if (rec(r.state)) return true;
        path.pop();
      }
      dead.add(k);
      return false;
    }
    try {
      const ok = rec(start);
      return { solution: ok ? path.slice() : null, nodes };
    } catch (e) {
      if (e.message === 'limit') return { solution: null, nodes, gaveUp: true };
      throw e;
    }
  }
  function hint(level, s) {
    const r = solve(level, s, 300000);
    return r.solution && r.solution.length ? r.solution[0] : null;
  }

  const api = { DIRS, SEATS, carCells, frontCell, seatsOf, occGrid, blocker, rollRoom, distToEdge, initState, cloneState, canMove, tap, solve, hint, key };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CurbCore = api;
})(typeof window !== 'undefined' ? window : this);
