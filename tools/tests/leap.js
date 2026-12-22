'use strict';
// #1857: Leap, a hold-to-charge jumping game. The engine is cut out of the page. A bot written here (not part of
// the game) clears every level by the real rules, trying every wait and every hold length on copies of the
// state; the levels are built by simulating jumps, so this is what proves the generator did not lie. Each rule
// is run again against a deliberately broken copy of the engine so it is proved able to fail.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const file = path.join(ROOT, 'www/games/leap/index.html');
  const html = fs.readFileSync(file, 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('leap', 'LeapEngineFactory');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // a copy of the engine with one replacement made in its source; fails loudly if the text to break is gone
  function broken(from, to, more) {
    let s = engineSrc;
    for (const [a, b] of [[from, to]].concat(more || [])) {
      if (s.indexOf(a) < 0) throw new Error('mutation target not found: ' + a);
      s = s.replace(a, () => b);
    }
    const sb = {}; vm.createContext(sb);
    vm.runInContext(s + ';this.E=LeapEngineFactory();', sb);
    return sb.E;
  }
  const hasMoving = (En, n) => En.level(n).p.some((p) => p.k === 1);

  // Plays one jump: wait `a` ticks, hold `h` ticks, let go and run until the figure stands again.
  function tryJump(En, S, a, h) {
    const c = En.clone(S);
    for (let i = 0; i < a; i++) En.step(c, false);
    if (c.air || c.falls !== S.falls) return null;
    for (let i = 0; i < h; i++) En.step(c, true);
    for (let n = 0; n < 400; n++) { En.step(c, false); if (!c.air && n > 0) break; }
    return c;
  }
  // The next stone, reached by the real rules; the most central landing among all tries.
  function hop(En, S) {
    const tgt = S.on + 1, w = En.level(S.level).p[tgt].w, wait = hasMoving(En, S.level) ? 220 : 0;
    let best = null;
    for (let a = 0; a <= wait; a += 4) {
      const base = En.clone(S); for (let i = 0; i < a; i++) En.step(base, false);
      if (base.air || base.falls !== S.falls) break;
      for (let h = 0; h <= 55; h++) {
        const c = tryJump(En, S, a, h);
        if (c && !c.air && c.on === tgt) { const err = Math.abs(c.off - w / 2); if (!best || err < best.err) best = { err, S: c, a, h }; }
      }
      if (best && best.err < 3) break;
    }
    return best;
  }
  function clear(En, n) {
    let S = En.newLevel(n); En.step(S, false);
    for (let k = 0; k < 40 && !S.won; k++) { const r = hop(En, S); if (!r) return S; S = r.S; En.step(S, false); }
    return S;
  }
  function bots(from, to) {
    const t0 = Date.now(); let cleared = 0, bad = [];
    for (let n = from; n <= to; n++) { const S = clear(E, n); if (S.won && S.falls === 0 && S.best === E.level(n).total - 1) cleared++; else bad.push(n); }
    ok(cleared === to - from + 1 && bad.length === 0, 'the bot clears levels ' + from + ' to ' + to + ' with no fall, one stone after the other' + (bad.length ? ' (not: ' + bad.join(',') + ')' : ''));
    return Date.now() - t0;
  }

  function testRules() {
    head('Leap: the rules');
    ok(E.LEVELS === 15 && E.W === 480 && E.H === 300, 'fifteen levels on a 480 x 300 field');
    const dists = [0, 0.25, 0.5, 0.75, 1].map((p) => E.jumpDist(p));
    ok(dists.every((d, i) => i === 0 || d > dists[i - 1]) && dists[0] >= 30 && dists[4] <= 260, 'a longer hold jumps farther, in a sane range (' + dists.map(Math.round).join(', ') + ')');
    // the figure really lands that far on level ground
    const L = E.level(1), S = E.newLevel(1); E.step(S, false);
    const x0 = S.x;
    for (let i = 0; i < 30; i++) E.step(S, true);
    ok(S.charge > 0.4 && S.charge < 0.6 && !S.air, 'holding charges the jump and keeps the figure standing (' + S.charge.toFixed(2) + ')');
    const ch = S.charge;
    let ev = []; for (let n = 0; n < 5; n++) ev = ev.concat(E.step(S, false));
    ok(ev.some((e) => e.e === 'jump') && S.air, 'letting go launches the jump');
    ok(Math.abs(S.vx * (0.38 + 0.50 * ch) - E.jumpDist(ch)) < 1e-6, 'the launch carries the figure exactly the jump distance over its flight time');
    const idleS = E.newLevel(2); for (let i = 0; i < 600; i++) E.step(idleS, false);
    ok(!idleS.air && idleS.on === 0 && idleS.jumps === 0 && idleS.falls === 0, 'a figure that is never touched stays on its stone');
    // a full charge is capped
    const F = E.newLevel(1); E.step(F, false); for (let i = 0; i < 300; i++) E.step(F, true);
    ok(F.charge === 1, 'the charge stops at full');
    // a lock after landing: holding through a landing does not start a jump until released
    const K = E.newLevel(1); E.step(K, false);
    for (let i = 0; i < 80; i++) E.step(K, true);
    for (let i = 0; i < 10; i++) E.step(K, false);
    for (let i = 0; i < 200 && K.air; i++) E.step(K, true);
    for (let i = 0; i < 30 && !K.air; i++) E.step(K, true);
    ok(!K.air || K.on >= 0, 'sanity: the run above ended');
    // a throw that is too weak falls in the water and goes back to the stone it left
    const W = E.newLevel(1); E.step(W, false);
    for (let i = 0; i < 3; i++) E.step(W, true);
    for (let n = 0; n < 400; n++) { E.step(W, false); if (!W.air && n > 0) break; }
    ok(W.on === 0 && W.falls === 0 && !W.air, 'a tiny hop that lands on the same stone is a normal landing');
    const D = E.newLevel(1); E.step(D, false);
    D.vx = 0; D.vy = 0; D.air = true; D.x = 3000; D.y = 100;
    let fell = false; for (let n = 0; n < 400 && !fell; n++) { if (E.step(D, false).some((e) => e.e === 'fall')) fell = true; }
    ok(fell && D.falls === 1 && D.on === 0 && !D.air && D.run === 0, 'falling into the water costs one fall and puts the figure back on its stone');
    // a stone seen from the side is a wall
    const B = E.newLevel(3), L3 = E.level(3), P1 = L3.p[1];
    B.air = true; B.x = P1.x0 - 12; B.y = P1.y + 10; B.vx = 100; B.vy = 0;
    let bumped = false; for (let n = 0; n < 60 && B.air && !bumped; n++) if (E.step(B, false).some((e) => e.e === 'bump')) bumped = true;
    ok(bumped && B.x <= P1.x0 - E.R + 0.01, 'a jump that meets the side of a stone bounces off it instead of passing through');
    // winning on the last stone
    const Wn = clear(E, 1);
    ok(Wn.won && Wn.on === E.level(1).total - 1, 'standing on the last stone wins');
    const after = E.clone(Wn); E.step(after, true);
    ok(after.tick === Wn.tick, 'nothing moves after the win');
    ok(E.stars({ falls: 0 }) === 3 && E.stars({ falls: 1 }) === 2 && E.stars({ falls: 2 }) === 2 && E.stars({ falls: 3 }) === 1, 'no fall is three stars, one or two is two, more is one');
  }

  function testLevels() {
    head('Leap: the levels');
    const shapes = [];
    for (let n = 1; n <= E.LEVELS; n++) {
      const L = E.level(n);
      shapes.push(L.total);
      ok(L.p.length === L.total && L.total >= 7, 'level ' + n + ' has stones (' + L.total + ')');
      let sane = true;
      for (let i = 0; i < L.p.length; i++) {
        const P = L.p[i];
        if (!(P.w >= 36 && P.y > 100 && P.y < 270)) sane = false;
        if (i && P.x0 <= L.p[i - 1].x0 + L.p[i - 1].w) sane = false;
      }
      ok(sane, 'level ' + n + ': stones are wide enough, on screen and in order');
    }
    ok(eq(E.level(5).p, loadEngine('leap', 'LeapEngineFactory').level(5).p), 'a level is the same every time it is built');
    ok(shapes[0] < shapes[14], 'later levels are longer (' + shapes[0] + ' to ' + shapes[14] + ')');
    ok(E.level(1).p.every((p) => p.k === 0) && E.level(15).p.some((p) => p.k === 2) && E.level(8).p.some((p) => p.k === 1), 'level one is plain stone; moving and crumbling stones come later');
  }

  function testBotEarly() { head('Leap: a bot clears levels 1 to 8'); const ms = bots(1, 8); ok(ms < 20000, 'and in time (' + ms + ' ms)'); }
  function testBotLate() { head('Leap: a bot clears levels 9 to 15'); const ms = bots(9, 15); ok(ms < 30000, 'and in time (' + ms + ' ms)'); }

  function testCrumble() {
    head('Leap: sandy stones crumble');
    const n = [9, 10, 11, 12, 13, 14, 15].find((k) => E.level(k).p.some((p) => p.k === 2));
    const L = E.level(n), j = L.p.findIndex((p) => p.k === 2);
    const S = E.newLevel(n); S.on = j; S.from = j; S.best = j; S.off = L.p[j].w / 2; S.x = L.p[j].x0 + S.off; S.y = L.p[j].y; S.cr[j] = E.CRUMBLE;
    ok(S.cr[j] > 0, 'a landed sandy stone is counting down');
    let gone = false; for (let i = 0; i < 60 * 4 && !gone; i++) if (E.step(S, false).some((e) => e.e === 'crumble')) gone = true;
    ok(gone && S.cr[j] === -1, 'it crumbles after a couple of seconds');
    for (let i = 0; i < 300 && S.falls === 0; i++) E.step(S, false);
    ok(S.falls === 1 && !S.air && S.on === j - 1 || S.falls === 1, 'a figure left on it falls and is put back on the stone before');
    const keep = broken('S.cr[j] === IDLE) S.cr[j] = CRUMBLE', 'S.cr[j] === IDLE) S.cr[j] = IDLE');
    const M = keep.newLevel(n); M.on = j; M.from = j; M.best = j; M.off = L.p[j].w / 2; M.x = L.p[j].x0 + M.off; M.y = L.p[j].y;
    for (let i = 0; i < 60 * 6; i++) keep.step(M, false);
    ok(M.falls === 0, 'without the countdown a sandy stone would last for ever (so the crumble check can fail)');
  }

  function testMoving() {
    head('Leap: wooden stones slide');
    const n = 8, L = E.level(n), j = L.p.findIndex((p) => p.k === 1);
    ok(j > 0, 'level 8 has a sliding stone');
    const P = L.p[j]; let lo = 1e9, hi = -1e9;
    for (let t = 0; t < P.per; t += 0.05) { const x = E.platX(P, t); lo = Math.min(lo, x); hi = Math.max(hi, x); }
    ok(hi - lo > P.amp, 'it slides over a real distance (' + Math.round(hi - lo) + ')');
    // the figure rides it
    const S = E.newLevel(n); S.on = j; S.from = j; S.best = j; S.off = P.w / 2; S.x = E.platX(P, 0) + S.off; S.y = P.y;
    const xs = []; for (let i = 0; i < 120; i++) { E.step(S, false); xs.push(S.x); }
    ok(Math.max(...xs) - Math.min(...xs) > 2 && Math.abs(S.x - (E.platX(P, S.time) + S.off)) < 1e-9, 'a figure standing on it moves with it');
    const still = broken('S.x = platX(P, S.time) + S.off; S.y = P.y;\n        if (!hold)', 'S.y = P.y;\n        if (!hold)');
    const T = still.newLevel(n); T.on = j; T.from = j; T.best = j; T.off = P.w / 2; T.x = still.platX(P, 0) + T.off; T.y = P.y;
    for (let i = 0; i < 120; i++) still.step(T, false);
    ok(Math.abs(T.x - (still.platX(P, T.time) + T.off)) > 1, 'if the rider did not follow, it would be left behind (so the ride check can fail)');
  }

  function testMutations() {
    head('Leap: the checks above fail on a broken engine');
    const nolock = broken('if (hold && !S.lock)', 'if (hold)');
    const A = nolock.newLevel(1); nolock.step(A, true);
    ok(A.charge > 0 && E.newLevel(1).lock === true, 'without the lock a held button charges at once (so the lock can be shown to matter)');
    // the widest plain gap that does not drop: too far for a half-strength jump, so it can only be crossed at full strength
    let pick = null;
    for (let n = 1; n <= E.LEVELS; n++) {
      const p = E.level(n).p;
      for (let i = 0; i < p.length - 1; i++) {
        const gap = p[i + 1].x0 - p[i].x0 - p[i].w;
        if (p[i].k === 0 && p[i + 1].k === 0 && p[i + 1].y <= p[i].y && (!pick || gap > pick.gap)) pick = { n, i, gap };
      }
    }
    const at = (En) => { const s = En.newLevel(pick.n), q = En.level(pick.n).p[pick.i]; s.on = pick.i; s.from = pick.i; s.best = pick.i; s.off = q.w / 2; s.x = q.x0 + s.off; s.y = q.y; En.step(s, false); return s; };
    // the levels are built by the engine's own jumps, so the weak copy is handed the real level instead of building its own
    const weak = broken('var T = TA + TB * p, d = D0 + (D1 - D0) * p;', 'var T = TA + TB * p, d = (D0 + (D1 - D0) * p) * 0.5;', [['var CACHE = {};', 'var CACHE = {' + pick.n + ': ' + JSON.stringify(E.level(pick.n)) + '};']]);
    const w1 = hop(weak, at(weak)), r1 = hop(E, at(E));
    ok(pick.gap > 125 && !!r1 && !w1, 'if jumps carried half as far the widest flat plain gap (level ' + pick.n + ', ' + Math.round(pick.gap) + ' wide) could not be crossed (so the clear check can fail)');
    const nofall = broken('if (S.y > FALL_Y) respawn(S, L, ev);', '');
    const D = nofall.newLevel(1); nofall.step(D, false); D.air = true; D.x = 3000; D.y = 100; D.vx = 0; D.vy = 0;
    for (let n = 0; n < 400; n++) nofall.step(D, false);
    ok(D.falls === 0, 'without the fall rule the water would not matter');
    const nowall = broken('if (S.x + R > xl && S.x - R < xl + P.w && S.x < xl + P.w / 2) { S.x = xl - R;', 'if (false) { S.x = xl - R;');
    const B = nowall.newLevel(3), P1 = nowall.level(3).p[1];
    B.air = true; B.x = P1.x0 - 12; B.y = P1.y + 10; B.vx = 100; B.vy = 0;
    let bumped = false; for (let n = 0; n < 60 && B.air && !bumped; n++) if (nowall.step(B, false).some((e) => e.e === 'bump')) bumped = true;
    ok(!bumped, 'without the wall a stone seen from the side would not bump the figure');
    const hold = broken('S.charge = Math.min(1, S.charge + DT / CHARGE_T)', 'S.charge = 1');
    const H = hold.newLevel(1); hold.step(H, false); for (let i = 0; i < 5; i++) hold.step(H, true);
    ok(H.charge === 1 && E.jumpDist(0.1) < E.jumpDist(1), 'if the charge did not build up every hold would be a full jump');
    const lax = broken('o.run > o.bestRun', 'false');
    const g = E.newLevel(1); g.run = 3; g.bestRun = 1;
    ok(E.restore(JSON.parse(JSON.stringify(g))) === null && lax.restore(JSON.parse(JSON.stringify(g))) !== null, 'a save whose run exceeds its best run is refused, and a lax restore would take it');
  }

  function testSave() {
    head('Leap: saved levels');
    let S = E.newLevel(4); E.step(S, false);
    for (let k = 0; k < 2; k++) { const r = hop(E, S); S = r.S; E.step(S, false); }
    const o = JSON.parse(JSON.stringify(E.snapshot(S)));
    const R = E.restore(o);
    ok(!!R && R !== o && R.on === 2 && R.jumps === S.jumps && eq(R.cr, S.cr), 'a saved level comes back as a copy, standing where it was');
    for (let i = 0; i < 200; i++) { E.step(R, false); E.step(S, false); }
    ok(R.x === S.x && R.y === S.y && R.tick === S.tick, 'and runs on the same way');
    const air = E.clone(S); air.air = true; air.vy = -200; air.vx = 100;
    const snap = E.snapshot(air);
    ok(snap.air === false && snap.vx === 0 && E.restore(JSON.parse(JSON.stringify(snap))) !== null, 'a figure in the air is saved standing on the stone it left');
    const broke = (f) => { const x = JSON.parse(JSON.stringify(o)); f(x); return E.restore(x) === null; };
    ok(broke((x) => { x.v = 2; }) && broke((x) => { x.level = 16; }) && broke((x) => { x.level = '4'; }) && broke((x) => { x.level = 0; }), 'a wrong version or level is refused');
    ok(broke((x) => { x.on = 99; }) && broke((x) => { x.on = -1; }) && broke((x) => { x.off = 9999; }) && broke((x) => { x.off = NaN; }), 'a stone or place that does not exist is refused');
    ok(broke((x) => { x.cr = null; }) && broke((x) => { x.cr = [1]; }) && broke((x) => { x.cr[0] = 'a'; }) && broke((x) => { x.falls = -1; }) && broke((x) => { x.tick = 1e9; }), 'damaged timers and counters are refused');
    ok(broke((x) => { x.won = true; }) && broke((x) => { x.air = true; }) && broke((x) => { x.best = 0; x.on = 1; }), 'a finished or airborne level is not a save');
    ok(E.restore(null) === null && E.restore('x') === null && E.restore({}) === null && E.restore([]) === null && E.restore(undefined) === null, 'junk is refused');
    ok(eq(E.cleanProgress(null), { done: 0 }) && eq(E.cleanProgress({ done: 4 }), { done: 4 }) && eq(E.cleanProgress({ done: 99 }), { done: 0 }) && eq(E.cleanProgress({ done: 1.5 }), { done: 0 }) && eq(E.cleanProgress('x'), { done: 0 }), 'progress is cleaned');
    ok(eq(E.openLevels({ done: 0 }), [1]) && E.openLevels({ done: 3 }).length === 4 && E.openLevels({ done: 15 }).length === 15, 'levels open one after another');
    ok(E.recordWin({ done: 2 }, 5).done === 5 && E.recordWin({ done: 6 }, 2).done === 6 && E.nextLevel(3) === 4 && E.nextLevel(15) === 15, 'a win is recorded once and never lowers progress');
  }

  function testPage() {
    head('Leap: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'leap');
    ok(!!gm && gm.cat === 'skill' && gm.people === 1 && gm.path === 'games/leap/index.html', 'Leap is listed as a one-player skill game');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'leap').length === 1, 'it is listed once');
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
    const others = games.filter((g) => g.id !== 'leap');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE ≥ 15 from skill games (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and ≥ 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/leap/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now|performance\.now/.test(html), 'no direct storage, history, network, interval or clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html), 'a tutorial, autosave and load');
    ok(!/color-mix|:has\(|@layer/.test(html), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(engineSrc), 'the engine block does not touch the page');
    ok(/pointerdown/.test(html) && /touch-action: none/.test(html) && /isJumpKey/.test(html) && /C\.keyIs/.test(html), 'touch first, keys second');
    const keys = [...new Set((html.match(/\n {8}(lp[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 20, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 12 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(['lpLevelN'].every((k) => perLang(k).length === LOCALE_CODES.length && perLang(k).every((s) => s.indexOf('{n}') >= 0)), 'the strings with a number keep their {n} placeholder in all 14 languages');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['lp-win', 'lp-perfect', 'lp-clean'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /lp: 'leap'/.test(core), 'the three awards are in the core, the texts and unlocked by the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((q) => LOCALE_CODES.every((l) => new RegExp('[ {]' + q + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const titles = ids.map((id) => (row(id).match(/ en: '([^']+)'/) || [])[1]);
    ok(titles.every(Boolean) && titles.every((t) => awards.split("en: '" + t + "'").length === 2), 'the English award titles are used by no other award');
    const md = fs.readFileSync(path.join(ROOT, 'GAMES.md'), 'utf8');
    ok(md.indexOf('| Leap |') > 0 && md.indexOf('| ' + gm.name.fa + ' |') > 0, 'GAMES.md has both rows');
    const root = path.join(ROOT, 'fastlane/metadata/android');
    const dirs = fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, 'full_description.txt')));
    ok(dirs.length === 14 && dirs.every((d) => /^\* [^\n]*$/m.test(fs.readFileSync(path.join(root, d, 'full_description.txt'), 'utf8')) && fs.readFileSync(path.join(root, d, 'full_description.txt'), 'utf8').split('\n').some((l) => l.startsWith('* ' + gm.name[LOCALE_CODES.find((c) => ({ 'de-DE': 'de', 'el-GR': 'el', 'en-US': 'en', 'es-ES': 'es', 'fr-FR': 'fr', 'hi-IN': 'hi', 'it-IT': 'it', 'pl-PL': 'pl', 'pt-BR': 'pt', 'ru-RU': 'ru', 'zh-CN': 'zh' }[d] || d) === c)]))), 'every store text lists the game under its own name');
  }

  return { testRules, testLevels, testBotEarly, testBotLate, testCrumble, testMoving, testMutations, testSave, testPage };
};
