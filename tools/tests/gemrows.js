'use strict';
// Gem Rows (#1615): a match-3 with an end. The level list is only worth shipping if each level
// can be won inside its move limit, so a player with no look-ahead plays all of them here.
module.exports = function (T) {
  const { ok, head, loadEngine, LOCALE_CODES, fs, path, ROOT } = T;
  const E = loadEngine('gemrows', 'GemRowsEngineFactory');
  // The same engine source again, compiled in this realm: inside loadEngine's vm context every
  // Math call goes through the sandbox global and the 1800 rounds below took over a minute (#1650).
  const html0 = fs.readFileSync(path.join(ROOT, 'www/games/gemrows/index.html'), 'utf8');
  const FAST = new Function(html0.match(/\/\* ==== ENGINE START ==== \*\/([\s\S]*?)\/\* ==== ENGINE END ==== \*\//)[1] + '\nreturn GemRowsEngineFactory;')()();

  // Sees only what the move in front of it does (no cascades it could not foresee, none of the
  // gems still to fall), the way a person does, and takes the one that gets the goals closest.
  function choose(S, X = E) {
    const goals = X.goals(S);
    let best = null, top = -1e9;
    for (const [a, b] of X.moves(S)) {
      // one move left on the copy ends it at once, so the swap skips the dead-board scan; only
      // the first wave is read, and it is the same either way
      const c = X.clone(S);
      c.moves = 1;
      const w = X.swap(c, a, b).steps[0];
      let v = w.gain / 100 + w.made.length * 2 + Math.floor(a / X.W) * 0.05;
      for (const g of goals) {
        if (g.type === 'col') v += Math.min(g.left, w.got.filter((x) => x === g.colour).length) * 2;
        if (g.type === 'moss') v += w.moss.length * 3;
        if (g.type === 'score') v += w.gain / 20;
      }
      if (v > top) { top = v; best = [a, b]; }
    }
    return best;
  }
  // stream 0 is the shipped one; any other number keeps the opening board but changes every gem
  // that falls after it, the luck a real player gets
  function solve(level, stream, X = E) {
    const S = X.newLevel(level);
    if (stream) S.rng = (Math.imul(level * 1000 + stream, 2654435761) ^ 0x5bd1e995) >>> 0;
    const log = [];
    while (!S.done && log.length < 100) {
      const m = choose(S, X);
      if (!m || !X.swap(S, m[0], m[1])) break;
      log.push(m);
    }
    return { S, log };
  }
  const standing = (S) => E.runs(S.gem).length;

  function testGemRowsLevels() {
    head('Gem Rows: every level can be won within its moves (#1615)');
    ok(E.COUNT >= 30 && E.COUNT <= 40 && E.LEVELS.length === E.COUNT, 'there are 30 to 40 levels, and then it ends (' + E.COUNT + ')');
    const lost = [], dirty = [], odd = [];
    let ran = 0;
    for (let l = 1; l <= E.COUNT; l++) {
      const S = E.newLevel(l);
      if (standing(S) || !E.moves(S).length || E.won(S)) dirty.push(l);
      if (!(S.limit >= 12 && S.limit <= 36) || !E.goals(S).length || E.goals(S).some((g) => !(g.need > 0))) odd.push(l);
      const r = solve(l);
      if (r.S.done !== 'win' || r.log.length > S.limit || r.S.moves !== S.limit - r.log.length) lost.push(l);
      ran++;
    }
    ok(ran === E.COUNT && !lost.length, 'the one-move player wins all ' + ran + ' levels within the move limit' + (lost.length ? ' (not: ' + lost.join(',') + ')' : ''));
    // #1650: limits fitted to the shipped stream alone let level 20 be won on 28% of the others,
    // so each level must also be won on most other gem streams
    const STREAMS = 50, luck = [];
    let played = 0;
    for (let l = 1; l <= E.COUNT; l++) {
      let wins = 0;
      for (let s = 1; s <= STREAMS; s++) { wins += solve(l, s, FAST).S.done === 'win'; played++; }
      if (wins < STREAMS * 0.8) luck.push(l + ':' + Math.round(100 * wins / STREAMS) + '%');
    }
    ok(played === E.COUNT * STREAMS && !luck.length, 'the one-move player wins every level on at least 80% of ' + STREAMS + ' other gem streams' + (luck.length ? ' (not: ' + luck.join(',') + ')' : ''));
    ok(!dirty.length, 'every level opens with no match standing, a move to make and nothing won yet' + (dirty.length ? ' (not: ' + dirty.join(',') + ')' : ''));
    ok(!odd.length, 'every level has a goal and a move limit for a one to three minute round' + (odd.length ? ' (not: ' + odd.join(',') + ')' : ''));
    const a = solve(7), b = solve(7);
    ok(a.log.length > 3 && JSON.stringify(a.S) === JSON.stringify(b.S), 'a level and its moves always give the same gems');
    // the same moves again, by the rules alone, win the same way
    const again = E.newLevel(20), won = solve(20);
    const every = won.log.every((m) => !!E.swap(again, m[0], m[1]));
    ok(won.log.length > 3 && every && again.done === 'win' && again.score === won.S.score, 'replaying the winning moves of a level wins it again');
  }

  function testGemRowsRules() {
    head('Gem Rows: swaps, special gems and saves');
    // a quiet board: no three of a colour anywhere, built by hand
    function quiet() {
      const S = E.newLevel(9);
      for (let i = 0; i < E.N; i++) { S.gem[i] = ((i % E.W) + 2 * Math.floor(i / E.W)) % 5; S.sp[i] = 0; }
      return S;
    }
    ok(standing(quiet()) === 0, 'the hand-built board has no match on it');
    const bad = quiet(), before = JSON.stringify(bad);
    ok(E.swap(bad, 0, 1) === null && E.swap(bad, 0, 2) === null && JSON.stringify(bad) === before, 'a swap that lines up nothing, or of gems apart, is not a move and costs none');
    const at = (x, y) => y * E.W + x;
    // row 7: 0 0 . 0 with a fourth 0 above the gap -> swapping it down lines up four
    const four = quiet();
    [0, 1, 3].forEach((x) => { four.gem[at(x, 7)] = 5; });
    four.gem[at(2, 6)] = 5;
    let r = E.swap(four, at(2, 6), at(2, 7));
    ok(r && r.steps[0].made.length === 1 && r.steps[0].made[0].sp === E.SPARK && r.steps[0].gone.length === 3, 'four in a line leave a spark gem and clear the other three');
    const five = quiet();
    [0, 1, 3, 4].forEach((x) => { five.gem[at(x, 7)] = 5; });
    five.gem[at(2, 6)] = 5;
    r = E.swap(five, at(2, 6), at(2, 7));
    ok(r && r.steps[0].made.length === 1 && r.steps[0].made[0].sp === E.CROSS, 'five in a line leave a cross gem');
    // a spark and a cross swapped go off with no match at all
    const two = quiet();
    two.sp[at(3, 3)] = E.SPARK; two.sp[at(4, 3)] = E.CROSS;
    r = E.swap(two, at(3, 3), at(4, 3));
    ok(r && r.steps[0].fired.length === 2 && r.steps[0].gone.length >= 9 + E.H - 3, 'two special gems swapped both go off (' + (r ? r.steps[0].gone.length : 0) + ' gems)');
    ok(two.moves === two.limit - 1 && standing(two) === 0, 'the board has settled and one move is spent');

    const S = E.newLevel(10);
    for (let n = 0; n < 3; n++) { const m = choose(S); E.swap(S, m[0], m[1]); }
    const snap = JSON.parse(JSON.stringify(E.snapshot(S)));
    const back = E.restore(snap);
    ok(back && back.gem.join() === S.gem.join() && back.sp.join() === S.sp.join() && back.moss.join() === S.moss.join() && back.moves === S.moves && back.score === S.score && back.got.join() === S.got.join(), 'a half-played level comes back as it was');
    const m = choose(S);
    E.swap(S, m[0], m[1]); E.swap(back, m[0], m[1]);
    ok(back.gem.join() === S.gem.join() && back.rng === S.rng, 'and the gems that fall next are the same ones');
    const forged = [
      null, {}, Object.assign({}, snap, { l: 0 }), Object.assign({}, snap, { l: E.COUNT + 1 }),
      Object.assign({}, snap, { g: snap.g.slice(1) }), Object.assign({}, snap, { g: '9' + snap.g.slice(1) }),
      Object.assign({}, snap, { g: '0'.repeat(E.N) }), Object.assign({}, snap, { mv: 999 }), Object.assign({}, snap, { mv: 0 }),
      Object.assign({}, snap, { m: '2'.repeat(E.N) }), Object.assign({}, snap, { got: [1] }), Object.assign({}, snap, { sc: -5 })
    ];
    ok(forged.length === 12 && forged.every((f) => E.restore(f) === null), 'a forged or broken save is refused');

    // a board with no move gets the same gems dealt again
    const dead = quiet();
    E.reshuffle(dead);
    ok(standing(dead) === 0 && E.moves(dead).length > 0, 'a reshuffle leaves no match and at least one move');
  }

  function testGemRowsPage() {
    head('Gem Rows: page, texts and colour');
    const html = fs.readFileSync(path.join(ROOT, 'www/games/gemrows/index.html'), 'utf8');
    const keys = [...new Set([...html.matchAll(/C\.t\('([a-zA-Z0-9]+)'/g)].map((m) => m[1]))];
    const own = [...html.matchAll(/^ {6}([a-zA-Z0-9]+): '/gm)].map((m) => m[1]);
    const names = [...new Set(own)];
    const thin = names.filter((k) => own.filter((x) => x === k).length !== LOCALE_CODES.length);
    ok(names.length >= 30 && !thin.length, 'each of the ' + names.length + ' texts is there in every language' + (thin.length ? ' (not: ' + thin.join(',') + ')' : ''));
    ok(keys.length >= 15 && ['ruby', 'emerald', 'sapphire', 'topaz', 'amethyst', 'aqua'].every((k) => names.indexOf(k) >= 0), 'every gem has a name for screen readers');
    const shapes = [...html.matchAll(/shape: '([^']+)'/g)].map((m) => m[1]);
    ok(shapes.length === 6 && new Set(shapes).size === 6, 'six gems, six different shapes: colour is not the only difference');

    const g = T.games().find((x) => x.id === 'gemrows');
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const lab = (h) => {
      const [r, gg, b] = rgb(h).map(lin);
      const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
      const x = f((0.4124 * r + 0.3576 * gg + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * gg + 0.0722 * b), z = f((0.0193 * r + 0.1192 * gg + 0.9505 * b) / 1.08883);
      return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    };
    const lum = (h) => { const [r, gg, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * gg + 0.0722 * b; };
    const others = T.games().filter((x) => x.id !== 'gemrows');
    const near = others.filter((x) => { const a = lab(g.color), b = lab(x.color); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < (x.cat === g.cat ? 15 : 8); }).map((x) => x.id);
    ok(!!g && others.length > 50 && !near.length, 'the accent stands apart from the other games' + (near.length ? ' (too near: ' + near.join(',') + ')' : ''));
    ok(1.05 / (lum(g.color) + 0.05) >= 4.5, 'white text on the accent reads (4.5:1)');
    ok(new RegExp("accent: '" + g.color + "'").test(html), 'the page uses the menu colour');
  }

  return { testGemRowsLevels, testGemRowsRules, testGemRowsPage };
};
