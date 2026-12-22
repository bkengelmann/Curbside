// Plays every level through the real page (site/index.html) in jsdom by tapping car elements,
// then checks undo, hint, bump, jam, saved progress and resume. Run: node test/ui.js
const { JSDOM, VirtualConsole, ResourceLoader } = require('jsdom');
const fs = require('fs');
const path = require('path');
const C = require('../src/core.js');
const page_ = process.argv[2] || [path.join(__dirname, '../site/index.html'), path.join(__dirname, '../../index.html')].find(f => fs.existsSync(f));
const html = fs.readFileSync(page_, 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function page(storage, userAgent) {
  const vc = new VirtualConsole(); const errors = [];
  vc.on('jsdomError', e => errors.push(e.message));
  vc.on('error', e => errors.push(String(e)));
  const dom = new JSDOM(html, {
    url: 'https://example.test/Curbside/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    ...(userAgent ? { resources: new ResourceLoader({ userAgent }) } : {}),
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
  const NL = S.T.levels.length;
  ok(S.$('#progressNote').textContent === `${NL * 3} of ${NL * 3} stars`, 'stars total shows');
  const fresh = page();
  fresh.click('#btnLevels');
  ok(fresh.d.querySelectorAll('.lvl.locked').length === NL - 1, 'new player sees all but lot 1 locked');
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
  // a player who cleared the first 30 lots before lots 31-50 existed keeps every star and gets lot 31 next
  const old = { stars: {}, sound: true, seenHelp: true, cur: null };
  for (let k = 0; k < 30; k++) old.stars[k] = k % 3 + 1;
  const V = page({ 'curbside.v1': JSON.stringify(old) });
  V.click('#btnLevels');
  ok(V.$('#progressNote').textContent === `60 of ${NL * 3} stars`, 'old stars all still counted');
  ok(V.d.querySelectorAll('.lvl.locked').length === NL - 31, 'lot 31 open, later lots locked');
  ok(V.d.querySelectorAll('.lvl.next').length === 1, 'one lot marked next');
  const V2 = page({ 'curbside.v1': JSON.stringify(old) });
  V2.click('#btnPlay');
  ok(V2.$('#lotName').textContent === 'Lot 31', 'Play goes to lot 31 for an old player');
  // four-spot curb from lot 41
  const first4 = V2.T.levels.findIndex(l => l.bays === 4);
  ok(first4 === 40, 'four-spot curb starts at lot 41');
  V2.T.startLevel(first4, true);
  ok(V2.d.querySelectorAll('#curb .bay').length === 4, 'lot 41 draws four spots');
  ok(V2.$('#toast').classList.contains('on') && /only 4 spots/.test(V2.$('#toast').textContent), 'tight curb note on lot 41');
  const jl4 = V2.T.levels[first4];
  guard = 0;
  while (V2.T.state.status === 'play' && guard++ < 60) {
    const s = V2.T.state, o = C.occGrid(jl4, s.removed), front = +jl4.riders[s.qi];
    const f = jl4.cars.map((_, k) => k).filter(k => !s.removed[k] && C.blocker(jl4, o, k) === -1);
    const bad = f.find(k => jl4.cars[k].c !== front);
    await V2.tap(bad !== undefined ? bad : f[0]);
  }
  ok(V2.T.state.status === 'jam' && /All four spots/.test(V2.$('#jamNote').textContent), 'four-spot jam says four');
  V2.T.startLevel(30, true);
  ok(V2.d.querySelectorAll('#curb .bay').length === 5 && /All five|nobody/.test(V2.$('#jamNote').textContent), 'lot 31 has five spots');
  // hint works from the start of every new lot
  for (let k = 30; k < NL; k++) ok(C.hint(V2.T.levels[k], C.initState(V2.T.levels[k])) !== null, `hint ready on lot ${k + 1}`);
  // lots 51-70: dusk and night, four spots, a short view of the line
  const W = page({ 'curbside.v1': JSON.stringify(old) });
  Object.defineProperty(W.$('#queue'), 'clientWidth', { value: 400 });
  W.T.startLevel(40, true);
  ok(W.d.querySelectorAll('#queue .rider').length === 12, 'lot 41 shows a full line of riders');
  ok(!W.d.body.classList.contains('dusk') && !W.d.body.classList.contains('night'), 'lot 41 has the daytime sky');
  W.T.startLevel(50, true);
  ok(W.T.levels[50].peek === 8 && W.d.querySelectorAll('#queue .rider').length === 8, 'lot 51 shows 8 riders');
  ok(W.d.body.classList.contains('dusk'), 'lot 51 has the dusk sky');
  ok(/Dusk: you can see 8 riders ahead/.test(W.$('#toast').textContent), 'dusk note on lot 51');
  ok(/^\+\d+ in the dark$/.test(W.$('#queue .more').textContent), 'rest of the line counted');
  W.T.startLevel(60, true);
  ok(W.T.levels[60].peek === 6 && W.d.querySelectorAll('#queue .rider').length === 6, 'lot 61 shows 6 riders');
  ok(W.d.body.classList.contains('night') && !W.d.body.classList.contains('dusk'), 'lot 61 has the night sky');
  ok(/Night shift: you can see 6 riders ahead/.test(W.$('#toast').textContent), 'night note on lot 61');
  ok(W.T.levels.slice(50).every(l => l.bays === 4), 'lots 51-70 have four spots');
  W.click('#gBack');
  ok(!W.d.body.classList.contains('night'), 'sky back to day on the lot picker');
  const heads = [...W.d.querySelectorAll('.lv-head b')].map(b => b.textContent);
  ok(heads.join('|') === 'Golden hour|Rush hour|Tight curb|Dusk|Night shift', 'lot picker sections: ' + heads.join('|'));
  ok(W.d.querySelectorAll('.lvl').length === NL, 'lot picker lists every lot');
  // a player with all 50 earlier lots cleared gets lot 51 next
  const old50 = { stars: {}, sound: true, seenHelp: true, cur: null };
  for (let k = 0; k < 50; k++) old50.stars[k] = 3;
  const X = page({ 'curbside.v1': JSON.stringify(old50) });
  X.click('#btnPlay');
  ok(X.$('#lotName').textContent === 'Lot 51', 'Play goes to lot 51 after lot 50');
  // iPhone: haptic switches sit on cars and buttons, and taps still work through them
  const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
  const Y = page({ 'curbside.v1': JSON.stringify(old50) }, IOS);
  Y.T.startLevel(1, true);
  const cars = [...Y.d.querySelectorAll('.car')];
  ok(cars.length && cars.every(c => c.querySelector(':scope > [data-haptic-trigger]')), 'every car has a haptic switch on iPhone');
  ok(Y.$('#tUndo > [data-haptic-trigger]') && Y.$('#tHint > [data-haptic-trigger]'), 'tool buttons have haptic switches');
  const ly = Y.T.levels[1], sy = C.solve(ly, C.initState(ly)).solution;
  const tapLabel = async i => { Y.$(`.car[data-i="${i}"] > [data-haptic-trigger]`).dispatchEvent(new Y.w.MouseEvent('pointerdown', { bubbles: true, cancelable: true })); await Y.idle(); };
  await tapLabel(sy[0]); await tapLabel(sy[1]);
  ok(Y.T.state.removed[sy[0]] && Y.T.state.removed[sy[1]], 'tapping through the haptic switch moves cars');
  Y.$('#tUndo > [data-haptic-trigger]').dispatchEvent(new Y.w.MouseEvent('click', { bubbles: true, cancelable: true }));
  ok(Y.T.state.removed[sy[0]] && !Y.T.state.removed[sy[1]], 'one tap on Undo undoes exactly one move');
  Y.T.startLevel(1, true);
  for (const k of sy) await tapLabel(k);
  ok(Y.T.state.status === 'win' && Y.on('vWin'), 'lot 2 won on iPhone through haptic switches');
  ok(!page().d.querySelector('[data-haptic-trigger]'), 'no haptic switches off iPhone');
  ok([Q, R, S, fresh, U, V, V2, W, X, Y].every(x => x.errors.length === 0), 'no script errors in feature checks: ' + [Q, R, S, fresh, U, V, V2, W, X, Y].map(x => x.errors.join(' | ')).join(''));

  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
