'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const E = loadEngine('hanoi', 'HanoiEngineFactory');
  const html = fs.readFileSync(path.join(ROOT, 'www/games/hanoi/index.html'), 'utf8');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function testRules() {
    head('Tower of Hanoi: the rules, worked out by hand');
    ok(E.MIN_N === 3 && E.MAX_N === 7 && E.GOAL === 2 && E.PEGS === 3, 'three pegs, three to seven discs, the goal is the right peg');
    ok([3, 4, 5, 6, 7].every((n, i) => E.optimal(n) === [7, 15, 31, 63, 127][i]), 'the fewest possible moves are 2^n - 1: 7, 15, 31, 63, 127');
    const S = E.newGame(3);
    ok(eq(S.pegs, [[3, 2, 1], [], []]) && S.moves === 0 && S.opt === 7 && !E.solved(S), 'a new game has the whole tower on the left peg');
    ok(E.newGame(2).n === 3 && E.newGame(8).n === 3 && E.newGame('5').n === 3 && E.newGame(5.5).n === 3, 'a bad size falls back to three discs');
    ok(!E.canMove(S, 1, 0), 'nothing to lift from an empty peg');
    ok(!E.canMove(S, 0, 0), 'a disc cannot go back where it is');
    ok(!E.canMove(S, 0, 3) && !E.canMove(S, -1, 1) && !E.canMove(S, 0, 1.5), 'pegs outside 0 to 2 are refused');
    ok(E.canMove(S, 0, 1) && E.move(S, 0, 1) && eq(S.pegs, [[3, 2], [1], []]) && S.moves === 1, 'the top disc goes to an empty peg and counts as a move');
    ok(!E.canMove(S, 0, 1) && !E.move(S, 0, 1) && S.moves === 1, 'a bigger disc cannot lie on a smaller one, and a refused move does not count');
    ok(E.move(S, 0, 2) && E.move(S, 1, 2) && eq(S.pegs, [[3], [], [2, 1]]), 'a smaller disc may lie on a bigger one');
    // undo takes the last move back and the counter with it
    ok(E.undo(S) && eq(S.pegs, [[3], [1], [2]]) && S.moves === 2, 'undo takes the last move back and the move counter with it');
    while (E.undo(S));
    ok(eq(S.pegs, [[3, 2, 1], [], []]) && S.moves === 0 && !E.undo(S), 'undo runs back to the start and then does nothing');
    E.move(S, 0, 2);
    { const html = fs.readFileSync(path.join(ROOT, 'www/games/hanoi/index.html'), 'utf8');
      ok(/ctx\.button\(\{ icon: 'refresh', label: C\.t\('restart'\)/.test(html) && !/\['refresh', 'restart'/.test(html), 'restart is a game bar button, not a tool under the board (#1558)'); }
    ok(E.restart(S) && eq(S.pegs, [[3, 2, 1], [], []]) && S.moves === 0 && S.hist.length === 0 && !E.restart(S), 'restart sets the tower back; restarting an untouched game does nothing');
    // solved means all discs on the right peg, not on the middle one
    const M = E.newGame(3);
    M.pegs = [[], [3, 2, 1], []];
    ok(!E.solved(M), 'the whole tower on the middle peg is not solved');
    M.pegs = [[], [], [3, 2, 1]];
    ok(E.solved(M), 'the whole tower on the right peg is solved');
    // stars: three at the optimum, two within half as many again, one beyond
    const st = (moves) => { const g = E.newGame(4); g.moves = moves; return E.stars(g); };
    ok(st(15) === 3 && st(16) === 2 && st(23) === 2 && st(24) === 1 && st(200) === 1 && st(1) === 3, 'stars: 3 at 15 moves for four discs, 2 up to 23, 1 above');
  }

  function testBot() {
    head('Tower of Hanoi: a bot that follows the hints solves every level in the fewest moves');
    for (let n = E.MIN_N; n <= E.MAX_N; n++) {
      const g = E.newGame(n);
      let guard = 0;
      while (!E.solved(g) && guard++ < 1000) {
        const h = E.hint(g);
        if (!h || !E.move(g, h.from, h.to)) break;
      }
      ok(E.solved(g) && g.moves === E.optimal(n) && E.stars(g) === 3, n + ' discs: solved in ' + g.moves + ' moves, the optimum is ' + E.optimal(n));
    }
    // the hint's "left" count is the real distance, and no legal position takes more than 2^n - 1
    const g = E.newGame(5);
    const h0 = E.hint(g);
    ok(h0 && h0.left === 31 && E.hint(E.newGame(3)).left === 7, 'the hint reports how many moves are left at the least');
    ok(E.hint(Object.assign(E.newGame(3), { pegs: [[], [], [3, 2, 1]] })) === null, 'no hint once the tower is home');
    // from a position reached by random legal play the plan still wins, and never takes more than 2^n - 1 moves
    let seed = 12345;
    const rnd = (k) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % k; };
    let runs = 0, bad = 0;
    for (let t = 0; t < 60; t++) {
      const n = 3 + (t % 5), r = E.newGame(n);
      for (let i = 0, steps = 5 + rnd(200); i < steps; i++) E.move(r, rnd(3), rnd(3));
      const left = E.hint(r) ? E.hint(r).left : 0;
      let guard = 0;
      while (!E.solved(r) && guard++ < 500) { const h = E.hint(r); if (!h || !E.move(r, h.from, h.to)) break; }
      runs++;
      if (!E.solved(r) || left > E.optimal(n) || !E.valid(Object.assign({}, r, { hist: [] }))) bad++;
    }
    ok(runs === 60 && bad === 0, 'from 60 positions reached by random legal moves the hints still reach the right peg (' + bad + ' failures)');
  }

  function testSave() {
    head('Tower of Hanoi: a saved game is trusted only when it is a real position');
    const g = E.newGame(4);
    E.move(g, 0, 1); E.move(g, 0, 2);
    const copy = () => JSON.parse(JSON.stringify(g));
    ok(E.valid(copy()), 'a game that went through JSON is valid');
    const tweak = (f) => { const c = copy(); f(c); return E.valid(c); };
    ok(!E.valid(null) && !E.valid('x') && !E.valid({}) && !E.valid([]), 'null, strings and empty objects are refused');
    ok(!tweak((c) => { c.pegs[0].push(1); }), 'a disc that appears twice is refused');
    ok(!tweak((c) => { c.pegs[2] = [1, 2]; }), 'a bigger disc on a smaller one is refused');
    ok(!tweak((c) => { c.pegs[1] = []; }), 'a missing disc is refused');
    ok(!tweak((c) => { c.n = 9; }) && !tweak((c) => { c.n = 2; }), 'a size outside 3 to 7 is refused');
    ok(!tweak((c) => { c.opt = 99; }), 'a wrong optimum is refused');
    ok(!tweak((c) => { c.moves = -1; }) && !tweak((c) => { c.moves = 1.5; }), 'a bad move count is refused');
    ok(!tweak((c) => { c.hist = [[0, 0]]; }) && !tweak((c) => { c.hist = [[0, 5]]; }) && !tweak((c) => { c.hist = 'x'; }), 'a bad history is refused');
    ok(!tweak((c) => { c.pegs = [c.pegs[0], c.pegs[1]]; }), 'two pegs are refused');
    // the history walks backwards, so undo after loading must give back a legal position
    const L = copy();
    while (E.undo(L));
    ok(eq(L.pegs, [[4, 3, 2, 1], [], []]) && L.moves === 0, 'undo on a loaded game runs back to the start');
  }

  function testPage() {
    head('Tower of Hanoi: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'hanoi');
    ok(!!gm && gm.cat === 'puzzle' && gm.people === 1 && gm.path === 'games/hanoi/index.html', 'Tower of Hanoi is listed as a one-player puzzle');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'hanoi').length === 1, 'it is listed once');
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
    const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const lab = (x) => {
      const [Rr, Gr, Bl] = rgb(x).map(lin), f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
      const X = (Rr * 0.4124 + Gr * 0.3576 + Bl * 0.1805) / 0.95047, Y = Rr * 0.2126 + Gr * 0.7152 + Bl * 0.0722, Z = (Rr * 0.0193 + Gr * 0.1192 + Bl * 0.9505) / 1.08883;
      return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
    };
    const dE = (x, y) => { const A = lab(x), B = lab(y); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    const lum = (x) => rgb(x).map(lin).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const others = games.filter((g) => g.id !== 'hanoi');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE ≥ 15 from puzzles (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and ≥ 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/hanoi/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now/.test(html), 'no direct storage, history, network, interval or wall clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html) && /ctx\.store\.set\('level'/.test(html), 'a tutorial, autosave, load and the last level kept');
    // the engine in the page is the one under test and has no browser dependency
    ok(!/document\.|window\./.test(html.slice(html.indexOf('ENGINE START'), html.indexOf('ENGINE END'))), 'the engine block does not touch the page');
    // every string in every language
    const keys = [...new Set((html.match(/\n {8}(hn[A-Za-z0-9]+|tut[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 15, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    // every literal key the page asks for is defined, in the page or in the core
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 15 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    // the placeholders survive in every language
    const need = { hnPeg: ['{n}'], hnHinted: ['{a}', '{b}', '{n}'] };
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(Object.keys(need).every((k) => perLang(k).length === LOCALE_CODES.length && perLang(k).every((s) => need[k].every((p) => s.indexOf(p) >= 0))), 'hnPeg and hnHinted keep their {n}, {a}, {b} placeholders in all 14 languages');
    // awards
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['hn-win', 'hn-big', 'hn-pure'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /hn: 'hanoi'/.test(core), 'the three awards are in the core, the texts and unlocked by the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((p) => LOCALE_CODES.every((l) => new RegExp('[ {]' + p + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
  }

  return { testRules, testBot, testSave, testPage };
};
