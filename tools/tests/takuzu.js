'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const E = loadEngine('takuzu', 'TakuzuEngineFactory');
  const html = fs.readFileSync(path.join(ROOT, 'www/games/takuzu/index.html'), 'utf8');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // An independent checker, written from the rules and not from the engine: 1 and 2 are the two symbols.
  function refOk(g, n) {
    const rows = [], cols = [];
    for (let r = 0; r < n; r++) rows.push(g.slice(r * n, r * n + n).join(''));
    for (let c = 0; c < n; c++) { let s = ''; for (let r = 0; r < n; r++) s += g[r * n + c]; cols.push(s); }
    const good = (s) => /^[12]+$/.test(s) && !/111|222/.test(s) && s.split('1').length - 1 === n / 2;
    return rows.every(good) && cols.every(good) && new Set(rows).size === n && new Set(cols).size === n;
  }
  // A finished 6×6 grid, checked by hand: every row and column has three of each, no three alike, no two lines alike.
  const SOL6 = [2, 2, 1, 1, 2, 1, 1, 1, 2, 2, 1, 2, 2, 1, 2, 1, 2, 1, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 2, 1, 2, 1, 2, 1, 1, 2];

  function testRules() {
    head('Takuzu: the rules, worked out by hand');
    ok(eq(E.SIZES, [6, 8, 10]), 'three sizes: 6, 8 and 10');
    ok(refOk(SOL6, 6) && E.check(SOL6, 6), 'a finished grid that keeps all three rules is accepted');
    const mut = (f) => { const g = SOL6.slice(); f(g); return g; };
    // each broken grid must fail the independent checker too, so a bad fixture cannot pass this test for the wrong reason
    const triple = mut((g) => { g[0] = 1; g[1] = 1; g[2] = 1; });
    const colTriple = mut((g) => { g[0] = 1; g[6] = 1; g[12] = 1; });
    const unbalanced = mut((g) => { g[0] = 1; });
    const twinRows = mut((g) => { for (let c = 0; c < 6; c++) g[6 + c] = g[c]; });
    const twinCols = mut((g) => { for (let r = 0; r < 6; r++) g[r * 6 + 1] = g[r * 6]; });
    const holes = mut((g) => { g[5] = 0; });
    [['three alike across', triple], ['three alike down', colTriple], ['a row with the wrong count', unbalanced], ['two rows alike', twinRows], ['two columns alike', twinCols], ['an empty cell', holes]].forEach((c) => {
      ok(!refOk(c[1], 6) && !E.check(c[1], 6), 'refused: ' + c[0]);
    });
    ok(!E.check(SOL6.slice(0, 35), 6) && !E.check(SOL6, 8), 'a grid of the wrong length is refused');
    // a grid that fails only the "two lines alike" rule: rows 0 and 3 swapped to the same pattern keep counts and triples fine
    const twinOnly = [1, 2, 1, 2, 1, 2, 2, 1, 2, 1, 2, 1, 1, 2, 1, 2, 1, 2, 2, 1, 2, 1, 2, 1, 1, 2, 1, 2, 1, 2, 2, 1, 2, 1, 2, 1];
    ok(!E.check(twinOnly, 6) && !refOk(twinOnly, 6), 'rows and columns that repeat are refused even with perfect counts and no triples');
  }

  function testConflicts() {
    head('Takuzu: which cells break a rule');
    const empty = new Array(36).fill(0);
    ok(Object.keys(E.conflicts(empty, 6)).length === 0, 'an empty board has no mistakes');
    ok(Object.keys(E.conflicts(SOL6, 6)).length === 0, 'the finished grid has no mistakes');
    const t = empty.slice(); t[7] = 1; t[8] = 1; t[9] = 1;
    ok(eq(Object.keys(E.conflicts(t, 6)).map(Number).sort((a, b) => a - b), [7, 8, 9]), 'three alike in a row mark exactly those three cells');
    const d = empty.slice(); d[2] = 2; d[8] = 2; d[14] = 2;
    ok(eq(Object.keys(E.conflicts(d, 6)).map(Number).sort((a, b) => a - b), [2, 8, 14]), 'three alike in a column mark exactly those three cells');
    const two = empty.slice(); two[0] = 1; two[1] = 1; two[3] = 1;
    ok(Object.keys(E.conflicts(two, 6)).length === 0, 'two alike next to each other, and a third after a gap, are fine');
    const over = empty.slice(); over[0] = 1; over[2] = 1; over[4] = 1; over[5] = 0; over[1] = 2; over[3] = 2;
    ok(Object.keys(E.conflicts(over, 6)).length === 0, 'a half share (three of six) is not a mistake');
    const four = empty.slice(); four[0] = 1; four[2] = 1; four[4] = 1; four[5] = 2; four[3] = 2; four[1] = 1;
    ok(eq(Object.keys(E.conflicts(four, 6)).map(Number).sort((a, b) => a - b), [0, 1, 2, 4]), 'a symbol over its share in a line marks its cells');
    const twin = SOL6.slice(); for (let c = 0; c < 6; c++) twin[6 + c] = twin[c];
    ok([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].every((i) => E.conflicts(twin, 6)[i]), 'two finished rows that match mark both rows');
    const pair = new Array(36).fill(0);
    [1, 2, 1, 2, 1, 2].forEach((v, c) => { pair[c] = v; });
    [1, 2, 1, 2, 1].forEach((v, c) => { pair[6 + c] = v; });
    ok(Object.keys(E.conflicts(pair, 6)).length === 0, 'a row that is one cell short of matching a finished row is not yet a mistake');
    pair[11] = 2;
    ok(eq(Object.keys(E.conflicts(pair, 6)).map(Number).sort((x, y) => x - y), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), 'once it is finished and matches, both rows are marked');
  }

  function testLogic() {
    head('Takuzu: what the rules force, and the solver');
    const g = new Array(36).fill(0);
    g[0] = 1; g[1] = 1;
    ok(E.propagate(g, 6) && g[2] === 2, 'two alike at the start force the third cell to be the other symbol');
    const h = new Array(36).fill(0);
    h[3] = 2; h[5] = 2;
    ok(E.propagate(h, 6) && h[4] === 1, 'a gap between two alike is the other symbol');
    const m = new Array(36).fill(0);
    m[2] = 1; m[3] = 1;
    ok(E.propagate(m, 6) && m[1] === 2 && m[4] === 2, 'a pair in the middle is closed on both sides');
    const f = new Array(36).fill(0);
    f[0] = 1; f[2] = 1; f[5] = 1;
    ok(E.propagate(f, 6) && f[1] === 2 && f[3] === 2 && f[4] === 2, 'when a symbol has its half, every empty cell in the line is the other one');
    const bad = new Array(36).fill(0);
    bad[0] = 1; bad[1] = 1; bad[2] = 1;
    ok(E.propagate(bad.slice(), 6) === false, 'a grid that already breaks a rule cannot be completed');
    // the "no two rows alike" rule is used: row 1 matches the finished row 0 up to two empty cells, whose
    // fill 1,2 would make a twin, so counts and triples alone cannot decide them and only this rule can
    const t = new Array(36).fill(0);
    [1, 2, 1, 2, 1, 2].forEach((v, c) => { t[c] = v; });
    [1, 2, 1, 2].forEach((v, c) => { t[6 + c] = v; });
    ok(E.propagate(t, 6) && t[10] === 2 && t[11] === 1, 'a row that could be completed into a twin of a finished row is completed the other way');
    const u = new Array(36).fill(0);
    [1, 2, 1, 2, 1, 2].forEach((v, c) => { u[c] = v; u[6 + c] = v; });
    ok(E.propagate(u, 6) === false, 'two finished rows that match are a contradiction');
    // solutions are counted up to two
    ok(E.countSolutions(new Array(36).fill(0), 6) === 2, 'an empty board has more than one solution (counted as 2)');
    ok(E.countSolutions(SOL6, 6) === 1, 'a finished grid has exactly one solution');
    const wrong = SOL6.slice(); wrong[0] = 3 - wrong[0];
    ok(E.countSolutions(wrong, 6) === 0, 'a finished grid with one wrong cell has none');
    const r = E.solve(new Array(36).fill(0), 6, 1, Array.from({ length: 36 }, (_, i) => i), null, 100000);
    ok(r.count === 1 && refOk(r.first, 6) && E.check(r.first, 6), 'solve with limit 1 stops at the first solution, and it is valid by both checkers');
  }

  // How many ways a 6×6 puzzle can be completed, by a different method: row by row over the legal rows
  function refCount(puz) {
    const n = 6, legal = [];
    for (let m = 0; m < 64; m++) {
      const s = []; for (let i = 0; i < n; i++) s.push(((m >> i) & 1) + 1);
      if (!/111|222/.test(s.join('')) && s.filter((v) => v === 1).length === 3) legal.push(s);
    }
    let count = 0; const rows = [];
    (function go(r) {
      if (count > 1) return;
      if (r === n) { const g = [].concat.apply([], rows); if (refOk(g, n)) count++; return; }
      for (const row of legal) {
        if (row.some((v, c) => puz[r * n + c] && puz[r * n + c] !== v)) continue;
        if (rows.some((o) => o.join('') === row.join(''))) continue;
        if (r >= 2 && row.some((v, c) => rows[r - 1][c] === v && rows[r - 2][c] === v)) continue;
        rows.push(row); go(r + 1); rows.pop();
      }
    })(0);
    return count;
  }

  function testGenerator() {
    head('Takuzu: every generated puzzle has exactly one solution');
    const per = { 6: 14, 8: 8, 10: 5 };
    let made = 0, uniq = 0, refUniq = 0, refRuns = 0, logic = 0, sane = 0, notFell = 0, loose = 0;
    for (const n of E.SIZES) {
      for (let s = 1; s <= per[n]; s++) {
        const p = E.make(E.rng(s * 7919 + n), n);
        made++;
        if (p.n === n && p.puzzle.length === n * n && p.solution.length === n * n) sane++;
        if (!p.fellBack) notFell++;
        if (E.countSolutions(p.puzzle, n) === 1) uniq++;
        if (E.logicSolves(p.puzzle, n)) logic++;
        const given = p.puzzle.filter(Boolean).length;
        if (given <= n * n * 0.65 && given >= 4 && p.puzzle.every((v, i) => !v || v === p.solution[i]) && refOk(p.solution, n)) loose++;
        if (n === 6) { refRuns++; if (refCount(p.puzzle) === 1) refUniq++; }
      }
    }
    ok(made === 27 && sane === made, made + ' puzzles of 6, 8 and 10 were made, with the right shape');
    ok(uniq === made, 'the solver counts exactly one solution for all of them (' + uniq + '/' + made + ')');
    ok(refRuns === 14 && refUniq === refRuns, 'a second, row-by-row counter agrees for every 6×6 puzzle (' + refUniq + '/' + refRuns + ')');
    ok(logic === made && notFell === made, 'each one is solved by the rules alone, so nobody has to guess (' + logic + '/' + made + ')');
    ok(loose === made, 'each leaves cells to fill, keeps its givens equal to the answer, and its answer is valid by the independent checker');
    const a = E.make(E.rng(42), 8), b = E.make(E.rng(42), 8), c = E.make(E.rng(43), 8);
    ok(eq(a.puzzle, b.puzzle) && eq(a.solution, b.solution), 'the same seed gives the same puzzle (the daily puzzle is the same for everyone)');
    ok(!eq(a.puzzle, c.puzzle), 'another seed gives another puzzle');
    ok(E.make(E.rng(1), 7).n === 6 && E.make(E.rng(1), 'x').n === 6, 'a bad size falls back to 6×6');
    // speed: CI is about three times slower than a laptop, so the bar leaves that room
    const times = [];
    for (let s = 1; s <= 11; s++) { const t0 = Date.now(); E.make(E.rng(s * 31337), 10); times.push(Date.now() - t0); }
    times.sort((x, y) => x - y);
    ok(times.length === 11 && times[5] < 60 && times[10] < 400, 'a 10×10 puzzle takes ' + times[5] + ' ms typically, ' + times[10] + ' ms at worst (typical under 60, worst under 400)');
  }

  function testBot() {
    head('Takuzu: a bot that follows the hints solves every size');
    for (const n of E.SIZES) {
      let allLogic = true, solvedAll = 0, hintsOk = true;
      for (let s = 1; s <= 3; s++) {
        const S = E.newGame(E.make(E.rng(s * 101 + n), n));
        let guard = 0;
        const start = S.grid.filter((v) => !v).length;
        while (!E.solved(S) && guard++ < n * n + 5) {
          const h = E.hint(S);
          if (!h) break;
          if (h.kind !== 'logic') allLogic = false;
          if (h.v !== S.solution[h.idx] || S.grid[h.idx] !== 0) hintsOk = false;
          if (!E.useHint(S, h)) break;
        }
        if (E.solved(S) && S.hints === start && E.stars(S) === 1) solvedAll++;
      }
      ok(solvedAll === 3 && allLogic && hintsOk, n + '×' + n + ': three games finished by hints alone, each hint a forced cell with the right symbol');
    }
    const S = E.newGame(E.make(E.rng(5), 6));
    const free = S.grid.findIndex((v, i) => !v);
    E.set(S, free, 3 - S.solution[free]);
    const h = E.hint(S);
    ok(h && h.kind === 'fix' && h.idx === free && h.v === S.solution[free], 'a wrong symbol is pointed out before anything else');
    ok(E.useHint(S, h) && S.grid[free] === S.solution[free] && S.hints === 1, 'taking the hint corrects it and counts');
    const done = E.newGame(E.make(E.rng(5), 6)); done.grid = done.solution.slice();
    ok(E.hint(done) === null && E.solved(done), 'no hint once the grid is finished');
  }

  function testPlay() {
    head('Takuzu: moves, undo, restart, stars');
    const S = E.newGame(E.make(E.rng(9), 6));
    const gi = S.puzzle.findIndex((v) => v), fi = S.puzzle.findIndex((v) => !v);
    ok(E.given(S, gi) && !E.given(S, fi), 'given cells are told apart from free ones');
    ok(!E.set(S, gi, 0) && !E.cycle(S, gi) && S.moves === 0, 'a given cell cannot be changed');
    ok(E.cycle(S, fi) && S.grid[fi] === 1 && E.cycle(S, fi) && S.grid[fi] === 2 && E.cycle(S, fi) && S.grid[fi] === 0 && S.moves === 3, 'a tap cycles empty, symbol 1, symbol 2, empty');
    ok(!E.set(S, fi, 0) && S.moves === 3, 'setting what is already there does not count');
    ok(!E.set(S, -1, 1) && !E.set(S, 36, 1) && !E.set(S, fi, 3) && !E.set(S, 1.5, 1) && !E.cycle(S, 99), 'cells and symbols out of range are refused');
    ok(E.undo(S) && S.grid[fi] === 2 && E.undo(S) && S.grid[fi] === 1 && E.undo(S) && S.grid[fi] === 0 && !E.undo(S), 'undo walks back one move at a time and then stops');
    E.set(S, fi, 1); S.hints = 2;
    ok(E.restart(S) && S.grid.every((v, i) => v === S.puzzle[i]) && S.hist.length === 0 && S.moves === 0 && S.hints === 2 && !E.restart(S), 'restart clears the board but keeps the hint count, so stars cannot be gamed');
    const st = (h) => { const g = E.newGame(E.make(E.rng(9), 6)); g.hints = h; return E.stars(g); };
    ok(st(0) === 3 && st(1) === 2 && st(2) === 2 && st(3) === 1 && st(40) === 1, 'stars: three without hints, two with one or two, one beyond');
    const long = E.newGame(E.make(E.rng(9), 6));
    for (let i = 0; i < 2000; i++) E.set(long, fi, 1 + (i % 2));
    ok(long.hist.length <= 800 && E.valid(JSON.parse(JSON.stringify(long))), 'the history is capped, and a long game is still a valid save');
  }

  function testSave() {
    head('Takuzu: a saved game is trusted only when it is a real position');
    const g = E.newGame(E.make(E.rng(3), 8));
    const free = g.puzzle.findIndex((v) => !v);
    E.set(g, free, 1);
    const copy = () => JSON.parse(JSON.stringify(g));
    const tweak = (f) => { const c = copy(); f(c); return E.valid(c); };
    ok(E.valid(copy()), 'a game that went through JSON is valid');
    ok(!E.valid(null) && !E.valid('x') && !E.valid({}) && !E.valid([]), 'null, strings and empty objects are refused');
    ok(!tweak((c) => { c.n = 7; }) && !tweak((c) => { c.n = 12; }), 'a size that is not 6, 8 or 10 is refused');
    ok(!tweak((c) => { c.solution[0] = 3 - c.solution[0]; }), 'a solution that breaks the rules is refused');
    ok(!tweak((c) => { c.grid.pop(); }) && !tweak((c) => { c.puzzle = c.puzzle.slice(1); }), 'a grid of the wrong length is refused');
    ok(!tweak((c) => { c.grid[c.puzzle.findIndex((v) => v)] = 0; }), 'a given cell that was changed is refused');
    ok(!tweak((c) => { c.puzzle[c.puzzle.findIndex((v) => v)] = 3 - c.puzzle[c.puzzle.findIndex((v) => v)]; }), 'a given that is not part of the answer is refused');
    ok(!tweak((c) => { c.grid[free] = 5; }) && !tweak((c) => { c.grid[free] = 1.5; }), 'a symbol out of range is refused');
    ok(!tweak((c) => { c.moves = -1; }) && !tweak((c) => { c.hints = 'x'; }) && !tweak((c) => { c.hints = 0.5; }), 'a bad counter is refused');
    ok(!tweak((c) => { c.hist = [[free, 7]]; }) && !tweak((c) => { c.hist = [[c.puzzle.findIndex((v) => v), 1]]; }) && !tweak((c) => { c.hist = 'x'; }), 'a bad history is refused');
    ok(!tweak((c) => { c.daily = 5; }) && tweak((c) => { c.daily = '2026-12-10'; }) && tweak((c) => { c.daily = null; }), 'the daily date must be text or empty');
    const L = copy();
    while (E.undo(L));
    ok(eq(L.grid, L.puzzle), 'undo on a loaded game runs back to the start');
  }

  function testPage() {
    head('Takuzu: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'takuzu');
    ok(!!gm && gm.cat === 'puzzle' && gm.people === 1 && gm.path === 'games/takuzu/index.html', 'Takuzu is listed as a one-player puzzle');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'takuzu').length === 1, 'it is listed once');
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
    const others = games.filter((g) => g.id !== 'takuzu');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE ≥ 15 from puzzles (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and ≥ 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/takuzu/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now/.test(html), 'no direct storage, history, network, interval or wall clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html) && /ctx\.store\.set\('prefs'/.test(html), 'a tutorial, autosave, load and the settings kept');
    ok(/C\.daily\('takuzu'/.test(html) && /C\.stats\.daily\('takuzu'/.test(html) && /dailyDone\('takuzu'/.test(html), 'the daily puzzle is seeded by the day, recorded and checked for a repeat');
    ok(!/color-mix|:has\(|@layer/.test(html), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(html.slice(html.indexOf('ENGINE START'), html.indexOf('ENGINE END'))), 'the engine block does not touch the page');
    // mistakes are felt only when the setting is on (#1542): the feedback sits behind prefs.errors
    ok(/prefs\.errors && bad\[idx\]\) \{ C\.feedback\('bad'\)/.test(html) && !/C\.feedback\('bad'\)/.test(html.replace(/prefs\.errors && bad\[idx\]\) \{ C\.feedback\('bad'\)/, '')), 'the "bad" sound and haptic can only fire when mistakes are shown');
    ok(/prefs\.errors && bad\[i\]/.test(html) && /prefs\.errors && !ended && Object\.keys\(bad\)/.test(html), 'marks and the mistake line both depend on the setting');
    // the two symbols differ by shape and the digits option exists
    ok(/class="tk-a"/.test(html) && /class="tk-b"/.test(html) && /prefs\.digits/.test(html), 'a filled circle and a ring, with an option for 1 and 0');
    // dark values for the symbols, once for the system theme and once for the chosen one, identical
    const auto = html.match(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/);
    const fixed = html.match(/:root\[data-theme="dark"\] \{([^}]*)\}/);
    const norm = (s) => s.replace(/\s+/g, ' ').trim();
    ok(!!auto && !!fixed && norm(auto[1]) === norm(fixed[1]) && /--tk-a/.test(fixed[1]) && /--tk-b/.test(fixed[1]), 'dark symbol colours are given for the system theme and the chosen one, with the same values');
    // every string in every language
    const keys = [...new Set((html.match(/\n {8}(tk[A-Za-z0-9]+|tut[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 20, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 15 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    const need = { tkHinted: ['{r}', '{c}', '{s}'] };
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(Object.keys(need).every((k) => perLang(k).length === LOCALE_CODES.length && perLang(k).every((s) => need[k].every((p) => s.indexOf(p) >= 0))), 'tkHinted keeps its {r}, {c}, {s} placeholders in all 14 languages');
    // awards
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['tk-win', 'tk-big', 'tk-pure', 'tk-daily'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /tk: 'takuzu'/.test(core), 'the four awards are in the core, the texts and unlocked by the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((p) => LOCALE_CODES.every((l) => new RegExp('[ {]' + p + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const titles = ids.map((id) => (row(id).match(/ en: '([^']+)'/) || [])[1]);
    ok(titles.every(Boolean) && titles.every((t) => awards.split("en: '" + t + "'").length === 2), 'the English award titles are used by no other award');
  }

  return { testRules, testConflicts, testLogic, testGenerator, testBot, testPlay, testSave, testPage };
};
