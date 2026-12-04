'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, vm, ROOT, LOCALE_CODES } = T;
  // #1457: a one-tap flyer through brick gates («هدهد» / Hoopoe)
  function testHoopoe() {
    head('Hoopoe (#1457)');
    const t0 = Date.now();
    const E = loadEngine('hoopoe', 'HoopoeEngineFactory');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/hoopoe/index.html'), 'utf8');
    const run = (S, n) => { for (let i = 0; i < n && !S.over; i++) E.step(S); return S; };

    // flight
    let S = E.fromSeed(7);
    ok(S.score === 0 && !S.over && S.gates.length >= 4 && S.gates[0].x === E.FIRST, 'a flight starts with four gates made, the first FIRST ahead');
    const y0 = S.y; E.step(S);
    ok(S.y > y0 && S.vy > 0, 'gravity pulls the bird down');
    ok(E.flap(S) && S.vy === E.FLAP && E.drain(S).some((e) => e.t === 'flap'), 'a flap sets the climb speed and is an event (for the sound)');
    S = E.fromSeed(7); run(S, 2000);
    ok(S.over && S.why === 'ground' && S.y === E.GROUND - E.R && E.drain(S).some((e) => e.t === 'hit' && e.why === 'ground'), 'without a flap the bird lands on the ground and the flight ends');
    ok(!E.flap(S), 'no flap after the end');
    S = E.fromSeed(7); S.y = E.R + 1; E.flap(S); E.step(S);
    ok(S.y >= E.R && S.vy >= 0 && !S.over, 'the sky has no lid: the bird stops at the top');
    // fly straight at the first gate's lower stone
    S = E.fromSeed(7); S.gates[0].c = 60;
    while (!S.over) { if (S.y > 300) E.flap(S); E.step(S); }
    ok(S.why === 'stone' && S.score === 0, 'a gate that is not met ends the flight on the stone');

    // gates from the seed
    const sig = (sd) => { const A = E.fromSeed(sd); E.ensure(A, 60); return JSON.stringify(A.gates); };
    ok(sig(99) === sig(99) && sig(99) !== sig(100), 'a course comes from its seed alone');
    let bad = 0, cnt = 0;
    for (let sd = 1; sd <= 80; sd++) {
      const A = E.fromSeed(sd * 7919); E.ensure(A, 120);
      A.gates.forEach((g, i) => {
        cnt++;
        if (g.gap !== E.gapOf(i) || g.c - g.gap / 2 < E.EDGE - 0.1 || g.c + g.gap / 2 > E.GROUND - E.EDGE + 0.1) bad++;
        if (i && Math.abs(g.c - A.gates[i - 1].c) > E.shiftOf(i) + 0.1) bad++;
        if (g.x !== E.FIRST + i * E.SPACING) bad++;
      });
    }
    ok(cnt === 9600 && bad === 0, 'every gate keeps its gap, its margins and a reachable shift from the last (' + cnt + ' gates)');
    ok(E.gapOf(0) === E.GAP0 && E.gapOf(1000) === E.GAP_MIN && E.shiftOf(1000) === E.SHIFT_MAX && E.GAP_MIN > 4 * E.R, 'the ramp starts wide and stops at a gap still over four bird widths');
    S = E.fromSeed(1); S.score = 1000;
    ok(E.speed(E.fromSeed(1)) === E.V0 && E.speed(S) === E.V_MAX, 'the speed ramps from V0 to V_MAX');

    // A test player flaps when it falls below the middle of the next gate it has not cleared.
    // It must pass 150 gates on every seed: then every course can be flown.
    function fly(S, aim, max) {
      while (!S.over && S.score < max) {
        let i = Math.max(0, S.score - 1);
        while (S.gates[i].x + E.GW - S.x < E.BX - E.R) i++;
        if (S.y > S.gates[i].c + aim && S.vy >= 0) E.flap(S);
        E.step(S);
      }
      return S;
    }
    const r = rng(1457);
    let done = 0, worst = Infinity;
    for (let k = 0; k < 40; k++) {
      const F = fly(E.newGame(r), k % 3 * 8 + 10, 150);
      if (!F.over) done++;
      worst = Math.min(worst, F.score);
    }
    ok(done === 40, 'a test player flies 150 gates on 40 courses without a hit (' + done + '/40, lowest ' + worst + ')');
    const passes = (() => { const F = E.fromSeed(5); let n = 0; while (!F.over && F.score < 10) { let i = Math.max(0, F.score - 1); while (F.gates[i].x + E.GW - F.x < E.BX - E.R) i++; if (F.y > F.gates[i].c + 15 && F.vy >= 0) E.flap(F); E.step(F); n += E.drain(F).filter((e) => e.t === 'pass').length; } return n; })();
    ok(passes === 10, 'every gate passed is one pass event (' + passes + ')');

    // the daily flight
    const D = fly(E.fromSeed(20261203, true), 15, 1e6);
    ok(D.won && D.over && D.score === E.GOAL && E.drain(D).some((e) => e.t === 'win'), 'a daily flight is won at its ' + E.GOAL + 'th gate');
    ok(!fly(E.fromSeed(20261203), 15, E.GOAL + 5).won, 'an endless flight goes on past it');

    // a new flight asked for during the "Bump!" moment must wait for the result dialog
    const fn = (re) => (html.match(re) || [''])[0];
    const newRun = fn(/  function newRun\(\) \{[\s\S]*?\n  \}/);
    const box = { ending: true, dailyDate: null, tries: 0, Math, E: { newGame: () => { box.made++; return {}; } }, made: 0, rngFor: () => 0, C: { now: () => 0 }, ctx: { clearSave: () => {} }, renderTop: () => {}, renderStatus: () => {}, draw: () => {} };
    vm.runInNewContext(newRun + '\nnewRun();', box);
    ok(newRun.length > 0 && box.made === 0, 'no new flight while the last one has not shown its result');
    box.ending = false;
    vm.runInNewContext(newRun + '\nnewRun();', box);
    ok(box.made === 1, 'and one as soon as it has');

    // canvas sentences follow the page's direction
    const label = fn(/  function label\([\s\S]*?\n  \}/);
    const drawn = (dir) => {
      const g = { strokeText: () => {}, fillText: () => {} };
      vm.runInNewContext(label + "\nlabel(g, { shade: '', text: '' }, 'x.', 0, 10, 1);", { g, VW: 100, font: () => 'serif', document: { documentElement: { dir } } });
      return g.direction;
    };
    ok(drawn('rtl') === 'rtl' && drawn('ltr') === 'ltr', 'a canvas label is written in the direction of the page');

    // save and resume
    S = E.fromSeed(1457); fly(S, 15, 12); E.flap(S); run(S, 3);
    const R = E.restore(JSON.parse(JSON.stringify(E.snapshot(S))));
    fly(S, 15, 40); fly(R, 15, 40);
    ok(!!R && JSON.stringify(E.snapshot(S)) === JSON.stringify(E.snapshot(R)), 'a saved flight resumes and flies on identically');
    ok(!!E.restore(E.snapshot(E.fromSeed(3))), 'a save from before the first gate is taken');
    const S2 = E.fromSeed(1457); fly(S2, 15, 12);
    const refused = (k, v) => E.restore(Object.assign(E.snapshot(S2), { [k]: v })) === null;
    ok(E.restore(null) === null && E.restore({ seed: 1 }) === null && refused('score', 40) && refused('score', 2) && refused('score', -1) && refused('y', 9999) && refused('goal', 7) && refused('seed', NaN) && refused('vy', 1e6),
      'a broken save is refused');

    // the page
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'hoopoe');
    ok(!!gm && games.filter((g) => g.id === 'hoopoe').length === 1, 'Hoopoe is listed once');
    ok(!!gm && gm.cat === 'skill' && gm.people === 1 && gm.path === 'games/hoopoe/index.html' && gm.daily !== false, 'as a one-player skill game with a daily flight');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lum = (x) => rgb(x).map(lin).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (q) => q > 0.008856 ? Math.cbrt(q) : 7.787 * q + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (a, b) => { const A = lab(a), B = lab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    const hue = (x) => { const [rr, g, b] = rgb(x), mx = Math.max(rr, g, b), d = mx - Math.min(rr, g, b); if (!d) return 0; const h = mx === rr ? ((g - b) / d) % 6 : mx === g ? (b - rr) / d + 2 : (rr - g) / d + 4; return (h * 60 + 360) % 360; };
    const hd = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
    const others = games.filter((g) => g.id !== 'hoopoe');
    ok(others.length > 50, 'the accent check sees the catalogue (' + others.length + ' games)');
    // the owner's accent rule for new games (2026-11-21): ΔE ≥ 15 within the category, ≥ 8 against the rest
    const nearest = (pool) => gm && pool.length ? pool.map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0] : ['none', 0];
    const nSkill = nearest(others.filter((g) => g.cat === 'skill')), nAll = nearest(others);
    ok(!!gm && nSkill[1] >= 15 && nAll[1] >= 8 && 1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html) && hd(hue(gm.color), 314) >= 15 && hd(hue(gm.color), 52) >= 15,
      'the accent differs by ΔE ≥ 15 from every skill game (nearest ' + nSkill[0] + ', ' + nSkill[1].toFixed(1) + ') and ≥ 8 from all others (nearest ' + nAll[0] + ', ' + nAll[1].toFixed(1) + '), keeps white text at 4.5:1, stays clear of Chain Reaction and Ludo\'s hues and matches the page');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/hoopoe/icon.svg'), 'utf8');
    ok(!!gm && new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    ok(['hd-25', 'hd-50', 'hd-daily'].every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0) && /hd: 'hoopoe'/.test(core), 'the three awards are in the core and unlocked by the game');
    ok(/C\.daily\('hoopoe', dailyDate\)\.rng/.test(html) && /C\.stats\.best\('hoopoe', 'score'/.test(html), 'the daily flight is seeded by the day, and the best score is kept');
    ok(/ctx\.tutorialIfNew\(TUT\)/.test(html) && !/history\.(push|replace)State|localStorage/.test(html), 'a tutorial, no history or direct storage');
    ok(/C\.keyIs\(/.test(html) && /C\.onPause\(/.test(html) && /visibilitychange/.test(html) && /reduceMotion/.test(html), 'letter keys go through C.keyIs, the flight pauses on dialogs and hidden pages, and motion can be reduced');
    ok(/canvas[^{]*\{[^}]*width:\s*100%[^}]*height:\s*100%/.test(html), 'the canvas is sized 100% by 100% in CSS (#919)');
    ok(!/flapp/i.test(html + icon + JSON.stringify(gm)), 'nothing names the trademarked game it resembles');
    const ms = Date.now() - t0;
    // CI runs about three times slower than the laptop (#678)
    ok(ms < 1000, 'the Hoopoe tests finish in under 1 s (' + ms + ' ms)');
  }
  return { testHoopoe };
};
