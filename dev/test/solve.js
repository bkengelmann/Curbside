// Checks every level: rider counts match seats per color, the solver finds a way out,
// and replaying that answer through the game rules ends in a win. Run: node test/solve.js
const C = require('../src/core.js');
const LV = require('../src/levels.js');
let fail = 0;
LV.forEach((lvl, i) => {
  const seats = {}, riders = {};
  lvl.cars.forEach(c => { seats[c.c] = (seats[c.c] || 0) + C.seatsOf(c); });
  for (const ch of lvl.riders) riders[ch] = (riders[ch] || 0) + 1;
  const okCount = Object.keys(seats).every(k => seats[k] === riders[k]) && Object.keys(riders).every(k => seats[k] === riders[k]);
  const t0 = Date.now();
  const r = C.solve(lvl, C.initState(lvl), 3e6);
  let s = C.initState(lvl);
  for (const i of r.solution || []) s = C.tap(lvl, s, i).state;
  const won = s.status === 'win';
  // hint from the start must also point somewhere useful, fast
  const t1 = Date.now(); const h = C.hint(lvl, C.initState(lvl)); const hintMs = Date.now() - t1;
  const ok = okCount && won && h !== null;
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} lot ${String(i + 1).padStart(2)}  cars ${String(lvl.cars.length).padStart(2)}  riders ${String(lvl.riders.length).padStart(3)}  solver nodes ${String(r.nodes).padStart(6)} (${Date.now() - t0 - hintMs} ms)  hint ${hintMs} ms`);
});
console.log(fail ? `${fail} level(s) failed` : `all ${LV.length} levels solvable`);
process.exit(fail ? 1 : 0);
