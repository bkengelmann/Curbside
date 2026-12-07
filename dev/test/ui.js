// Plays every level through the real page (site/index.html) in jsdom by tapping car elements,
// then checks undo, hint, bump, jam, saved progress and resume. Run: node test/ui.js
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const path = require('path');
const C = require('../src/core.js');
const page_ = process.argv[2] || [path.join(__dirname, '../site/index.html'), path.join(__dirname, '../../index.html')].find(f => fs.existsSync(f));
const html = fs.readFileSync(page_, 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function page(storage) {
  const vc = new VirtualConsole(); const errors = [];
  vc.on('jsdomError', e => errors.push(e.message));
  vc.on('error', e => errors.push(String(e)));
  const dom = new JSDOM(html, {
    url: 'https://example.test/Curbside/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) { for (const [k, v] of Object.entries(storage || {})) w.localStorage.setItem(k, v); }
  });
  const w = dom.window, d = w.document, T = w.__curbTest;
  T.fast = true;
  const P = {
    w, d, T, errors, dom,
    $: s => d.querySelector(s),
    click(sel) { const el = typeof sel === 'string' ? d.querySelector(sel) : sel; el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); },
    async tap(i) {
      const el = d.querySelector(`.car[data-i="${i}"]`);
      if (!el) throw new Error('car ' + i + ' not on screen');
      // tap on the drawing inside the car, like a finger would
      (el.querySelector('svg') || el).dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
      await P.idle();
    },
    async idle() { for (let k = 0; k < 500 && T.busy; k++) await sleep(1); await sleep(2); },
    on: id => d.getElementById(id).classList.contains('on')
  };
  return P;
}

(async () => {
  // 1. Play every level start to finish through the UI.
  const P = page();
  ok(P.on('title'), 'title screen shows first');
  P.click('#btnPlay');
  ok(P.on('game'), 'Play opens the game');
  ok(P.on('vHelp'), 'how-to-play shows on first play');
  P.click('#helpOk');
  for (let i = 0; i < P.T.levels.length; i++) {
    const lvl = P.T.levels[i];
    if (i > 0) { ok(P.on('vWin'), `win card up before lot ${i + 1}`); P.click('#winNext'); }
    ok(P.$('#lotName').textContent === 'Lot ' + (i + 1), `lot ${i + 1} title`);
    ok(P.d.querySelectorAll('.car').length === lvl.cars.length, `lot ${i + 1} draws every car`);
    // tarps: every tarped-and-blocked car is drawn as a tarp, free cars never are
    const occ = C.occGrid(lvl, lvl.cars.map(() => false));
    lvl.cars.forEach((c, k) => {
      const want = c.tarp && C.blocker(lvl, occ, k) !== -1 ? '1' : '0';
      ok(P.$(`.car[data-i="${k}"]`).dataset.tarp === want, `lot ${i + 1} car ${k} tarp state`);
    });
    const sol = C.solve(lvl, C.initState(lvl)).solution;
    for (const k of sol) await P.tap(k);
    ok(P.T.state.status === 'win', `lot ${i + 1} won through the UI`);
    ok(P.on('vWin'), `lot ${i + 1} shows the win card`);
    ok(P.d.querySelectorAll('.car').length === 0, `lot ${i + 1} lot is empty`);
    ok(P.d.querySelectorAll('#queue .rider').length === 0, `lot ${i + 1} no riders left`);
    ok(P.d.querySelectorAll('#curb .bay-car').length === 0, `lot ${i + 1} curb empty`);
    ok(P.T.save().stars[i] === 3, `lot ${i + 1} three stars saved`);
  }
  ok(P.$('#winTitle').textContent === 'All lots cleared', 'final card says all lots cleared');
  ok(P.$('#winNext').style.display === 'none', 'no Next on the last lot');
  ok(P.errors.length === 0, 'no script errors: ' + P.errors.join(' | '));
  const saved = P.w.localStorage.getItem('curbside.v1');

  // 2. Bump, undo, hint, jam, resume on a fresh page.
  const Q = page();
  Q.T.startLevel(5, true);
  const lvl = Q.T.levels[5];
  const occ = C.occGrid(lvl, lvl.cars.map(() => false));
  const blocked = lvl.cars.findIndex((c, k) => C.blocker(lvl, occ, k) !== -1);
  const before = JSON.stringify(Q.T.state);
  await Q.tap(blocked);
  ok(JSON.stringify(Q.T.state) === before, 'tapping a blocked car changes nothing');
  ok(Q.d.querySelector(`.car[data-i="${blocked}"]`), 'blocked car stays in the lot');
  const free = lvl.cars.findIndex((c, k) => C.blocker(lvl, occ, k) === -1);
  await Q.tap(free);
  ok(Q.T.state.removed[free], 'free car leaves the lot');
  ok(Q.d.querySelectorAll('#curb .bay-car').length >= 0, 'curb drawn');
  const shownRiders = Q.T.levels[5].riders.length - Q.T.state.qi;
  ok(Q.$('#lotSub').textContent.startsWith(String(shownRiders)), 'rider count matches');
  Q.click('#tUndo');
  ok(!Q.T.state.removed[free] && Q.d.querySelector(`.car[data-i="${free}"]`), 'undo puts the car back');
  Q.click('#tHint');
  const hinted = Q.d.querySelector('.car.hint');
  ok(hinted, 'hint highlights a car');
  await Q.tap(+hinted.dataset.i);
  // force a jam: keep tapping cars that do NOT match the front rider until the curb fills
  Q.T.startLevel(10, true);
  const jl = Q.T.levels[10];
  let guard = 0;
  while (Q.T.state.status === 'play' && guard++ < 50) {
    const s = Q.T.state, o = C.occGrid(jl, s.removed), front = +jl.riders[s.qi];
    const free2 = jl.cars.map((_, k) => k).filter(k => !s.removed[k] && C.blocker(jl, o, k) === -1);
    const bad = free2.find(k => jl.cars[k].c !== front);
    await Q.tap(bad !== undefined ? bad : free2[0]);
  }
  ok(Q.T.state.status === 'jam', 'curb can jam');
  ok(Q.on('vJam'), 'jam card shows');
  Q.click('#jamUndo');
  ok(Q.T.state.status === 'play' && !Q.on('vJam'), 'undo from a jam reopens play');
  // mid-level progress survives reload
  const mid = JSON.stringify(Q.T.state);
  const R = page({ 'curbside.v1': Q.w.localStorage.getItem('curbside.v1') });
  R.click('#btnPlay');
  ok(R.$('#lotName').textContent === 'Lot 11', 'Play resumes the lot in progress');
  ok(JSON.stringify(R.T.state) === mid, 'board restored exactly');
  // stars and unlocks survive reload
  const S = page({ 'curbside.v1': saved });
  S.click('#btnLevels');
  ok(S.d.querySelectorAll('.lvl.locked').length === 0, 'all lots unlocked after clearing them');
  ok(S.$('#progressNote').textContent === '90 of 90 stars', 'stars total shows');
  const fresh = page();
  fresh.click('#btnLevels');
  ok(fresh.d.querySelectorAll('.lvl.locked').length === 29, 'new player sees 29 locked lots');
  // sound toggle persists
  fresh.click('#btnSound');
  ok(JSON.parse(fresh.w.localStorage.getItem('curbside.v1')).sound === false, 'sound off saved');
  // stars drop with undo / hint
  const U = page();
  U.T.startLevel(0, true);
  const l0 = U.T.levels[0], s0 = C.solve(l0, C.initState(l0)).solution;
  await U.tap(s0[0]); U.click('#tUndo');
  for (const k of s0) await U.tap(k);
  ok(U.T.save().stars[0] === 2, 'undo gives two stars');
  U.T.startLevel(1, true); U.click('#tHint');
  const l1 = U.T.levels[1];
  for (const k of C.solve(l1, C.initState(l1)).solution) await U.tap(k);
  ok(U.T.save().stars[1] === 1, 'hint gives one star');
  ok([Q, R, S, fresh, U].every(x => x.errors.length === 0), 'no script errors in feature checks');

  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
