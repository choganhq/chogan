'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const E = loadEngine('kakuro', 'KakuroEngineFactory');
  const html = fs.readFileSync(path.join(ROOT, 'www/games/kakuro/index.html'), 'utf8');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // An independent solver, written from the rules and not from the engine: it reads the runs off the board itself
  // (a white cell after a dark one starts a run) and fills cells in reading order, counting complete answers up to `limit`.
  function refSolve(p, limit) {
    const n = p.n, cells = [], hr = {}, vr = {}, runs = [];
    for (let i = 0; i < n * n; i++) {
      if (p.b[i]) continue;
      const r = Math.floor(i / n), c = i % n;
      if (c > 0 && p.b[i - 1]) { const cs = []; for (let k = c; k < n && !p.b[r * n + k]; k++) cs.push(r * n + k); runs.push({ cs, sum: p.rc[i - 1], used: 0, left: cs.length, total: 0 }); cs.forEach((x) => { hr[x] = runs.length - 1; }); }
      if (r > 0 && p.b[i - n]) { const cs = []; for (let k = r; k < n && !p.b[k * n + c]; k++) cs.push(k * n + c); runs.push({ cs, sum: p.dc[i - n], used: 0, left: cs.length, total: 0 }); cs.forEach((x) => { vr[x] = runs.length - 1; }); }
      cells.push(i);
    }
    const g = new Array(n * n).fill(0);
    let count = 0, first = null;
    // can the run still reach its sum with `left` more distinct digits?
    function feasible(R) {
      const need = R.sum - R.total;
      if (R.left === 0) return need === 0;
      const free = []; for (let d = 1; d <= 9; d++) if (!(R.used & (1 << d))) free.push(d);
      if (free.length < R.left) return false;
      let lo = 0, hi = 0;
      for (let k = 0; k < R.left; k++) { lo += free[k]; hi += free[free.length - 1 - k]; }
      return need >= lo && need <= hi;
    }
    function go(k) {
      if (count >= limit) return;
      if (k === cells.length) { count++; if (!first) first = g.slice(); return; }
      const i = cells[k], H = runs[hr[i]], V = runs[vr[i]];
      for (let d = 1; d <= 9; d++) {
        if (p.giv[i] && p.giv[i] !== d) continue;
        if ((H.used | V.used) & (1 << d)) continue;
        H.used |= 1 << d; V.used |= 1 << d; H.total += d; V.total += d; H.left--; V.left--; g[i] = d;
        if (feasible(H) && feasible(V)) go(k + 1);
        H.used &= ~(1 << d); V.used &= ~(1 << d); H.total -= d; V.total -= d; H.left++; V.left++; g[i] = 0;
        if (count >= limit) return;
      }
    }
    go(0);
    return { count, first };
  }
  // A 3x3 board worked out by hand: whites are the 2x2 block at the bottom right. Rows add to 3 and 7, columns to 4 and 6.
  const HAND = () => ({ n: 3, b: [1, 1, 1, 1, 0, 0, 1, 0, 0], rc: [0, 0, 0, 3, 0, 0, 7, 0, 0], dc: [0, 4, 6, 0, 0, 0, 0, 0, 0], giv: new Array(9).fill(0), sol: [0, 0, 0, 0, 1, 2, 0, 3, 4] });
  // Rows and columns both 3: two answers, 1 2 / 2 1 and 2 1 / 1 2
  const TWIN = () => ({ n: 3, b: [1, 1, 1, 1, 0, 0, 1, 0, 0], rc: [0, 0, 0, 3, 0, 0, 3, 0, 0], dc: [0, 3, 3, 0, 0, 0, 0, 0, 0], giv: new Array(9).fill(0), sol: [0, 0, 0, 0, 1, 2, 0, 2, 1] });

  // the same seeds for every group so a failure can be replayed
  const SEEDS = { 5: 24, 6: 24, 7: 18, 8: 12, 9: 8 };
  const made = {};
  function sample(n) {
    if (made[n]) return made[n];
    const out = [];
    for (let s = 1; s <= SEEDS[n]; s++) out.push({ seed: s * 7919 + n, p: E.make(E.rng(s * 7919 + n), n) });
    return (made[n] = out);
  }

  function testRules() {
    head('Kakuro: the rules, worked out by hand');
    ok(eq(E.SIZES, [5, 6, 7, 8, 9]), 'five sizes: 5 to 9');
    const h = HAND();
    ok(eq(E.runsOf(h.b, 3).map((r) => [r.dir, r.clue, r.cells]).sort(), [[0, 3, [4, 5]], [0, 6, [7, 8]], [1, 1, [4, 7]], [1, 2, [5, 8]]].sort()), 'the runs are found: two across, two down, each named by the cell before it');
    ok(E.check(h, h.sol), 'the hand-worked answer is accepted');
    const bad = (f) => { const g = h.sol.slice(); f(g); return !E.check(h, g); };
    ok(bad((g) => { g[4] = 2; }), 'a wrong sum is refused');
    ok(bad((g) => { g[4] = 2; g[5] = 1; g[7] = 3; g[8] = 4; }), 'a column that adds up wrongly is refused');
    ok(bad((g) => { g[5] = 0; }), 'an empty white cell is refused');
    ok(bad((g) => { g[1] = 1; }), 'a digit in a dark cell is refused');
    ok(bad((g) => { g[4] = 10; }), 'a digit above 9 is refused');
    const dupe = { n: 3, b: h.b, rc: [0, 0, 0, 4, 0, 0, 7, 0, 0], dc: [0, 4, 6, 0, 0, 0, 0, 0, 0], giv: h.giv, sol: [0, 0, 0, 0, 2, 2, 0, 2, 5] };
    ok(!E.check(dupe, dupe.sol), 'a repeated digit in a run is refused even when the sum fits (2 + 2 = 4)');
    const C = E.combos();
    ok(eq(C[2][4], [5]) && eq(C[2][17], [0b110000000]) && C[2][3].length === 1 && C[3][6].length === 1 && C[9][45].length === 1 && !C[2][2] && C[2][10].length === 4, 'the digit sets for a sum: 4 over two cells is only 1 and 3, 45 over nine is all nine digits');
    // the independent counter agrees with the hand count on a unique and an ambiguous board
    ok(refSolve(h, 5).count === 1 && E.solve(h, 5, 10000).count === 1, 'the hand board has exactly one answer, by both solvers');
    const tw = TWIN();
    ok(refSolve(tw, 5).count === 2 && E.solve(tw, 5, 10000).count === 2, 'the twin board has exactly two answers, by both solvers');
    ok(E.solve(tw, 1, 10000).count === 1, 'the solver stops at the limit it is given');
  }

  function testConflicts() {
    head('Kakuro: mistake marks');
    const S = E.newGame(HAND());
    ok(Object.keys(E.conflicts(S)).length === 0, 'an empty board has no conflicts');
    E.set(S, 4, 1);
    ok(Object.keys(E.conflicts(S)).length === 0, 'a lone digit that fits is not marked');
    E.set(S, 5, 1);
    ok(eq(Object.keys(E.conflicts(S)).sort(), ['4', '5']), 'a repeat in a run marks both digits');
    E.set(S, 5, 2); E.set(S, 7, 9);
    ok(E.conflicts(S)[7] === 1 && E.conflicts(S)[4] === 1, 'a digit that pushes a column over its sum is marked with the others in that run');
    E.set(S, 7, 3); E.set(S, 8, 6);
    ok(E.conflicts(S)[8] === 1 && E.conflicts(S)[7] === 1 && !E.solved(S), 'a full run with the wrong sum is marked, and the board is not solved');
    ok(Object.keys(E.conflicts(E.newGame(HAND()))).length === 0, 'a fresh board starts clean');
  }

  function testGenerator() {
    head('Kakuro: every generated board has exactly one answer');
    let total = 0, maxGiv = 0;
    for (const n of E.SIZES) {
      const list = sample(n);
      ok(list.length === SEEDS[n] && list.every((x) => x.p), n + '×' + n + ': every seed gives a board (' + list.length + ')');
      let uniq = 0, same = 0, shape = 0, clues = 0;
      for (const { seed, p } of list) {
        const r = refSolve(p, 2);
        if (r.count === 1) uniq++;
        if (r.count === 1 && eq(r.first, p.sol.map((v, i) => p.b[i] ? 0 : v))) same++;
        // every run: 2 to 9 cells, the sum is the digits of the stored answer, no repeat
        const runs = E.runsOf(p.b, n);
        if (runs.length && runs.every((run) => run.cells.length >= 2 && run.cells.length <= 9)) shape++;
        if (E.check(p, p.sol)) clues++;
        maxGiv = Math.max(maxGiv, p.giv.filter(Boolean).length / Math.max(1, p.b.filter((x) => !x).length));
        total++;
      }
      ok(uniq === list.length, n + '×' + n + ': the independent solver finds exactly one answer on all ' + list.length + ' boards (' + uniq + ')');
      ok(same === list.length, n + '×' + n + ': that answer is the one the generator stored');
      ok(shape === list.length && clues === list.length, n + '×' + n + ': every run is 2 to 9 cells and the clues match the stored answer');
    }
    ok(total >= 80, 'boards checked: ' + total);
    ok(maxGiv <= 0.5, 'the ready-filled cells stay a minority of the white cells (' + (maxGiv * 100).toFixed(0) + '% at most)');
    const a = E.make(E.rng(123), 7), b = E.make(E.rng(123), 7), c = E.make(E.rng(124), 7);
    ok(eq(a, b) && !eq(a.sol, c.sol), 'a seed gives the same board every time, and another seed another board');
    // the daily puzzle is one fixed size: seeds standing in for a month of days
    let dailyOk = 0;
    for (let d = 1; d <= 30; d++) { const p = E.make(E.rng(d * 104729), 7); if (p && refSolve(p, 2).count === 1) dailyOk++; }
    ok(dailyOk === 30, 'thirty daily-sized seeds all give a unique 7×7 board (' + dailyOk + ')');
  }

  // A player who knows the answer only through the rules: enters each digit through the engine, some as notes first
  function play(p, useNotes) {
    const S = E.newGame(p), sol = refSolve(p, 2).first;
    const whites = [];
    for (let i = 0; i < S.b.length; i++) if (!S.b[i] && !S.giv[i]) whites.push(i);
    let earlyWin = false;
    whites.forEach((i, k) => {
      if (useNotes && k % 3 === 0) { E.note(S, i, sol[i]); E.note(S, i, sol[i] % 9 + 1); }
      E.set(S, i, sol[i]);
      if (k < whites.length - 1 && E.solved(S)) earlyWin = true;
    });
    return { S, earlyWin };
  }
  function testBot() {
    head('Kakuro: a player who solves every board by the rules');
    let won = 0, all = 0, early = 0, notesLeft = 0;
    for (const n of E.SIZES) for (const { p } of sample(n).slice(0, 6)) {
      all++;
      const r = play(p, true);
      if (E.solved(r.S)) won++;
      if (r.earlyWin) early++;
      if (r.S.notes.some(Boolean)) notesLeft++;
      if (!E.valid(r.S)) { all += 1000; }
    }
    ok(all >= 30 && won === all, 'the bot solves every generated board (' + won + ' of ' + all + ')');
    ok(early === 0, 'a board is never counted solved before its last cell');
    ok(notesLeft === 0, 'writing a digit clears the pencil marks of its cell');
    // a player with only the hint button also finishes, and earns the lowest star count
    const p = sample(6)[0].p, S = E.newGame(p);
    let guard = 0;
    while (!E.solved(S) && guard++ < 200) E.useHint(S, E.hint(S, -1));
    ok(E.solved(S) && S.hints === p.b.filter((x, i) => !x && !p.giv[i]).length && E.stars(S) === 1, 'hints alone finish a board, one cell each, and score one star');
  }

  function testPlay() {
    head('Kakuro: notes, undo, restart, hints, stars');
    const p = sample(6)[0].p, S = E.newGame(p), sol = p.sol;
    const w = []; for (let i = 0; i < S.b.length; i++) if (!S.b[i] && !S.giv[i]) w.push(i);
    const [a, b] = [w[0], w[1]];
    ok(!E.set(S, 0, 5) && !E.note(S, 0, 5) && S.moves === 0, 'a dark cell takes neither a digit nor a note');
    ok(E.note(S, a, 3) && S.notes[a] === 4 && E.note(S, a, 3) && S.notes[a] === 0, 'a note turns on and off');
    ok(E.note(S, a, 1) && E.note(S, a, 9) && S.notes[a] === (1 | 256), 'notes keep several digits as bits');
    ok(E.set(S, a, sol[a]) && S.grid[a] === sol[a] && S.notes[a] === 0, 'a digit replaces the notes of its cell');
    ok(!E.note(S, a, 4), 'a filled cell takes no notes');
    ok(!E.set(S, a, sol[a]) && !E.set(S, b, 10) && !E.set(S, b, -1) && !E.set(S, b, 1.5), 'the same digit again, 0 outside 0 to 9 and fractions change nothing');
    // a placed digit clears the same digit from the notes of the cells that share a run
    const peer = E.peersOf(S, a).filter((i) => !S.giv[i] && !S.grid[i])[0];
    E.note(S, peer, sol[a]);
    const before = S.notes[peer];
    const t = S.moves;
    E.set(S, a, 0); E.set(S, a, sol[a]);
    ok(S.notes[peer] === (before & ~(1 << (sol[a] - 1))) && S.moves === t + 2, 'a digit placed removes itself from the notes of its run mates');
    ok(E.undo(S) && S.grid[a] === 0 && S.notes[peer] === before, 'undo gives the digit and the run mates\' notes back');
    ok(E.undo(S) && E.undo(S) && E.undo(S) && E.undo(S), 'undo steps back through each move');
    ok(!E.undo(E.newGame(p)), 'undo does nothing on a fresh board');
    // a given cell never changes
    const gi = p.giv.findIndex(Boolean);
    if (gi >= 0) ok(!E.set(S, gi, 0) && !E.note(S, gi, 1) && S.grid[gi] === p.giv[gi], 'a ready-filled cell cannot be changed');
    else ok(true, 'this board has no ready-filled cell');
    // restart
    E.set(S, a, sol[a]); E.note(S, b, 2);
    ok(E.restart(S) && eq(S.grid, p.giv) && S.notes.every((x) => x === 0) && S.hist.length === 0 && !E.restart(S), 'restart clears digits, notes and history, and does nothing twice');
    // hints
    const S2 = E.newGame(p);
    const wrongDigit = sol[a] % 9 + 1;
    E.set(S2, a, wrongDigit);
    let h = E.hint(S2, b);
    ok(h.kind === 'fix' && h.idx === a && h.v === sol[a], 'a hint corrects a wrong digit first');
    ok(E.useHint(S2, h) && S2.grid[a] === sol[a] && S2.hints === 1 && S2.hinted[a] === 1, 'using it fills the cell and counts one hint');
    ok(!E.set(S2, a, 0) && S2.grid[a] === sol[a], 'a hinted cell is locked');
    h = E.hint(S2, b);
    ok(h.kind === 'pick' && h.idx === b && h.v === sol[b], 'with a cell selected the hint fills that cell');
    ok(E.stars(S2) === 2 && E.stars(E.newGame(p)) === 3, 'stars: none used is three, one or two is two');
    const S3 = E.newGame(p); S3.hints = 3;
    ok(E.stars(S3) === 1, 'three or more hints is one star');
    // the hint's digit is always the answer's digit
    let allRight = true;
    for (const { p: q } of sample(7).slice(0, 5)) {
      const Q = E.newGame(q);
      for (let k = 0; k < 6; k++) { const hh = E.hint(Q, -1); if (!hh || hh.v !== q.sol[hh.idx] || q.b[hh.idx]) allRight = false; else E.useHint(Q, hh); }
    }
    ok(allRight, 'every hint names a white cell and the answer\'s digit');
    // history stays bounded so a save stays small
    const S4 = E.newGame(sample(9)[0].p), w4 = []; for (let i = 0; i < S4.b.length; i++) if (!S4.b[i] && !S4.giv[i]) w4.push(i);
    for (let k = 0; k < 800; k++) E.note(S4, w4[k % w4.length], k % 9 + 1);
    ok(S4.hist.length <= 300 && E.valid(S4) && JSON.stringify(S4).length < 20000, 'a long game keeps its history capped and its save under 20 KB (' + JSON.stringify(S4).length + ' bytes)');
  }

  function testSave() {
    head('Kakuro: saved games');
    const p = sample(8)[0].p, S = E.newGame(p, '2026-12-19');
    ok(E.valid(S), 'a fresh game is a valid save');
    const rt = JSON.parse(JSON.stringify(S));
    ok(E.valid(rt) && eq(rt, S), 'a saved game survives JSON');
    const broke = (f) => { const x = JSON.parse(JSON.stringify(S)); f(x); return !E.valid(x); };
    ok(broke((x) => { x.n = 4; }) && broke((x) => { x.n = 10; }) && broke((x) => { x.n = '8'; }), 'a size outside 5 to 9 is refused');
    ok(broke((x) => { x.grid.pop(); }) && broke((x) => { x.sol = null; }) && broke((x) => { delete x.notes; }), 'a short or missing array is refused');
    ok(broke((x) => { x.grid[x.b.indexOf(0)] = 10; }) && broke((x) => { x.notes[x.b.indexOf(0)] = 512; }), 'a digit above 9 or notes above 511 are refused');
    ok(broke((x) => { x.grid[0] = 3; }) && broke((x) => { x.b[0] = 0; }), 'a digit in a dark cell, or a white corner, is refused');
    ok(broke((x) => { const i = x.b.indexOf(0); x.sol[i] = x.sol[i] % 9 + 1; }), 'an answer that does not match the clues is refused');
    ok(broke((x) => { x.rc[x.rc.findIndex((v) => v > 0)] = 3; }), 'a clue changed so it no longer fits the answer is refused');
    ok(broke((x) => { x.hist = new Array(400).fill([x.b.indexOf(0), 0, 0, 0, []]); }) && broke((x) => { x.hist = [[0, 0, 0, 0, []]]; }) && broke((x) => { x.moves = -1; }), 'a long, or damaged history, or a negative count is refused');
    ok(!E.valid(null) && !E.valid('x') && !E.valid({}) && !E.valid([]) && !E.valid(undefined), 'junk is refused');
    ok(broke((x) => { x.daily = { a: 1 }; }), 'a daily marker that is not a string is refused');
    ok(sample(5).every((x) => E.valid(E.newGame(x.p))) && sample(9).every((x) => E.valid(E.newGame(x.p))), 'fresh games of the smallest and the largest size are valid');
  }

  function testPage() {
    head('Kakuro: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'kakuro');
    ok(!!gm && gm.cat === 'puzzle' && gm.people === 1 && gm.path === 'games/kakuro/index.html', 'Kakuro is listed as a one-player puzzle');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'kakuro').length === 1, 'it is listed once');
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
    const others = games.filter((g) => g.id !== 'kakuro');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE ≥ 15 from puzzles (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and ≥ 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/kakuro/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now/.test(html), 'no direct storage, history, network, interval or wall clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html) && /ctx\.store\.set\('prefs'/.test(html), 'a tutorial, autosave, load and the settings kept');
    ok(/C\.daily\('kakuro'/.test(html) && /C\.stats\.daily\('kakuro'/.test(html) && /dailyDone\('kakuro'/.test(html), 'the daily puzzle is seeded by the day, recorded and checked for a repeat');
    ok(!/color-mix|:has\(|@layer/.test(html), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(html.slice(html.indexOf('ENGINE START'), html.indexOf('ENGINE END'))), 'the engine block does not touch the page');
    ok(!/C\.feedback\('bad'\)/.test(html) && /if \(prefs\.errors && bad\[cur\] && S\.grid\[cur\]\) C\.ui\.shake\(box\)/.test(html), 'a tap never plays the "bad" sound, and the shake only fires when mistakes are shown');
    ok(/prefs\.errors && bad\[i\]/.test(html) && /prefs\.errors && !ended && Object\.keys\(bad\)/.test(html), 'marks and the mistake line both depend on the setting');
    ok(/class="kk-black"/.test(html) && /kk-diag/.test(html) && /kkNotes/.test(html) && /toggleNotes/.test(html) && /kk-pad/.test(html), 'dark clue cells, a digit pad and a notes switch');
    const auto = html.match(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/);
    const fixed = html.match(/:root\[data-theme="dark"\] \{([^}]*)\}/);
    const norm = (s) => s.replace(/\s+/g, ' ').trim();
    ok(!!auto && !!fixed && norm(auto[1]) === norm(fixed[1]) && /--kk-clue:/.test(fixed[1]), 'dark clue colours are given for the system theme and the chosen one, with the same values');
    const keys = [...new Set((html.match(/\n {8}(kk[A-Za-z0-9]+|tut[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 20, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 15 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(perLang('kkHinted').length === LOCALE_CODES.length && perLang('kkHinted').every((s) => ['{r}', '{c}', '{d}'].every((x) => s.indexOf(x) >= 0)), 'kkHinted keeps its {r}, {c}, {d} placeholders in all 14 languages');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['kak-win', 'kak-big', 'kak-pure', 'kak-daily'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /kak: 'kakuro'/.test(core), 'the four awards are in the core, the texts and unlocked by the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((q) => LOCALE_CODES.every((l) => new RegExp('[ {]' + q + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const titles = ids.map((id) => (row(id).match(/ en: '([^']+)'/) || [])[1]);
    ok(titles.every(Boolean) && titles.every((t) => awards.split("en: '" + t + "'").length === 2), 'the English award titles are used by no other award');
  }

  return { testRules, testConflicts, testGenerator, testBot, testPlay, testSave, testPage };
};
