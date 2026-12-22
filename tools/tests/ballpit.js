'use strict';
// #1863: Bounce Lab, a physics sandbox with 15 challenges. The engine is cut out of the page. A bot written here (not part of
// the game) wins every challenge by the real rules, so none can be unwinnable; a ball that is never released does nothing; the
// decay of the bounces follows the ball's restitution; and each rule is run again against a deliberately broken copy of the
// engine so it is proved able to fail.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES, vm } = T;
  const file = path.join(ROOT, 'www/games/ballpit/index.html');
  const html = fs.readFileSync(file, 'utf8');
  const engineSrc = html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1];
  const E = loadEngine('ballpit', 'BallpitEngineFactory');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // a copy of the engine with one replacement made in its source; fails loudly if the text to break is gone
  function broken(from, to) {
    if (engineSrc.indexOf(from) < 0) throw new Error('mutation target not found: ' + from);
    const sb = {}; vm.createContext(sb);
    vm.runInContext(engineSrc.replace(from, to) + ';this.E=BallpitEngineFactory();', sb);
    return sb.E;
  }

  // grab the ball, let go with a velocity and hold gravity keys on a schedule ([[direction, seconds], ...]); stops at rest or a win
  function play(En, S, x, y, vx, vy, script, maxSecs) {
    En.grab(S, x, y);
    En.release(S, vx, vy, script.length ? script[0][0] : 0);
    let t = 0, si = 0, st = 0;
    while (t < maxSecs * 120 && !S.won) {
      let d = 0;
      if (si < script.length) { d = script[si][0]; st += En.DT; if (st >= script[si][1]) { si++; st = 0; } }
      En.step(S, d); t++;
      if (S.rest && si >= script.length) break;
    }
    return S;
  }
  // a drop from the top (peak levels) or from just above the line (under levels); rings by a grid search of releases and holds
  function solve(En, n) {
    const L = En.level(n), g = L.goal, r = En.BALLS[L.ball].r;
    let S = En.newLevel(n);
    if (g.kind === 'peak') return play(En, S, 200, r + 1, 0, 0, [], 30);
    if (g.kind === 'under') return play(En, S, 200, En.FLOOR - r - (g.line - 4), 0, 0, [], 30);
    const one = [];
    for (const d of [1, 2, 3, 0]) for (const T of [0.25, 0.5, 0.8, 1.2]) one.push([[d, T]]);
    const scripts = [[]].concat(one);
    for (const a of one) for (const b of one) scripts.push([a[0], b[0]]);
    let guard = 0;
    while (!S.won && guard++ < 10) {
      let best = null, bestN = -1;
      search: for (const x of [30, 80, 120, 200, 300, 370]) for (const yy of [0.05, 0.5, 0.95]) for (const v of [[0, 0], [200, 0], [-200, 0], [0, -300]]) {
        for (const sc of scripts) {
          const Tt = En.clone(S), y = r + 1 + (En.FLOOR - 2 * r - 2) * yy;
          play(En, Tt, x, y, v[0], v[1], sc, 6);
          const nn = Tt.rings.filter(Boolean).length + (Tt.won ? 100 : 0);
          if (nn > bestN) { bestN = nn; best = [x, y, v, sc]; }
          if (Tt.won) break search;
        }
      }
      if (bestN <= S.rings.filter(Boolean).length) return S;
      play(En, S, best[0], best[1], best[2][0], best[2][1], best[3], 6);
    }
    return S;
  }
  // the heights of the peaks of a drop from the top, free play
  function drop(En, ball, secs) {
    const S = En.newLevel(0, ball);
    play(En, S, 200, En.BALLS[ball].r + 1, 0, 0, [], secs || 40);
    return S;
  }

  function testRules() {
    head('Bounce Lab: the rules');
    ok(E.W === 400 && E.H === 360 && E.FLOOR === 330 && E.LEVELS === 15 && E.DT === 1 / 120, 'a 400x360 sky with grass below 330, 15 challenges and a fixed 1/120 s step');
    ok(eq(E.BALL_IDS, ['rubber', 'steel', 'beach']) && E.BALL_IDS.every((b) => E.BALLS[b].e > 0 && E.BALLS[b].e < 1 && E.BALLS[b].r > 4), 'three balls, each with a restitution between 0 and 1');
    ok(E.BALLS.rubber.e > E.BALLS.beach.e && E.BALLS.beach.e > E.BALLS.steel.e, 'rubber bounces back more than beach, and beach more than steel');
    let fine = true;
    for (let n = 1; n <= E.LEVELS; n++) {
      const L = E.level(n), g = L.goal;
      fine = fine && !!E.BALLS[L.ball] && L.par >= 1 && (g.kind === 'rings' ? g.rings.length >= 1 && g.rings.length === L.par && g.rings.every((q) => q.x > E.RING_R && q.x < E.W - 5 && q.y > 5 && q.y < E.FLOOR - 5)
        : (g.kind === 'peak' || g.kind === 'under') && g.n >= 1 && g.line > 0 && g.line < E.FLOOR);
    }
    ok(fine && E.level(0) === null && E.level(16) === null, 'every challenge has a known ball and a goal that fits in the sky; 0 is free play');
    ok(eq(E.level(7), E.level(7)) && !eq(E.level(7), E.level(8)), 'a challenge is fixed by its number');
    const S = E.newLevel(1);
    for (let i = 0; i < 600; i++) E.step(S, 0);
    ok(S.tick === 0 && S.time === 0 && S.releases === 0 && !S.won && S.rest, 'a ball that is never released does nothing and time does not run');
    const H = E.newLevel(0);
    E.grab(H, 200, 100);
    for (let i = 0; i < 600; i++) E.step(H, 0);
    ok(H.y === 100 && H.tick === 0, 'a ball that is held stays where it is, whatever gravity does');
    const hi = E.newLevel(0);
    E.grab(hi, -50, -50);
    ok(hi.x === E.BALLS.rubber.r && hi.y === E.BALLS.rubber.r, 'a ball taken out of the sky is put back inside it');
  }

  function testPhysics() {
    head('Bounce Lab: each bounce loses energy, by the ball it is');
    const R = drop(E, 'rubber'), St = drop(E, 'steel'), B = drop(E, 'beach');
    ok(R.peaks.length >= 8, 'a rubber ball bounces at least eight times before it rests (' + R.peaks.length + ')');
    ok(R.peaks.every((p, i) => i === 0 || p < R.peaks[i - 1]), 'every peak is lower than the one before');
    const ratios = R.peaks.slice(1, 6).map((p, i) => p / R.peaks[i]);
    const e2 = E.BALLS.rubber.e * E.BALLS.rubber.e;
    ok(ratios.every((q) => Math.abs(q - e2) < 0.06), 'the next peak is about e squared times the last for rubber (' + ratios.map((q) => q.toFixed(2)).join(' ') + ' vs ' + e2.toFixed(2) + ')');
    ok(R.peaks[0] > B.peaks[0] && B.peaks[0] > St.peaks[0], 'the first peak is highest for rubber, then beach, then steel (' + [R, B, St].map((s) => s.peaks[0]).join(' > ') + ')');
    ok(R.rest && St.rest && B.rest && R.vx === 0 && R.vy === 0, 'every ball ends at rest');
    ok(Math.abs(R.y - (E.FLOOR - E.BALLS.rubber.r)) < 0.01 && E.hgt(R) < 0.01, 'a resting ball lies on the grass');
    const again = drop(E, 'rubber');
    ok(eq(R.peaks, again.peaks) && R.tick === again.tick, 'the same drop always ends the same way');
    // a rest is for good: no more events until it is moved
    let ev = 0; for (let i = 0; i < 1000; i++) ev += E.step(R, 0).length;
    ok(ev === 0, 'a ball at rest raises no events');
    // the live readout: what it shows starts at 100 percent of the energy of the release and falls
    const S = E.newLevel(0, 'rubber');
    E.grab(S, 200, 100); E.release(S, 0, 0, 0);
    const r0 = E.readout(S);
    ok(Math.abs(r0.pct - 100) < 1 && Math.abs(r0.h - (E.FLOOR - 100 - 11) / E.UNIT) < 0.01, 'the readout starts at 100 percent and the height of the release (' + r0.pct.toFixed(1) + '%, ' + r0.h.toFixed(2) + ' m)');
    let min = 100, max = 0;
    while (!S.rest && S.tick < 6000) { E.step(S, 0); const p = E.readout(S).pct; if (p < min) min = p; if (p > max) max = p; }
    ok(max <= 100.5 && min < 30, 'energy never grows and falls well below its start while it bounces (' + min.toFixed(0) + '% .. ' + max.toFixed(1) + '%)');
    ok(E.readout(S).pct === 0 && E.readout(S).v === 0, 'a ball at rest reads zero speed');
  }

  function testGravity() {
    head('Bounce Lab: gravity can be turned to any edge');
    const where = [(S) => S.y >= E.FLOOR - E.BALLS[S.ball].r - 0.01, (S) => S.y <= E.BALLS[S.ball].r + 0.01, (S) => S.x <= E.BALLS[S.ball].r + 0.01, (S) => S.x >= E.W - E.BALLS[S.ball].r - 0.01];
    for (let d = 0; d < 4; d++) {
      const S = E.newLevel(0, 'rubber');
      E.grab(S, 200, 150); E.release(S, 0, 0, d);
      let ev = []; for (let i = 0; i < 6000 && !S.rest; i++) ev = ev.concat(E.step(S, d));
      ok(S.rest && where[d](S) && E.hgt(S) < 0.01 && ev.some((e) => e.e === 'bounce'), 'with gravity ' + ['down', 'up', 'left', 'right'][d] + ' the ball bounces and rests on that edge');
    }
    // holding up and letting go: it sticks to the top, then falls to the grass
    const S = E.newLevel(0, 'steel');
    E.grab(S, 200, 150); E.release(S, 0, 0, 1);
    for (let i = 0; i < 600; i++) E.step(S, 1);
    ok(S.rest && S.y <= E.BALLS.steel.r + 0.01, 'held up, the ball sticks to the top');
    const evs = E.step(S, 0);
    ok(evs.some((e) => e.e === 'grav') && !S.rest, 'letting go of the key wakes it');
    for (let i = 0; i < 1200; i++) E.step(S, 0);
    ok(S.rest && E.hgt(S) < 0.01 && S.y > E.FLOOR - 20, 'and it falls back to the grass');
    // the height is always measured to the edge gravity points to
    const T = E.newLevel(0, 'rubber'); T.g = 2; T.x = 111; T.y = 50;
    ok(Math.abs(E.hgt(T) - (111 - 11)) < 1e-9, 'with gravity to the left the height is the distance to the left edge');
  }

  function testRelease() {
    head('Bounce Lab: releasing');
    const S = E.newLevel(0, 'rubber');
    E.grab(S, 200, E.FLOOR - 11);
    E.release(S, 0, 0, 0);
    ok(S.releases === 0, 'letting go of a ball that was not lifted is not counted as a drop');
    E.grab(S, 200, 100); E.release(S, 0, 0, 0);
    ok(S.releases === 1, 'letting go of a lifted ball is a drop');
    E.grab(S, 200, E.FLOOR - 11); E.release(S, 300, 0, 0);
    ok(S.releases === 2, 'a throw along the grass is a drop');
    E.grab(S, 200, 100); E.release(S, 5000, -5000, 0);
    ok(Math.hypot(S.vx, S.vy) <= E.VMAX + 1e-9, 'the speed of a throw is limited (' + Math.hypot(S.vx, S.vy).toFixed(0) + ')');
    E.grab(S, 200, 100); E.release(S, NaN, Infinity, 0);
    ok(S.vx === 0 && S.vy === 0 && isFinite(S.x) && isFinite(S.y), 'a throw that is not a number becomes a plain drop');
    E.grab(S, 200, 100); E.release(S, 0, 0, 9);
    ok(S.g === 0, 'a direction that does not exist is gravity down');
    // a release starts a fresh count
    const L = E.newLevel(2);
    play(E, L, 200, 12, 0, 0, [], 30);
    ok(L.won, 'level 2 is won by a drop from the top');
  }

  function testLevels() {
    head('Bounce Lab: every challenge is won by the real rules');
    const out = [];
    for (let n = 1; n <= E.LEVELS; n++) {
      const S = solve(E, n);
      out.push([n, S.won, S.releases, E.stars(S)]);
    }
    ok(out.length === 15, 'the bot played all fifteen challenges');
    const lost = out.filter((o) => !o[1]);
    ok(lost.length === 0, 'the bot wins every challenge (' + (lost.map((o) => o[0]).join(', ') || 'all 15') + ')');
    const poor = out.filter((o) => o[3] < 2);
    ok(poor.length === 0, 'and with at least two stars, so a person can reach three (' + out.map((o) => o[3]).join('') + ')');
    // nothing is won by doing nothing, and a drop that does not reach the goal does not win
    let free = 0;
    for (let n = 1; n <= E.LEVELS; n++) { const S = E.newLevel(n); for (let i = 0; i < 1200; i++) E.step(S, 0); if (S.won) free++; }
    ok(free === 0, 'no challenge is won by leaving the ball alone');
    const weak = E.newLevel(1);
    play(E, weak, 200, 300, 0, 0, [], 30);
    ok(!weak.won && weak.peaks.length > 0, 'level 1 is not won by a drop from low down (the first peak stays under the line)');
    // stay-under levels count bounces in a row: a drop from just under the line counts its first bounce, a drop from far above does not
    const under = E.newLevel(5), top = E.newLevel(5);
    play(E, under, 200, E.FLOOR - 11 - 106, 0, 0, [], 30);
    play(E, top, 200, 12, 0, 0, [], 30);
    ok(under.won && under.bounces === 5 && top.won && top.bounces > 5, 'level 5 needs five bounces in a row under the line: five from just under it, more from far above (' + under.bounces + ' and ' + top.bounces + ')');
    const rings = E.newLevel(9);
    play(E, rings, 80, 150, 0, 0, [], 30);
    ok(!rings.won && rings.rings.filter(Boolean).length <= 1, 'level 9 needs both rings');
    // stars follow the drops used against the par
    const s = E.newLevel(9); s.won = true;
    const st = [1, 2, 3, 4, 5, 6].map((r) => { s.releases = r; return E.stars(s); });
    ok(eq(st, [3, 3, 2, 2, 1, 1]) && E.score(s) === 20 && E.score(E.newLevel(9)) === 0 && E.stars(E.newLevel(0)) === 0, 'stars: par or fewer is three, two more is two, then one; a level not won scores nothing (' + st.join('') + ')');
  }

  function testSaving() {
    head('Bounce Lab: saved state is checked');
    const good = { v: 1, level: 9, releases: 2, rings: [true, false] };
    const R = E.restore(good);
    ok(R && R.level === 9 && R.releases === 2 && eq(R.rings, [true, false]) && R.rest && !R.won && R.phase === 1, 'a valid save is restored at rest with its rings and drops');
    const bads = [null, undefined, 5, 'x', [], {}, { v: 2, level: 9, releases: 2, rings: [true, false] }, { v: 1, level: 0, releases: 2, rings: [] }, { v: 1, level: 16, releases: 2, rings: [] },
      { v: 1, level: 9.5, releases: 2, rings: [true, false] }, { v: 1, level: 9, releases: 0, rings: [true, false] }, { v: 1, level: 9, releases: 1.5, rings: [true, false] },
      { v: 1, level: 9, releases: 2, rings: [true] }, { v: 1, level: 9, releases: 2, rings: 'ab' }, { v: 1, level: 9, releases: 2, rings: [1, 0] }, { v: 1, level: 9, releases: 2, rings: [true, true] },
      { v: 1, level: 9, releases: 2 }];
    ok(bads.every((b) => E.restore(b) === null), 'a save that is not valid is dropped, never repaired (' + bads.filter((b) => E.restore(b) !== null).length + ' wrongly kept)');
    const peak = E.restore({ v: 1, level: 3, releases: 4, rings: [] });
    ok(peak && peak.level === 3 && peak.rings.length === 0, 'a save of a challenge without rings is restored');
    ok(eq(E.cleanStars({ 1: 3, 2: 2, 3: 0, 4: 4, 5: 'x', 16: 3, 15: 1 }), { 1: 3, 2: 2, 15: 1 }) && eq(E.cleanStars(null), {}) && eq(E.cleanStars([3, 3]), {}), 'saved stars keep only levels 1 to 15 with 1 to 3 stars');
    ok(eq(E.cleanTried(['steel', 'x', 'rubber', 'rubber']), ['rubber', 'steel']) && eq(E.cleanTried('rubber'), []), 'tried balls keep only the known ones, once each');
    const snap = E.snapshot(R); snap.rings[0] = false;
    ok(R.rings[0] === true, 'a snapshot is a copy');
  }

  function testBroken() {
    head('Bounce Lab: each rule fails on a broken engine');
    const lossless = broken("rubber: { r: 11, e: 0.82", "rubber: { r: 11, e: 1.0");
    const Rl = (() => { const S = lossless.newLevel(0, 'rubber'); play(lossless, S, 200, 12, 0, 0, [], 10); return S; })();
    ok(!(Rl.peaks.length >= 2 && Rl.peaks[1] / Rl.peaks[0] < 0.7), 'broken: a ball that loses no energy is caught by the decay check');
    const noClamp = broken("if (sp > VMAX) {", "if (false) {");
    const nc = noClamp.newLevel(0); noClamp.grab(nc, 200, 100); noClamp.release(nc, 5000, -5000, 0);
    ok(Math.hypot(nc.vx, nc.vy) > noClamp.VMAX + 1, 'broken: without the clamp the throw speed check fails');
    const noUp = broken("var GV = [[0, 1], [0, -1], [-1, 0], [1, 0]];", "var GV = [[0, 1], [0, 1], [-1, 0], [1, 0]];");
    const nu = noUp.newLevel(0, 'steel'); noUp.grab(nu, 200, 150); noUp.release(nu, 0, 0, 1);
    for (let i = 0; i < 600; i++) noUp.step(nu, 1);
    ok(!(nu.rest && nu.y <= noUp.BALLS.steel.r + 0.01), 'broken: gravity up that pulls down is caught by the sticking check');
    const noPar = broken("S.releases <= L.par ? 3", "S.releases <= L.par + 9 ? 3");
    const ns = noPar.newLevel(9); ns.won = true; ns.releases = 5;
    ok(noPar.stars(ns) !== 1, 'broken: stars that ignore the par fail the stars check');
    const lax = broken("if (S.rings.every(function (b) { return b; })) return null;", "");
    ok(lax.restore({ v: 1, level: 9, releases: 2, rings: [true, true] }) !== null, 'broken: accepting a save with every ring taken is caught by the save check');
    const noSteel = broken("steel: { r: 9, e: 0.38", "steel: { r: 9, e: 0.9");
    ok(!(noSteel.BALLS.beach.e > noSteel.BALLS.steel.e), 'broken: a steel ball that bounces most is caught by the ordering check');
    const frozen = broken("S.tick++; S.time = S.tick * DT;", "S.time = S.tick * DT;");
    const fz = frozen.newLevel(0); frozen.grab(fz, 200, 100); frozen.release(fz, 0, 0, 0); frozen.step(fz, 0);
    ok(fz.tick === 0, 'broken: a step that does not count ticks is visible to the tick checks');
    const win0 = broken("function win(S, ev) { if (!S.won) { S.won = true; ev.push({ e: 'win' }); } }", "function win(S, ev) { }");
    const w0 = win0.newLevel(2); play(win0, w0, 200, 12, 0, 0, [], 30);
    ok(!w0.won, 'broken: an engine that never wins is caught by the solver');
  }

  function testPage() {
    head('Bounce Lab: the page and its texts');
    const gm = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8'));
    const g = (gm.games || gm).find((x) => x.id === 'ballpit');
    ok(!!g && g.path === 'games/ballpit/index.html' && fs.existsSync(path.join(ROOT, 'www', g.icon)), 'the game is listed with its page and icon');
    ok(!!g && LOCALE_CODES.every((l) => g.name[l] && g.summary[l]), 'its name and summary exist in every language (' + LOCALE_CODES.length + ')');
    // every string key the page uses is written in every language
    const keys = new Set(); let m; const re = /C\.t\('(bl[A-Za-z0-9]+)'/g;
    while ((m = re.exec(html))) keys.add(m[1]);
    ['blT1T', 'blT2T', 'blT3T', 'blT1', 'blT2', 'blT3'].forEach((k) => keys.add(k));
    ok(keys.size > 30, 'the page asks for its strings by literal keys (' + keys.size + ')');
    const lacking = [];
    for (const l of LOCALE_CODES) {
      const block = html.match(new RegExp('\\n      ' + l + ': \\{\\n([\\s\\S]*?)\\n      \\}'));
      if (!block) { lacking.push(l + ':block'); continue; }
      for (const k of keys) if (block[1].indexOf('        ' + k + ': ') < 0) lacking.push(l + ':' + k);
    }
    ok(lacking.length === 0, 'every language has every string of the page' + (lacking.length ? ' (missing ' + lacking.slice(0, 4).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const aw = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    ok(['bl-win', 'bl-stars', 'bl-lab'].every((id) => core.indexOf("{ id: '" + id + "', icon:") > 0 && aw.indexOf("{ id: '" + id + "',") > 0 && html.indexOf("'" + id + "'") > 0), 'its three awards are in the core, in the texts file and used by the page');
    ok(/localStorage/.test(html) === false, 'the page stores through ctx.store, never localStorage directly');
  }

  return { testRules, testPhysics, testGravity, testRelease, testLevels, testSaving, testBroken, testPage };
};
