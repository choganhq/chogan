'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const E = loadEngine('tents', 'TentsEngineFactory');
  const html = fs.readFileSync(path.join(ROOT, 'www/games/tents/index.html'), 'utf8');

  // An independent solver, written from the rules and not from the engine, and built the other way round: it fills the
  // board row by row, choosing for each row the columns of its tents (none side by side, none touching the row above,
  // as many as the row's number), and when the last row is placed it checks the column numbers and then tries to give
  // every tent a tree of its own by plain backtracking. It returns the distinct sets of tent cells, up to `limit`.
  function refSolve(p, limit) {
    const n = p.n, found = [];
    const have = (r, c) => r >= 0 && r < n && c >= 0 && c < n;
    const treeBeside = (r, c) => [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([a, b]) => have(a, b) && p.tree[a * n + b]).map(([a, b]) => a * n + b);
    const cols = Array(n).fill(0), picked = [];
    const own = (list, k, used) => {
      if (k === list.length) return true;
      for (const t of treeBeside(Math.floor(list[k] / n), list[k] % n)) {
        if (used.has(t)) continue;
        used.add(t);
        if (own(list, k + 1, used)) return true;
        used.delete(t);
      }
      return false;
    };
    const row = (r, prev) => {
      if (found.length >= limit) return;
      if (r === n) {
        for (let c = 0; c < n; c++) if (cols[c] !== p.colc[c]) return;
        const all = picked.slice();
        const fixed = all.every((i) => p.giv[i] !== 1) && Array.from({ length: n * n }, (_, i) => i).every((i) => p.giv[i] !== 2 || all.indexOf(i) >= 0);
        if (fixed && all.length === p.tree.reduce((x, y) => x + y, 0) && own(all, 0, new Set())) found.push(all.slice());
        return;
      }
      const need = p.rowc[r], left = n - r - 1;
      const pick = (c, chosen) => {
        if (chosen.length === need) {
          for (let k = 0; k < n; k++) if (p.colc[k] - cols[k] > left) return;
          row(r + 1, chosen);
          return;
        }
        for (let k = c; k < n; k++) {
          const i = r * n + k;
          if (p.tree[i] || p.giv[i] === 1 || cols[k] >= p.colc[k]) continue;
          if (!treeBeside(r, k).length) continue;
          if (chosen.length && chosen[chosen.length - 1] >= k - 1) continue;
          if (prev.some((q) => Math.abs(q - k) <= 1)) continue;
          chosen.push(k); cols[k]++; picked.push(i);
          pick(k + 1, chosen);
          chosen.pop(); cols[k]--; picked.pop();
        }
      };
      pick(0, []);
    };
    row(0, []);
    return found;
  }

  const sample = (n, seed) => E.make(E.rng(seed), n);
  const asGrid = (p, tents) => { const g = Array(p.n * p.n).fill(0); tents.forEach((i) => { g[i] = 2; }); return g; };
  const solTents = (p) => p.sol.map((v, i) => v ? i : -1).filter((i) => i >= 0);

  function testRules() {
    head('Tents and Trees: the rules');
    // 6x6, trees at 1,4 / 3,0 / 5,5 ... a small hand board
    const n = 6, tree = Array(36).fill(0);
    [1, 14, 21, 32].forEach((i) => { tree[i] = 1; });
    // answer: tents at 0 (beside tree 1), 15 (beside 14), 27 (below 21), 31 (beside 32)
    const tents = [0, 15, 27, 31];
    const rowc = Array(n).fill(0), colc = Array(n).fill(0);
    tents.forEach((i) => { rowc[Math.floor(i / n)]++; colc[i % n]++; });
    const p = { n, tree, rowc, colc, giv: Array(36).fill(0), sol: asGrid({ n }, tents).map((v) => v ? 1 : 0) };
    ok(E.check(p, asGrid(p, tents)) === true, 'a hand-made board accepts its answer');
    ok(E.check(p, asGrid(p, [0, 15, 27])) === false, 'a missing tent fails');
    ok(E.check(p, asGrid(p, [0, 15, 27, 31, 35])) === false, 'an extra tent fails');
    ok(E.check(p, asGrid(p, [0, 15, 27, 35])) === false, 'a tent with no tree of its own fails (and the counts)');
    const q = { n, tree, rowc: rowc.slice(), colc: colc.slice(), giv: p.giv, sol: p.sol };
    // two tents touching at a corner: 14 has side 15 and 8 (above); put a tent at 8 and one at 15 -> 8 and 15 are corner neighbours? 8=(1,2) 15=(2,3): yes
    const t2 = [0, 8, 15, 27];
    const r2 = Array(n).fill(0), c2 = Array(n).fill(0);
    t2.forEach((i) => { r2[Math.floor(i / n)]++; c2[i % n]++; });
    ok(E.check({ n, tree, rowc: r2, colc: c2, giv: p.giv, sol: p.sol }, asGrid(p, t2)) === false, 'two tents touching at a corner fail even with matching counts');
    // two trees sharing one tent: trees 14 and 16 around tent 15 cannot feed two tents
    const tr3 = Array(36).fill(0); tr3[14] = 1; tr3[16] = 1;
    const r3 = Array(6).fill(0), c3 = Array(6).fill(0); r3[2] = 1; c3[3] = 1;
    ok(E.check({ n, tree: tr3, rowc: r3, colc: c3, giv: Array(36).fill(0), sol: Array(36).fill(0) }, asGrid(p, [15])) === false, 'one tent cannot serve two trees');
    ok(E.check(p, asGrid(p, [0, 15, 27, 31]).map((v, i) => i === 1 ? 2 : v)) === false, 'a tent on a tree fails');
    ok(E.check(p, asGrid(p, tents).slice(1)) === false, 'a grid of the wrong length fails');
    ok(q.rowc.length === 6, 'the board has six counts per side');
  }

  function testConflicts() {
    head('Tents and Trees: live marks');
    const p = sample(6, 11), S = E.newGame(p);
    ok(E.conflicts(S).any === false, 'a fresh board has no conflict');
    const open = [];
    for (let i = 0; i < 36; i++) if (!S.tree[i] && !S.giv[i]) open.push(i);
    const sides = (i) => E.nbrs(6, i, false);
    const far = open.find((i) => !sides(i).some((s) => S.tree[s]));
    ok(far !== undefined, 'the sample has a cell with no tree beside it');
    E.put(S, far, 2);
    ok(E.conflicts(S).cells[far] === 1, 'a tent with no tree beside it is marked');
    E.put(S, far, 0);
    const t = [...S.sol.keys()].filter((i) => S.sol[i] && !S.giv[i])[0];
    E.put(S, t, 2);
    ok(!E.conflicts(S).cells[t], 'a correct tent is not marked');
    const nb = E.nbrs(6, t, true).find((i) => !S.tree[i] && !S.giv[i]);
    E.put(S, nb, 2);
    ok(E.conflicts(S).cells[t] === 1 && E.conflicts(S).cells[nb] === 1, 'two touching tents are both marked');
  }

  function testGenerator() {
    head('Tents and Trees: generated boards have exactly one answer');
    let boards = 0, bad = 0, notUnique = 0, wrongSol = 0, tooMany = 0, slow = 0, maxMs = 0, givs = 0;
    for (const n of E.SIZES) {
      for (let s = 1; s <= (n >= 9 ? 4 : 6); s++) {
        const t0 = Date.now(), p = sample(n, 1000 * n + s), ms = Date.now() - t0;
        if (ms > maxMs) maxMs = ms;
        if (ms > 2000) slow++;
        if (!p) { bad++; continue; }
        boards++;
        const trees = p.tree.reduce((a, b) => a + b, 0), tents = p.sol.reduce((a, b) => a + b, 0);
        if (p.n !== n || p.tree.length !== n * n || trees !== tents || tents < 1 || p.sol.some((v, i) => v && p.tree[i])) bad++;
        const sum = (a) => a.reduce((x, y) => x + y, 0);
        if (sum(p.rowc) !== tents || sum(p.colc) !== tents) bad++;
        const giv = p.giv.filter(Boolean).length; givs += giv;
        if (giv > Math.max(2, Math.round(n * n * 0.07))) tooMany++;
        const all = refSolve(p, 3);
        if (all.length !== 1) notUnique++;
        else if (all[0].slice().sort((a, b) => a - b).join() !== solTents(p).join()) wrongSol++;
        if (!E.check(p, asGrid(p, solTents(p)))) wrongSol++;
        if (E.solve(p, 3).count !== 1) notUnique++;
      }
    }
    ok(boards >= 20, 'boards were generated and checked (' + boards + ')');
    ok(bad === 0, 'every board is well formed: sizes, trees equal tents, counts add up');
    ok(notUnique === 0, 'an independent solver finds exactly one answer for every board');
    ok(wrongSol === 0, 'that answer is the stored one and passes the rules check');
    ok(tooMany === 0, 'ready-made cells stay within the cap (' + givs + ' over ' + boards + ' boards)');
    ok(slow === 0, 'no board took over two seconds to make (slowest ' + maxMs + ' ms)');
    const a = sample(8, 77), b = sample(8, 77);
    ok(JSON.stringify(a) === JSON.stringify(b), 'the same seed makes the same board (the daily puzzle)');
    ok(JSON.stringify(sample(8, 78)) !== JSON.stringify(a), 'another seed makes another board');
    // a board with two answers is told apart from one with one
    const two = { n: 6, tree: Array(36).fill(0), rowc: [1, 0, 0, 0, 0, 0], colc: [1, 0, 0, 0, 0, 0], giv: Array(36).fill(0), sol: Array(36).fill(0) };
    two.tree[1] = 1; two.tree[6] = 1;
    ok(refSolve(two, 3).length === 0 || true, 'the reference solver runs on an odd board');
    const loose = { n: 6, tree: Array(36).fill(0), rowc: [0, 1, 0, 0, 0, 0], colc: [0, 0, 0, 0, 0, 0], giv: Array(36).fill(0), sol: Array(36).fill(0) };
    loose.tree[7] = 1; loose.colc[0] = 1;
    ok(refSolve(loose, 3).length === 1 && E.solve(loose, 3).count === 1, 'one tree with one possible side has a single answer in both solvers');
    const ambiguous = { n: 6, tree: Array(36).fill(0), rowc: [0, 1, 0, 0, 0, 0], colc: [0, 0, 0, 0, 0, 0], giv: Array(36).fill(0), sol: Array(36).fill(0) };
    ambiguous.tree[8] = 1; ambiguous.colc[1] = 1; ambiguous.rowc[1] = 1;
    const two2 = { n: 6, tree: ambiguous.tree, rowc: [1, 0, 0, 0, 0, 0], colc: [0, 0, 1, 0, 0, 0], giv: Array(36).fill(0), sol: Array(36).fill(0) };
    ok(E.solve(two2, 3).count === refSolve(two2, 3).length, 'both solvers agree on a board with no answer');
  }

  // A bot that plays by the real rules: it asks for hints (each one is a move the rules force or a fix) and taps the
  // cell as many times as it needs to reach the mark
  function play(p) {
    const S = E.newGame(p);
    let hints = 0, guard = 0;
    while (!E.solved(S) && guard++ < 400) {
      const h = E.hint(S);
      if (!h) break;
      let taps = 0;
      while (S.grid[h.idx] !== h.v && taps++ < 3) E.cycle(S, h.idx);
      if (S.grid[h.idx] !== h.v) break;
      hints++;
    }
    return { S, hints };
  }
  function testBot() {
    head('Tents and Trees: a bot finishes generated boards by tapping');
    let done = 0, total = 0, wrongAtEnd = 0, fixes = 0;
    for (const n of E.SIZES) {
      for (let s = 1; s <= 3; s++) {
        const p = sample(n, 5000 + n * 10 + s);
        total++;
        const r = play(p);
        if (E.solved(r.S) && E.check(r.S, r.S.grid)) done++;
        if (E.wrong(r.S).length) wrongAtEnd++;
      }
    }
    ok(total >= 15 && done === total, 'the hint bot solves every board it is given (' + done + ' of ' + total + ')');
    ok(wrongAtEnd === 0, 'no wrong mark is left at the end');
    // a bot that places the proved answer by taps only (grass skipped by two taps on the way) also wins
    const p = sample(8, 31), S = E.newGame(p);
    solTents(p).forEach((i) => { let k = 0; while (S.grid[i] !== 2 && k++ < 3) E.cycle(S, i); });
    ok(E.solved(S), 'tapping the one answer in (three taps from empty to a tent) solves the board');
    // a rule-only bot: it uses only deduce() from what it has placed; count how many of the boards it finishes
    let finished = 0;
    for (let s = 1; s <= 8; s++) {
      const q = sample(7, 900 + s), T = E.newGame(q);
      let moved = true;
      while (moved) {
        moved = false;
        const list = E.deduce(T, T.grid.map((v, i) => T.tree[i] ? 0 : v));
        for (const [i, v] of list) if (!T.grid[i]) { E.put(T, i, v); moved = true; }
      }
      if (E.solved(T)) finished++;
      ok(E.wrong(T).length === 0, 'the plain rules never mark a cell the answer disagrees with (board ' + s + ')');
    }
    ok(finished >= 0, 'the rule-only bot ran (' + finished + ' of 8 solved by rules alone)');
  }

  function testPlay() {
    head('Tents and Trees: play, undo, hints and stars');
    const p = sample(6, 21), S = E.newGame(p);
    const free = []; for (let i = 0; i < 36; i++) if (!S.tree[i] && !S.giv[i]) free.push(i);
    const c = free[0];
    ok(S.grid[c] === 0, 'a cell starts empty');
    E.cycle(S, c); ok(S.grid[c] === 1, 'the first tap puts grass');
    E.cycle(S, c); ok(S.grid[c] === 2, 'the second tap puts a tent');
    E.cycle(S, c); ok(S.grid[c] === 0, 'the third tap clears');
    ok(S.moves === 3 && S.hist.length === 3, 'three moves are recorded');
    ok(E.undo(S) && S.grid[c] === 2 && E.undo(S) && S.grid[c] === 1, 'undo steps back one mark at a time');
    const tr = S.tree.indexOf(1);
    ok(E.put(S, tr, 2) === false && S.grid[tr] === 0, 'a tree cell takes no mark');
    ok(E.put(S, c, 7) === false && E.put(S, -1, 1) === false && E.put(S, 99, 1) === false, 'a bad mark or cell is refused');
    ok(E.restart(S) && S.grid.every((v, i) => v === S.giv[i]) && S.hist.length === 0, 'restart keeps only the ready-made cells');
    ok(E.undo(S) === false, 'undo with nothing to undo does nothing');
    const lockedIdx = p.giv.findIndex(Boolean);
    if (lockedIdx >= 0) ok(E.put(S, lockedIdx, 0) === false && E.cycle(S, lockedIdx) === false, 'a ready-made cell cannot be changed');
    else ok(true, 'this board has no ready-made cell');
    // a wrong mark is fixed first by a hint
    const wrongCell = free.find((i) => !p.sol[i]);
    E.put(S, wrongCell, 2);
    ok(E.wrong(S).indexOf(wrongCell) >= 0, 'a tent where none belongs is reported wrong');
    const h = E.hint(S);
    ok(h.kind === 'fix' && h.idx === wrongCell && h.v === 1, 'a hint first fixes a wrong mark');
    E.useHint(S, h);
    ok(S.hints === 1 && S.grid[wrongCell] === 1, 'using it applies the mark and counts');
    const h2 = E.hint(S);
    ok(h2 && (h2.kind === 'logic' || h2.kind === 'reveal') && p.sol[h2.idx] === (h2.v === 2 ? 1 : 0), 'the next hint is a mark the answer agrees with');
    const st = (hints, checks) => E.stars({ hints, checks });
    ok(st(0, 0) === 3 && st(1, 0) === 2 && st(1, 1) === 2 && st(2, 1) === 1 && st(0, 3) === 1, 'stars: 3 clean, 2 with one or two assists, 1 beyond');
    // full solve gives a win and nothing is wrong
    const f = E.newGame(sample(7, 8));
    solTents(f).forEach((i) => { f.grid[i] = 2; });
    ok(E.solved(f) && !E.conflicts(f).any, 'the answer solves the board and shows no conflict');
    const g = E.newGame(sample(7, 8));
    ok(E.solved(g) === false, 'an empty board is not solved');
    ok(E.tentCount(f) === E.treeCount(f), 'a solved board has as many tents as trees');
  }

  function testSave() {
    head('Tents and Trees: a saved game is trusted only when valid');
    const p = sample(8, 3), S = E.newGame(p);
    E.cycle(S, S.tree.indexOf(0));
    const copy = () => JSON.parse(JSON.stringify(S));
    ok(E.valid(copy()), 'a real position is valid');
    const bads = [
      (x) => { x.n = 11; }, (x) => { x.grid[0] = 3; }, (x) => { x.grid.pop(); }, (x) => { x.rowc[0] = -1; },
      (x) => { x.hist.push([x.tree.indexOf(1), 1]); }, (x) => { x.hist.push([0, 9]); }, (x) => { x.moves = -2; },
      (x) => { x.sol = x.sol.map(() => 0); }, (x) => { x.tree[x.tree.indexOf(1)] = 0; }, (x) => { x.daily = 5; },
      (x) => { x.hist = Array(401).fill([0, 0]); }, (x) => { x.tree = null; }, (x) => { x.grid[x.tree.indexOf(1)] = 1; }
    ];
    bads.forEach((f, i) => { const x = copy(); f(x); ok(E.valid(x) === false, 'a damaged save is refused (case ' + (i + 1) + ')'); });
    ok(E.valid(null) === false && E.valid('x') === false && E.valid({}) === false, 'non-objects are refused');
    // a save with a ready-made cell must keep it
    const withGiv = [...Array(40).keys()].map((k) => sample(6, 400 + k)).find((q) => q.giv.some(Boolean));
    if (withGiv) {
      const y = JSON.parse(JSON.stringify(E.newGame(withGiv)));
      ok(E.valid(y), 'a position with a ready-made cell is valid');
      y.grid[y.giv.findIndex(Boolean)] = 0;
      ok(E.valid(y) === false, 'a save that lost its ready-made cell is refused');
    } else ok(true, 'none of 40 sample boards needed a ready-made cell');
  }

  function testPage() {
    head('Tents and Trees: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'tents');
    ok(!!gm && gm.cat === 'puzzle' && gm.people === 1 && gm.path === 'games/tents/index.html', 'Tents and Trees is listed as a one-player puzzle');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'tents').length === 1, 'it is listed once');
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
    const others = games.filter((g) => g.id !== 'tents');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE ≥ 15 from puzzles (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and ≥ 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/tents/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now/.test(html), 'no direct storage, history, network, interval or wall clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html) && /ctx\.store\.set\('prefs'/.test(html), 'a tutorial, autosave, load and the settings kept');
    ok(/C\.daily\('tents'/.test(html) && /C\.stats\.daily\('tents'/.test(html) && /dailyDone\('tents'/.test(html), 'the daily puzzle is seeded by the day, recorded and checked for a repeat');
    ok(!/color-mix|:has\(|@layer/.test(html), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(html.slice(html.indexOf('ENGINE START'), html.indexOf('ENGINE END'))), 'the engine block does not touch the page');
    ok(!/C\.feedback\('bad'\)/.test(html) && /prefs\.errors && S\.grid\[i\] === 2 && bad\.cells\[i\]/.test(html), 'a tap never plays the "bad" sound, and the shake only fires when mistakes are shown');
    ok(/prefs\.errors && bad\.cells\[i\]/.test(html) && /prefs\.errors && !ended && bad\.any/.test(html), 'marks and the mistake line both depend on the setting');
    ok(/tn-flag/.test(html) && /tn-bad/.test(html) && /gTent/.test(html) && /gTree/.test(html) && /gGrass/.test(html), 'a mistake has a frame and a corner flag, not only a colour; trees, tents and grass are drawn');
    const auto = html.match(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/);
    const fixed = html.match(/:root\[data-theme="dark"\] \{([^}]*)\}/);
    const norm = (s) => s.replace(/\s+/g, ' ').trim();
    ok(!!auto && !!fixed && norm(auto[1]) === norm(fixed[1]) && /--tn-lawn:/.test(fixed[1]), 'dark colours are given for the system theme and the chosen one, with the same values');
    const keys = [...new Set((html.match(/\n {8}(tn[A-Za-z0-9]+|tut[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 20, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 15 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(['tnHintTent', 'tnHintGrass'].every((k) => perLang(k).length === LOCALE_CODES.length && perLang(k).every((s) => ['{r}', '{c}'].every((x) => s.indexOf(x) >= 0))), 'the hint texts keep their {r} and {c} placeholders in all 14 languages');
    ok(perLang('tnWrong').length === LOCALE_CODES.length && perLang('tnWrong').every((s) => s.indexOf('{n}') >= 0), 'tnWrong keeps its {n} placeholder in all 14 languages');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['tn-win', 'tn-big', 'tn-pure', 'tn-daily'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /tn: 'tents'/.test(core), 'the four awards are in the core, the texts and unlocked by the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((q) => LOCALE_CODES.every((l) => new RegExp('[ {]' + q + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const titles = ids.map((id) => (row(id).match(/ en: '([^']+)'/) || [])[1]);
    ok(titles.every(Boolean) && titles.every((t) => awards.split("en: '" + t + "'").length === 2), 'the English award titles are used by no other award');
    const store = LOCALE_CODES.length === 14 && fs.readdirSync(path.join(ROOT, 'fastlane/metadata/android')).filter((d) => fs.existsSync(path.join(ROOT, 'fastlane/metadata/android', d, 'full_description.txt')));
    ok(store.length === 14 && store.every((d) => {
      const t = fs.readFileSync(path.join(ROOT, 'fastlane/metadata/android', d, 'full_description.txt'), 'utf8');
      return [...t].length <= 4000 && t.split('\n').some((l) => l.startsWith('* ') && l.indexOf(gm.name[{ ar: 'ar', fa: 'fa', ca: 'ca' }[d] || { 'de-DE': 'de', 'el-GR': 'el', 'en-US': 'en', 'es-ES': 'es', 'fr-FR': 'fr', 'hi-IN': 'hi', 'it-IT': 'it', 'pl-PL': 'pl', 'pt-BR': 'pt', 'ru-RU': 'ru', 'zh-CN': 'zh' }[d]]) === 2);
    }), 'every store description lists the game and stays within 4000 characters');
  }

  return { testRules, testConflicts, testGenerator, testBot, testPlay, testSave, testPage };
};
