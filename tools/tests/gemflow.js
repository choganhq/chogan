'use strict';
// Gem Flow (#1853): the endless sibling of Gem Rows. What has to hold is that a run can never
// dead-end, always ends, and is the same run for the same seed, so a bot plays hundreds of them here.
module.exports = function (T) {
  const { ok, head, LOCALE_CODES, fs, path, ROOT } = T;
  // The engine source compiled in this realm: inside loadEngine's vm context every Math call goes
  // through the sandbox global and bulk play is many times slower (#1650).
  const html = fs.readFileSync(path.join(ROOT, 'www/games/gemflow/index.html'), 'utf8');
  const E = new Function(html.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1] + '\nreturn GemFlowEngineFactory;')()();
  const standing = (S) => E.runs(S.gem).length;

  // a small deterministic generator for the bot's own choices, apart from the engine's
  function lcg(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

  // greedy sees only the first-order gain of each move; random takes any legal move
  function play(seed, mode) {
    const S = E.newRun(seed), r = lcg(seed ^ 0xABCDEF), seen = { ripple: false, shuffled: false, prism: false, beam: false };
    let bad = 0, dead = 0, dirty = 0, n = 0;
    while (!S.done && n < 100) {
      const list = E.moves(S);
      if (!list.length) { dead++; break; }
      let pick;
      if (mode === 'random') pick = list[Math.floor(r() * list.length)];
      else {
        let top = -1;
        for (const m of list) { const c = E.clone(S), s0 = c.score; E.swap(c, m[0], m[1]); if (c.score - s0 > top) { top = c.score - s0; pick = m; } }
      }
      const res = E.swap(S, pick[0], pick[1]);
      if (!res) { bad++; break; }
      seen.ripple = seen.ripple || res.ripple;
      seen.shuffled = seen.shuffled || res.shuffled;
      res.steps.forEach((w) => w.made.forEach((m) => { if (m.sp === E.PRISM) seen.prism = true; else seen.beam = true; }));
      if (standing(S)) dirty++;
      n++;
    }
    return { S, n, bad, dead, dirty, seen };
  }

  function testGemFlowRuns() {
    head('Gem Flow: every run ends, never dead-ends and repeats from its seed (#1853)');
    ok(E.W === 7 && E.H === 7 && E.START === 20 && E.CAP > E.START, 'a 7×7 board and a run of 20 moves with a hard cap');
    const runs = 60;
    const agg = { rand: [], greedy: [] }, flags = { ripple: 0, shuffled: 0, prism: 0, beam: 0 };
    let bad = 0, dead = 0, dirty = 0, open = 0, over = 0, count = 0;
    for (let s = 1; s <= runs; s++) {
      for (const mode of ['random', 'greedy']) {
        const r = play(s * 7919 + 13, mode);
        count++;
        bad += r.bad; dead += r.dead; dirty += r.dirty;
        if (r.S.done !== 'end' || r.S.moves !== 0) open++;
        if (r.S.played > E.CAP || r.S.played < E.START) over++;
        (mode === 'random' ? agg.rand : agg.greedy).push(r.S);
        Object.keys(flags).forEach((k) => { flags[k] += r.seen[k] ? 1 : 0; });
      }
    }
    ok(count === runs * 2 && !bad, 'every move the bot picked from the move list was accepted');
    ok(!dead, 'no run was ever left with no move to make: ' + count + ' runs');
    ok(!dirty, 'no match is left standing after any move');
    ok(!open, 'every run ends by itself with its moves at zero');
    ok(!over, 'a run lasts from ' + E.START + ' to at most ' + E.CAP + ' moves');
    ok(flags.ripple > 0 && flags.shuffled >= 0 && flags.prism > 0 && flags.beam > 0, 'ripples, beams and prisms all turned up in play (' + JSON.stringify(flags) + ')');

    // stars: a player who takes any move rarely reaches three, one who looks for the best gets there
    const stars = (list) => [0, 1, 2, 3].map((k) => list.filter((S) => E.stars(S) === k).length);
    const sr = stars(agg.rand), sg = stars(agg.greedy);
    ok(sr[3] <= runs * 0.1 && sg[3] >= runs * 0.6, 'three stars take looking ahead: ' + sr[3] + ' of ' + runs + ' by luck, ' + sg[3] + ' of ' + runs + ' by choice');
    ok(sr[0] + sr[1] >= runs * 0.5 && sg[0] === 0, 'a careless run still earns something and a careful one never ends on none');

    // same seed, same moves: same board, score and gems after it
    const a = play(424242, 'greedy'), b = play(424242, 'greedy'), c = play(424243, 'greedy');
    ok(a.n > 15 && JSON.stringify(a.S) === JSON.stringify(b.S), 'a seed and its moves always give the same run');
    ok(JSON.stringify(E.newRun(1).gem) !== JSON.stringify(E.newRun(2).gem) && JSON.stringify(a.S.gem) !== JSON.stringify(c.S.gem), 'another seed gives another run');
    // the same swaps by the rules alone replay to the same end
    const re = E.newRun(424242), log = [];
    { const t = E.newRun(424242); while (!t.done) { const m = E.moves(t).slice().sort((x, y) => x[0] - y[0] || x[1] - y[1])[0]; log.push(m); E.swap(t, m[0], m[1]); } }
    log.forEach((m) => E.swap(re, m[0], m[1]));
    ok(log.length >= E.START && re.done === 'end' && re.score > 0, 'a run can be replayed from its swaps (' + log.length + ' moves)');
    // a long run of seeds: every opening board is clean and has a move
    let cleanOpen = 0;
    for (let s = 0; s < 400; s++) { const S = E.newRun(s * 2654435761 + 7); if (!standing(S) && E.moves(S).length) cleanOpen++; }
    ok(cleanOpen === 400, 'all 400 opening boards have no match standing and a move to make');
  }

  function testGemFlowRules() {
    head('Gem Flow: swaps, beams, prisms and saves');
    const at = (x, y) => y * E.W + x;
    // a quiet board: no three alike anywhere
    function quiet() {
      const S = E.newRun(5);
      for (let i = 0; i < E.N; i++) { S.gem[i] = ((i % E.W) + 2 * Math.floor(i / E.W)) % 5; S.sp[i] = 0; S.id[i] = i + 1; }
      S.nid = E.N + 1;
      return S;
    }
    ok(standing(quiet()) === 0, 'the hand-built board has no match on it');
    const bad = quiet(), before = JSON.stringify(bad);
    ok(E.swap(bad, 0, 1) === null && E.swap(bad, 0, 2) === null && E.swap(bad, -1, 0) === null && JSON.stringify(bad) === before, 'a swap that lines up nothing, or of gems apart, is not a move and costs none');

    // four across at row 6 with the fourth dropped in from above: a beam that sweeps its column
    const h4 = quiet();
    [0, 1, 3].forEach((x) => { h4.gem[at(x, 6)] = 4; });
    h4.gem[at(2, 6)] = 0; h4.gem[at(2, 5)] = 4;
    ok(standing(h4) === 0, 'the four-across set-up has nothing standing');
    let r = E.swap(h4, at(2, 5), at(2, 6));
    ok(r && r.steps[0].made.length === 1 && r.steps[0].made[0].sp === E.COL && r.steps[0].made[0].i === at(2, 6) && r.steps[0].gone.length === 3, 'four across leave a column beam where the swap landed');
    // four down: a row beam
    const v4 = quiet();
    [0, 1, 3].forEach((y) => { v4.gem[at(3, y)] = 4; });
    v4.gem[at(3, 2)] = 1; v4.gem[at(4, 2)] = 4;
    ok(standing(v4) === 0, 'the four-down set-up has nothing standing');
    r = E.swap(v4, at(4, 2), at(3, 2));
    ok(r && r.steps[0].made.length === 1 && r.steps[0].made[0].sp === E.ROW, 'four down leave a row beam');
    // five across: a prism
    const f5 = quiet();
    [0, 1, 3, 4].forEach((x) => { f5.gem[at(x, 6)] = 4; });
    f5.gem[at(2, 6)] = 0; f5.gem[at(2, 5)] = 4;
    r = E.swap(f5, at(2, 5), at(2, 6));
    ok(r && r.steps[0].made.length === 1 && r.steps[0].made[0].sp === E.PRISM && f5.prisms === 1, 'five across leave a prism');
    // an L: three across and three down sharing a corner
    const el = quiet();
    [0, 1].forEach((x) => { el.gem[at(x, 6)] = 4; });
    [4, 5].forEach((y) => { el.gem[at(2, y)] = 4; });
    el.gem[at(2, 6)] = 0; el.gem[at(3, 6)] = 4;
    ok(standing(el) === 0, 'the L set-up has nothing standing');
    r = E.swap(el, at(3, 6), at(2, 6));
    ok(r && r.steps[0].made.length === 1 && r.steps[0].made[0].sp === E.PRISM && r.steps[0].gone.length === 4, 'an L makes a prism too, from the other four gems');

    // a beam inside a match goes off along its line
    const bm = quiet();
    bm.sp[at(0, 6)] = E.COL;
    [0, 1, 3].forEach((x) => { bm.gem[at(x, 6)] = 4; });
    bm.gem[at(2, 6)] = 0; bm.gem[at(2, 5)] = 4;
    r = E.swap(bm, at(2, 5), at(2, 6));
    const col0 = r && r.steps[0].gone.filter((g) => g.i % E.W === 0).length;
    ok(r && r.steps[0].fired.length === 1 && col0 === E.H, 'a column beam in a match clears its whole column (' + col0 + ' of ' + E.H + ')');

    // a prism swapped with a gem takes its colour and clears all of it
    const pr = quiet();
    pr.sp[at(3, 3)] = E.PRISM;
    const want = pr.gem[at(4, 3)], total = pr.gem.filter((g) => g === want).length + 1;
    r = E.swap(pr, at(3, 3), at(4, 3));
    ok(r && r.steps[0].gone.length === total && r.steps[0].gone.every((g) => g.c === want), 'a prism clears every gem of the colour it was swapped with (' + total + ')');
    // two prisms: the whole board
    const pp = quiet();
    pp.sp[at(3, 3)] = E.PRISM; pp.sp[at(4, 3)] = E.PRISM;
    r = E.swap(pp, at(3, 3), at(4, 3));
    ok(r && r.steps[0].gone.length === E.N, 'two prisms swapped clear the whole board');
    ok(standing(pp) === 0 && pp.moves === E.START - 1 && pp.played === 1, 'the board has settled and one move is spent');

    // the cap: ripples never stretch a run past it (the bot plays many runs in testGemFlowRuns)
    let ripples = 0, longest = 0;
    for (let s = 1; s <= 60; s++) { const x = play(s * 101, 'greedy'); ripples += x.seen.ripple ? 1 : 0; longest = Math.max(longest, x.S.played); }
    ok(ripples > 0 && longest <= E.CAP, 'a long chain earns an extra move, never past ' + E.CAP + ' (longest run ' + longest + ')');

    // a game saved half-played comes back the same, and the gems that fall next are the same
    const S = E.newRun(777);
    for (let n = 0; n < 5; n++) { const m = E.moves(S)[0]; E.swap(S, m[0], m[1]); }
    const snap = JSON.parse(JSON.stringify(E.snapshot(S)));
    const back = E.restore(snap);
    ok(back && back.gem.join() === S.gem.join() && back.sp.join() === S.sp.join() && back.moves === S.moves && back.score === S.score && back.played === S.played, 'a half-played run comes back as it was');
    const m = E.moves(S)[0];
    E.swap(S, m[0], m[1]); E.swap(back, m[0], m[1]);
    ok(back.gem.join() === S.gem.join() && back.rng === S.rng && back.score === S.score, 'and the gems that fall next are the same ones');
    const forged = [
      null, {}, 'x', Object.assign({}, snap, { sd: -1 }), Object.assign({}, snap, { sd: 1.5 }), Object.assign({}, snap, { r: 'a' }),
      Object.assign({}, snap, { g: snap.g.slice(1) }), Object.assign({}, snap, { g: '9' + snap.g.slice(1) }),
      Object.assign({}, snap, { g: '0'.repeat(E.N) }), Object.assign({}, snap, { s: '9'.repeat(E.N) }),
      Object.assign({}, snap, { mv: 999 }), Object.assign({}, snap, { mv: 0 }), Object.assign({}, snap, { pl: -1 }),
      Object.assign({}, snap, { sc: -5 }), Object.assign({}, snap, { tp: 99 })
    ];
    ok(forged.length === 15 && forged.every((f) => E.restore(f) === null), 'a forged or broken save is refused');

    // a board with no move gets the same gems dealt again, at no cost
    const dead = quiet();
    E.reshuffle(dead);
    ok(standing(dead) === 0 && E.moves(dead).length > 0, 'a reshuffle leaves no match and at least one move');
  }

  function testGemFlowPage() {
    head('Gem Flow: page, texts and colour');
    const keys = [...new Set([...html.matchAll(/C\.t\('([a-zA-Z0-9]+)'/g)].map((m) => m[1]))];
    const own = [...html.matchAll(/^ {6}([a-zA-Z0-9]+): '/gm)].map((m) => m[1]);
    const names = [...new Set(own)];
    const thin = names.filter((k) => own.filter((x) => x === k).length !== LOCALE_CODES.length);
    ok(names.length >= 20 && !thin.length, 'each of the ' + names.length + ' texts is there in every language' + (thin.length ? ' (not: ' + thin.join(',') + ')' : ''));
    const core = ['best', 'score', 'again', 'help', 'resetWarn', 'keyboard', 'tutorial', 'done', 'share', 'coins', 'time', 'menu'];
    const missing = keys.filter((k) => names.indexOf(k) < 0 && core.indexOf(k) < 0);
    ok(keys.length >= 15 && !missing.length, 'every text the page asks for exists' + (missing.length ? ' (missing: ' + missing.join(',') + ')' : ''));
    const shapes = [...html.matchAll(/shape: '([^']+)'/g)].map((m) => m[1]);
    ok(shapes.length === E.COLORS && new Set(shapes).size === E.COLORS, E.COLORS + ' gems, ' + E.COLORS + ' different shapes: colour is not the only difference');
    ok(!/\bsetInterval\b|performance\.now|\bC\.time\(|localStorage/.test(html.replace(/^\s*\/\/.*$/gm, '')), 'no ticking clock and no direct storage: a run only moves when the player does');

    const g = T.games().find((x) => x.id === 'gemflow');
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const lab = (h) => {
      const [r, gg, b] = rgb(h).map(lin);
      const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
      const x = f((0.4124 * r + 0.3576 * gg + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * gg + 0.0722 * b), z = f((0.0193 * r + 0.1192 * gg + 0.9505 * b) / 1.08883);
      return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    };
    const lum = (h) => { const [r, gg, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * gg + 0.0722 * b; };
    const others = T.games().filter((x) => x.id !== 'gemflow');
    const near = others.filter((x) => { const a = lab(g.color), b = lab(x.color); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < (x.cat === g.cat ? 15 : 8); }).map((x) => x.id);
    ok(!!g && others.length > 50 && !near.length, 'the accent stands apart from the other games' + (near.length ? ' (too near: ' + near.join(',') + ')' : ''));
    ok(1.05 / (lum(g.color) + 0.05) >= 4.5, 'white text on the accent reads (4.5:1)');
    ok(new RegExp("accent: '" + g.color + "'").test(html), 'the page uses the menu colour');
    ok(g.cat === 'puzzle' && g.people === 1 && g.added === g.updated, 'listed as a one-player puzzle');
  }

  return { testGemFlowRuns, testGemFlowRules, testGemFlowPage };
};
