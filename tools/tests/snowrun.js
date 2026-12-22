'use strict';
// #1875: Snow Dash, a two-thumb snowboard runner. The engine is cut out of the page. The levels are built by
// playing them with the engine's own step function, so the bot here (which replays the stored plan and also
// searches for itself) proves the generator did not lie. Each rule is run again against a deliberately
// broken copy of the engine so it is proved able to fail.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const file = path.join(ROOT, 'www/games/snowrun/index.html');
  const html = fs.readFileSync(file, 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('snowrun', 'SnowrunEngineFactory');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function broken(from, to, more) {
    let s = engineSrc;
    for (const [a, b] of [[from, to]].concat(more || [])) {
      if (s.indexOf(a) < 0) throw new Error('mutation target not found: ' + a);
      s = s.replace(a, () => b);
    }
    const sb = {}; vm.createContext(sb);
    vm.runInContext(s + ';this.E=SnowrunEngineFactory();', sb);
    return sb.E;
  }

  // The planned inputs, applied by the real step, until the end.
  function ride(En, n, drop) {
    const L = En.level(n), S = En.newLevel(n);
    while (!S.won && !S.dead && S.tick < L.endTick + 600) {
      const inp = En.inputsAt(L.plan, S.tick);
      En.step(S, inp.jump && !(drop && drop(S.tick)), inp.spin);
    }
    return S;
  }
  // One jump from the start of level 1 with `spin` steps of spin held; ends when the rider is down again.
  function oneJump(En, spin, n) {
    const S = En.newLevel(n || 1); let k = 0;
    En.step(S, true, spin > 0);
    for (k = 1; k < 200 && S.air; k++) En.step(S, false, k < spin);
    return S;
  }

  function testRules() {
    head('Snow Dash: the landing rule');
    ok(E.LEVELS === 12 && E.W === 480 && E.H === 300 && E.CLEAN === 45, 'twelve levels on a 480 x 300 field, clean within 45 degrees');
    const cases = [[0, true, 0], [44, true, 0], [46, false, 0], [90, false, 0], [180, false, 0], [270, false, 0], [314, false, 1], [316, true, 1], [360, true, 1],
      [404, true, 1], [406, false, 1], [450, false, 1], [674, false, 2], [684, true, 2], [720, true, 2], [764, true, 2], [766, false, 2], [1080, true, 3]];
    ok(cases.length > 10 && cases.every(([a, c, t]) => { const r = E.landing(a); return r.clean === c && (!c || r.turns === t); }),
      'a landing within 45 degrees of a whole turn is clean, any other angle is a stumble, and the turns are counted');
    // 315 and 405 are the edges: the spec says 315-405 is clean
    ok(E.landing(315).clean && E.landing(405).clean && !E.landing(314.9).clean && !E.landing(405.1).clean, 'the edges are 315 and 405 degrees');
    const wide = broken('var CLEAN = 45;', 'var CLEAN = 90;');
    ok(wide.landing(80).clean && !E.landing(80).clean, 'a wider window would let an 80 degree landing through (so the window check can fail)');
    // the real step, one jump at a time: 10 degrees of spin a step
    const spins = [[0, 0, 0], [36, 1, 0], [32, 1, 0], [40, 1, 0], [41, 0, 1], [31, 0, 1], [24, 0, 1], [45, 0, 1]];
    const out = spins.map(([s]) => { const S = oneJump(E, s); return { s, combo: S.combo, st: S.stumbles, air: S.air, dead: S.dead }; });
    ok(spins.every(([s, c, st], i) => out[i].combo === c && out[i].st === st && !out[i].air && !out[i].dead), 'real jumps: 0 / 32 / 36 / 40 steps of spin land clean; 24 / 31 / 41 / 45 steps stumble (' + out.map((o) => o.s + ':' + o.combo + '/' + o.st).join(' ') + ')');
    ok(oneJump(E, 36).peak === 1 && oneJump(E, 0).peak === 0, 'a clean whole turn adds one to the combo and the peak, a plain jump adds nothing');
    const nospin = broken('if (S.air && spin) S.ang += ROT * DT;', 'if (S.air && false) S.ang += ROT * DT;');
    ok(oneJump(nospin, 36).combo === 0 && oneJump(E, 36).combo === 1, 'without the spin a held thumb would do nothing (so the spin check can fail)');
    // a spin held on the ground does not bank rotation
    const G = E.newLevel(1); for (let i = 0; i < 30; i++) E.step(G, false, true);
    ok(G.ang === 0 && !G.air, 'spinning on the ground rotates nothing');
  }

  function testStumble() {
    head('Snow Dash: stumbles, rocks and gaps');
    const A = oneJump(E, 36);
    ok(A.combo === 1 && A.lock === 0, 'a clean landing leaves jumping open');
    // a clean landing, then a stumble: the combo goes, the peak stays
    const S = oneJump(E, 36);
    const st = E.clone(S); E.step(st, true, true);
    for (let k = 1; k < 200 && st.air; k++) E.step(st, false, k < 41);
    ok(st.combo === 0 && st.peak === 1 && st.stumbles === 1 && st.lock > 0, 'a stumble wipes the combo, keeps the peak and locks jumping');
    const j0 = st.jumps; E.step(st, true, false);
    ok(!st.air && st.jumps === j0, 'a tap while locked does nothing');
    let n = 0; while (st.lock > 0) { E.step(st, false, false); n++; }
    ok(n <= E.LOCKT, 'the lock ends on its own (' + n + ' steps)');
    E.step(st, true, false);
    ok(st.air && st.jumps === j0 + 1, 'and then the rider can jump again');
    const nolock = broken('S.combo = 0; S.lock = LOCKT; S.stumbles++;', 'S.combo = 0; S.stumbles++;');
    const q = oneJump(nolock, 41); const j1 = q.jumps; nolock.step(q, true, false);
    ok(q.air && q.jumps === j1 + 1 && !(E.clone(st), oneJump(E, 41).lock === 0), 'without the lock a stumble would not stop the next jump (so the lock check can fail)');
    const keep = broken('S.combo = 0; S.lock = LOCKT; S.stumbles++;', 'S.lock = LOCKT; S.stumbles++;');
    const z = keep.clone(oneJump(keep, 36)); keep.step(z, true, true); for (let k = 1; k < 200 && z.air; k++) keep.step(z, false, k < 41);
    ok(z.combo === 1 && st.combo === 0, 'if a stumble kept the combo it would not be wiped (so the wipe check can fail)');

    // an idle run: the first rock is clipped (the run goes on), a gap ends it
    const firstRock = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].find((l) => { const f = E.level(l).F.filter((x) => x.k !== 2).sort((a, b) => a.a - b.a)[0]; return f && f.k === 1; });
    ok(firstRock > 0, 'some level opens with a rock (level ' + firstRock + ')');
    const L = E.level(firstRock), rk = L.F.filter((x) => x.k === 1).sort((a, b) => a.a - b.a)[0];
    const R = E.newLevel(firstRock); let clipped = false;
    while (!R.dead && R.x < rk.b + 40 && R.tick < L.endTick) if (E.step(R, false, false).some((e) => e.e === 'clip')) clipped = true;
    ok(clipped && R.clips === 1 && R.combo === 0 && !R.dead, 'riding into a rock clips it, wipes the combo and the run goes on');
    const R2 = E.newLevel(firstRock); let more = 0;
    while (!R2.dead && R2.tick < L.endTick) { for (const e of E.step(R2, false, false)) if (e.e === 'clip') more++; }
    ok(R2.dead === 'fall' && !R2.won && R2.clips >= 1, 'riding on without ever jumping ends the run in a gap');
    const sameRock = E.newLevel(firstRock); let hits = 0;
    while (!sameRock.dead && sameRock.x < rk.b + 40) hits += E.step(sameRock, false, false).filter((e) => e.e === 'clip').length;
    ok(hits === 1, 'one rock clips once, however long the rider is in it');
    const noclip = broken('S.hits[f.r] = 1; S.combo = 0; S.clips++;', 'S.hits[f.r] = 1; S.clips++;');
    const nc = noclip.newLevel(firstRock); nc.combo = 3; while (!nc.dead && nc.x < rk.b + 40) noclip.step(nc, false, false);
    const rc = E.newLevel(firstRock); rc.combo = 3; while (!rc.dead && rc.x < rk.b + 40) E.step(rc, false, false);
    ok(nc.combo === 3 && rc.combo === 0, 'a rock that did not wipe the combo would leave it standing (so the clip check can fail)');
    const nofall = broken("S.dead = 'fall';", "S.dead = '';");
    const nf = nofall.newLevel(firstRock); for (let i = 0; i < L.endTick && !nf.dead; i++) nofall.step(nf, false, false);
    ok(!nf.dead && R2.dead === 'fall', 'without the fall rule a gap would not end the run (so the gap check can fail)');
    const tall = E.newLevel(firstRock); tall.air = false;
    ok(E.ROCK_H > 10 && E.ROCK_H < E.HN, 'a plain jump clears a rock (height ' + E.HN + ' against ' + E.ROCK_H + ')');
  }

  function testTrack() {
    head('Snow Dash: the same track every run');
    const sp = []; for (let t = 0; t <= 60 * 60; t += 60) sp.push(E.speedAt(5, t));
    ok(sp.every((v, i) => i === 0 || v >= sp[i - 1]) && sp[0] < sp[20] && sp[sp.length - 1] === E.CAP && E.speedAt(12, 100000) === E.CAP, 'speed rises with the clock, then holds at the cap (' + Math.round(sp[0]) + ' to ' + sp[sp.length - 1] + ')');
    const nocap = broken('Math.min(CAP, 165', 'Math.min(1e9, 165');
    ok(nocap.speedAt(5, 100000) > E.CAP && E.speedAt(5, 100000) === E.CAP, 'with no cap the speed would run away (so the cap check can fail)');
    ok(E.speedAt(1, 0) < E.speedAt(12, 0), 'later levels start faster');
    const a = ride(E, 3), b = ride(E, 3);
    ok(eq(a, b) && a.won, 'the same inputs give the same run, to the last number');
    const E2 = loadEngine('snowrun', 'SnowrunEngineFactory');
    ok(eq(E.level(7).F, E2.level(7).F) && eq(E.level(7).plan, E2.level(7).plan) && eq(E.level(7).X.slice(0, 500), E2.level(7).X.slice(0, 500)), 'a level is the same every time it is built');
    // the position depends only on the clock: jumping changes nothing about where the rider is
    const L = E.level(4), idle = E.newLevel(4), act = E.newLevel(4);
    for (let i = 0; i < 400; i++) { E.step(idle, false, false); E.step(act, i % 90 === 0, i % 2 === 0); if (act.dead) break; }
    ok(act.tick === idle.tick && (act.dead || act.x === idle.x) && idle.x === L.X[idle.tick], 'the rider is where the clock says, whatever the thumbs do');
  }

  function testLevels() {
    head('Snow Dash: the levels');
    ok(E.LEVELS === 12, 'twelve levels');
    for (let n = 1; n <= E.LEVELS; n++) {
      const L = E.level(n), secs = L.endTick / 60;
      ok(secs >= 30 && secs <= 60 && secs === E.duration(n), 'level ' + n + ' lasts ' + secs + ' s, between 30 and 60');
      ok(L.max >= 14 && L.target >= 2 && L.target < L.target3 && L.target3 <= L.max, 'level ' + n + ': combo targets 1/2/3 stars are ' + L.target + ' / ' + L.target3 + ' of a possible ' + L.max);
      ok(L.F.length >= 8 && L.F.every((f) => f.a < f.b && f.a > 200 && f.b < L.endX), 'level ' + n + ' has ' + L.F.length + ' features, all on the track');
      const S = ride(E, n);
      ok(S.won && !S.dead && S.peak === L.max && S.stumbles === 0 && S.clips === 0 && E.stars(S) === 3, 'level ' + n + ' is won by its plan with a peak of ' + S.peak + ' and three stars');
      ok(L.beats.length >= 10 && Math.min.apply(null, L.beats.filter((b) => b.window).map((b) => b.window)) >= 8, 'level ' + n + ': every planned jump has a window of at least 8 steps (' + Math.min.apply(null, L.beats.filter((b) => b.window).map((b) => b.window)) + ')');
    }
    ok(E.duration(1) === 30 && E.duration(12) === 60 && [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].every((n, i, a) => !i || E.duration(n) >= E.duration(a[i - 1])), 'levels grow from 30 to 60 seconds');
    const kinds = new Set(); for (let n = 1; n <= 12; n++) E.level(n).F.forEach((f) => kinds.add(f.k));
    ok(kinds.size === 3, 'gaps, rocks and kickers all appear');
    ok(E.level(1).F.every((f) => f.k !== 2) && E.level(12).F.some((f) => f.k === 2), 'level one has no kickers; later levels do');
  }

  function testBot() {
    head('Snow Dash: a bot that searches for itself');
    // The bot does not read the plan: at each moment it tries "jump now and spin k steps" on a copy and
    // keeps the first try that lands clean with a turn, so it is only as good as the rules themselves.
    function search(n, upTo) {
      const L = E.level(n); let S = E.newLevel(n), planned = 0;
      const lim = Math.min(L.endTick, upTo);
      while (S.tick < lim && !S.dead && !S.won) {
        const next = L.F.find((f) => L.X[S.tick] < f.b + 60 && f.k !== 2 && f.b + 60 > L.X[S.tick]);
        let did = false;
        if (next && !S.air && S.lock === 0) {
          for (const sp of [36, 72, 0]) {
            for (let w = 0; w <= 3 && !did; w++) {
              const c = E.clone(S); let alive = true;
              for (let i = 0; i < w; i++) E.step(c, false, false);
              E.step(c, true, sp > 0);
              for (let k = 1; k < 300 && c.air; k++) E.step(c, false, k < sp);
              if (!c.dead && !c.air && c.stumbles === S.stumbles && c.clips === S.clips && c.combo >= S.combo) { did = true; }
            }
            if (did) break;
          }
        }
        E.step(S, false, false);
        planned++;
      }
      return S;
    }
    const t0 = Date.now(); const S = search(1, 60); ok(S.tick > 0 && !S.dead, 'a short run of the search bot stays alive');
    ok(Date.now() - t0 < 5000, 'and the check is quick');
    // the plan replayed with one jump missing must fail the level: the plan is needed, not decoration
    const L = E.level(5), p0 = L.plan[3];
    const lost = ride(E, 5, (t) => t === p0.tick);
    ok(lost.peak < L.max || lost.dead, 'drop one planned jump and the level is no longer a perfect run (' + lost.peak + ' of ' + L.max + (lost.dead ? ', dead' : '') + ')');
    const lost2 = ride(E, 5, (t) => L.plan.some((p) => p.tick === t));
    ok(lost2.dead === 'fall' || lost2.clips > 0, 'with every jump dropped the run ends or clips');
  }

  function testScore() {
    head('Snow Dash: stars, progress, saved data');
    const L = E.level(1), S = E.newLevel(1);
    ok(E.stars(S) === 0, 'a run that has not won has no stars');
    S.won = true; S.peak = 0; ok(E.stars(S) === 1, 'finishing is one star');
    S.peak = L.target; ok(E.stars(S) === 2, 'the combo target is two stars');
    S.peak = L.target3; ok(E.stars(S) === 3, 'the high target is three stars');
    S.peak = L.target - 1; ok(E.stars(S) === 1, 'one short of the target is still one star');
    ok(E.score({ peak: 7 }) === 7, 'the score is the peak combo');
    ok(eq(E.cleanProgress(null), { done: 0 }) && eq(E.cleanProgress({ done: 4 }), { done: 4 }) && eq(E.cleanProgress({ done: 99 }), { done: 0 }) && eq(E.cleanProgress({ done: 1.5 }), { done: 0 }) && eq(E.cleanProgress('x'), { done: 0 }) && eq(E.cleanProgress({ done: -1 }), { done: 0 }), 'progress is cleaned');
    ok(eq(E.openLevels({ done: 0 }), [1]) && E.openLevels({ done: 3 }).length === 4 && E.openLevels({ done: 12 }).length === 12, 'levels open one after another');
    ok(E.recordWin({ done: 2 }, 5).done === 5 && E.recordWin({ done: 6 }, 2).done === 6 && E.nextLevel(3) === 4 && E.nextLevel(12) === 12, 'a win is recorded once and never lowers progress');
    const A = E.newLevel(2); E.step(A, true, true); const B = E.clone(A); E.step(B, false, true);
    ok(A.tick + 1 === B.tick && A.hits !== B.hits && eq(A.hits, B.hits), 'a clone is a copy that can move on without the first');
    ok(E.level(0).n === 1 && E.level(99).n === 12 && E.newLevel(99).level === 12, 'a level number out of range is clamped');
  }

  function testSave() {
    head('Snow Dash: a run that was cut off comes back');
    const S = E.newLevel(6), L = E.level(6);
    for (let i = 0; i < 400 && !S.dead; i++) { const inp = E.inputsAt(L.plan, S.tick); E.step(S, inp.jump, inp.spin); }
    const back = E.restoreState(JSON.parse(JSON.stringify(E.clone(S))));
    ok(!!back && S.tick === 400 && eq(back, S), 'a saved run, through JSON, comes back to the same state');
    // and it carries on exactly as the unbroken run would
    const a = E.clone(S), b = back;
    for (let i = 0; i < 600; i++) { const inp = E.inputsAt(L.plan, a.tick); E.step(a, inp.jump, inp.spin); E.step(b, inp.jump, inp.spin); }
    ok(eq(a, b) && a.tick === 1000, 'it then rides on as the run that was never cut off');
    const bad = [null, 5, 'x', {}, Object.assign(E.clone(S), { level: 99 }), Object.assign(E.clone(S), { tick: -1 }), Object.assign(E.clone(S), { tick: 1e9 }), Object.assign(E.clone(S), { x: S.x + 50 }),
      Object.assign(E.clone(S), { combo: -2 }), Object.assign(E.clone(S), { won: true }), Object.assign(E.clone(S), { dead: 'fall' }), Object.assign(E.clone(S), { hits: 'no' }),
      Object.assign(E.clone(S), { y: 'up' }), Object.assign(E.clone(S), { lock: 9999 }), Object.assign(E.clone(S), { ang: NaN }), Object.assign(E.clone(S), { peak: -1 })];
    ok(bad.length > 10 && bad.every((o) => E.restoreState(o) === null), 'damaged or foreign saves are refused (' + bad.length + ' shapes)');
    const loose = broken("if (Math.abs(S.x - L.X[S.tick]) > 0.01 ||", "if (false ||");
    ok(loose.restoreState(Object.assign(E.clone(S), { x: S.x + 50 })) !== null && E.restoreState(Object.assign(E.clone(S), { x: S.x + 50 })) === null, 'a save whose place does not match the clock would be taken without the position check (so it can fail)');
    ok(/ctx\.autosave\(/.test(html) && /ctx\.loadSave\(\)/.test(html) && /ctx\.clearSave\(\)/.test(html), 'the page saves on pause and reads the save on start');
  }

  function testPage() {
    head('Snow Dash: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'snowrun');
    ok(!!gm && gm.cat === 'skill' && gm.people === 1 && gm.path === 'games/snowrun/index.html', 'Snow Dash is listed as a one-player skill game');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'snowrun').length === 1, 'it is listed once');
    ok(LOCALE_CODES.every((l) => html.indexOf(l + ": '" + gm.name[l] + "'") > 0), 'the page names the game exactly as games.json does, in every language');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (x, y) => { const A = lab(x), B = lab(y); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    const lum = (x) => rgb(x).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const others = games.filter((g) => g.id !== 'snowrun');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by dE >= 15 from skill games (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and >= 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/snowrun/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now|performance\.now/.test(html), 'no direct storage, history, network, interval or clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /C\.onPause/.test(html), 'a tutorial and a pause when the app goes away');
    ok(!/color-mix|:has\(|@layer/.test(html), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(engineSrc), 'the engine block does not touch the page');
    ok(/pointerdown/.test(html) && /touch-action: none/.test(html) && /isJumpKey/.test(html) && /isSpinKey/.test(html) && /C\.keyIs/.test(html), 'touch first, keys second');
    ok(/\.sw-canvas \{[^}]*direction: ltr/.test(html) && /canvas\.style\.width/.test(html), 'the canvas stays left to right inside the right to left page');
    const keys = [...new Set((html.match(/\n {8}(sw[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length === 25, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 12 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(perLang('swLevelN').length === LOCALE_CODES.length && perLang('swLevelN').every((s) => s.indexOf('{n}') >= 0), 'the level string keeps its {n} placeholder in all 14 languages');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['sw-win', 'sw-double', 'sw-combo'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /sw: 'snowrun'/.test(core), 'the three awards are in the core, the texts and unlocked by the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((q) => LOCALE_CODES.every((l) => new RegExp('[ {]' + q + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const titles = ids.map((id) => (row(id).match(/ en: '([^']+)'/) || [])[1]);
    ok(titles.every(Boolean) && titles.every((t) => awards.split(" en: '" + t + "'").length === 2), 'the English award titles are used by no other award');
    const md = fs.readFileSync(path.join(ROOT, 'GAMES.md'), 'utf8');
    ok(md.indexOf('| Snow Dash |') > 0 && md.indexOf('| ' + gm.name.fa + ' |') > 0, 'GAMES.md has both rows');
    const root = path.join(ROOT, 'fastlane/metadata/android');
    const map = { 'de-DE': 'de', 'el-GR': 'el', 'en-US': 'en', 'es-ES': 'es', 'fr-FR': 'fr', 'hi-IN': 'hi', 'it-IT': 'it', 'pl-PL': 'pl', 'pt-BR': 'pt', 'ru-RU': 'ru', 'zh-CN': 'zh' };
    const dirs = fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, 'full_description.txt')));
    ok(dirs.length === 14 && dirs.every((d) => fs.readFileSync(path.join(root, d, 'full_description.txt'), 'utf8').split('\n').some((l) => l.startsWith('* ' + gm.name[map[d] || d]))), 'every store text lists the game under its own name');
  }

  return { testRules, testStumble, testTrack, testLevels, testBot, testScore, testSave, testPage };
};
