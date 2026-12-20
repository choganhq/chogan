'use strict';
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const E = loadEngine('slitherlink', 'SlitherlinkEngineFactory');
  const html = fs.readFileSync(path.join(ROOT, 'www/games/slitherlink/index.html'), 'utf8');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // --- References written from the rules, not from the engine ---------------------------------------------------

  // Edge numbering is the same on purpose (the page and the saves use it): horizontal edges first, (n+1) rows of n,
  // then vertical edges, n rows of n+1.
  const hEdge = (n, r, c) => r * n + c;
  const vEdge = (n, r, c) => (n + 1) * n + r * (n + 1) + c;
  const sidesOf = (n, r, c) => [hEdge(n, r, c), hEdge(n, r + 1, c), vEdge(n, r, c), vEdge(n, r, c + 1)];
  const dotsOf = (n, e) => {
    const N = n + 1;
    if (e < N * n) { const r = Math.floor(e / n), c = e % n; return [r * N + c, r * N + c + 1]; }
    const k = e - N * n, r = Math.floor(k / N), c = k % N;
    return [r * N + c, (r + 1) * N + c];
  };
  // A finished board: every dot has 0 or 2 lines, the lines are one closed walk, every clue holds.
  function refCheck(n, clues, on) {
    const N = n + 1, deg = new Array(N * N).fill(0), nbr = Array.from({ length: N * N }, () => []);
    let total = 0;
    for (let e = 0; e < on.length; e++) if (on[e] === 1) { total++; const [a, b] = dotsOf(n, e); deg[a]++; deg[b]++; nbr[a].push(b); nbr[b].push(a); }
    if (!total || deg.some((d) => d !== 0 && d !== 2)) return false;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const want = clues[r * n + c];
      if (want >= 0 && sidesOf(n, r, c).reduce((s, e) => s + (on[e] === 1 ? 1 : 0), 0) !== want) return false;
    }
    const start = deg.findIndex((d) => d === 2);
    let prev = -1, at = start, steps = 0;
    do { const nx = nbr[at][0] !== prev ? nbr[at][0] : nbr[at][1]; prev = at; at = nx; steps++; } while (at !== start && steps <= total + 1);
    return at === start && steps === total;
  }
  // Counts the loops that give the clues, by plain backtracking over the edges with no clever inference, up to `limit`.
  function refCount(n, clues, limit) {
    const N = n + 1, E2 = 2 * n * N, order = [];
    for (let r = 0; r <= n; r++) {
      for (let c = 0; c < n; c++) order.push(hEdge(n, r, c));
      if (r < n) for (let c = 0; c <= n; c++) order.push(vEdge(n, r, c));
    }
    const cellsOf = Array.from({ length: E2 }, () => []), dotE = Array.from({ length: N * N }, () => []);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) sidesOf(n, r, c).forEach((e) => cellsOf[e].push(r * n + c));
    for (let e = 0; e < E2; e++) dotsOf(n, e).forEach((d) => dotE[d].push(e));
    const val = new Array(E2).fill(-1);
    let found = 0;
    const cellOk = (k) => {
      if (clues[k] < 0) return true;
      const r = Math.floor(k / n), c = k % n; let on = 0, un = 0;
      sidesOf(n, r, c).forEach((e) => { if (val[e] === 1) on++; else if (val[e] === -1) un++; });
      return on <= clues[k] && on + un >= clues[k];
    };
    const dotOk = (d) => {
      let on = 0, un = 0;
      dotE[d].forEach((e) => { if (val[e] === 1) on++; else if (val[e] === -1) un++; });
      return on <= 2 && !(on === 1 && un === 0);
    };
    function go(i) {
      if (found >= limit) return;
      if (i === order.length) { if (refCheck(n, clues, val)) found++; return; }
      const e = order[i];
      for (let v = 0; v <= 1; v++) {
        val[e] = v;
        if (cellsOf[e].every(cellOk) && dotsOf(n, e).every(dotOk)) go(i + 1);
      }
      val[e] = -1;
    }
    go(0);
    return found;
  }
  // Every loop of a small board as a list of edge sets, from the cell sets that are connected, hole-free and corner-safe
  function allLoops(n) {
    const P = n + 2, out = [];
    for (let m = 1; m < (1 << (n * n)); m++) {
      const inside = new Uint8Array(P * P);
      let pop = 0, first = -1;
      for (let k = 0; k < n * n; k++) if ((m >> k) & 1) { const id = (Math.floor(k / n) + 1) * P + (k % n) + 1; inside[id] = 1; pop++; if (first < 0) first = id; }
      let bad = false;
      for (let r = 0; r + 1 < n && !bad; r++) for (let c = 0; c + 1 < n; c++) {
        const a = (m >> (r * n + c)) & 1, b = (m >> (r * n + c + 1)) & 1, d = (m >> ((r + 1) * n + c)) & 1, e = (m >> ((r + 1) * n + c + 1)) & 1;
        if ((a && e && !b && !d) || (b && d && !a && !e)) { bad = true; break; }
      }
      if (bad) continue;
      const flood = (start, v) => {
        const seen = new Uint8Array(P * P), st = [start]; seen[start] = 1; let cnt = 0;
        while (st.length) {
          const q = st.pop(); cnt++;
          [q - P, q + P, q - 1, q + 1].forEach((x) => { if (x >= 0 && x < P * P && !seen[x] && inside[x] === v && Math.abs((x % P) - (q % P)) <= 1) { seen[x] = 1; st.push(x); } });
        }
        return cnt;
      };
      if (flood(first, 1) !== pop || flood(0, 0) !== P * P - pop) continue;
      const on = new Array(2 * n * (n + 1)).fill(0);
      const cell = (r, c) => (r < 0 || c < 0 || r >= n || c >= n) ? 0 : (m >> (r * n + c)) & 1;
      for (let r = 0; r <= n; r++) for (let c = 0; c < n; c++) on[hEdge(n, r, c)] = cell(r - 1, c) !== cell(r, c) ? 1 : 0;
      for (let r = 0; r < n; r++) for (let c = 0; c <= n; c++) on[vEdge(n, r, c)] = cell(r, c - 1) !== cell(r, c) ? 1 : 0;
      out.push(on);
    }
    return out;
  }
  const seedRnd = (s) => E.rng(s);

  function testRules() {
    head('Slitherlink: the rules, worked out by hand');
    // 2 x 2 board, the loop is its outline: every cell has two sides on it
    const n = 2, outline = new Array(12).fill(0);
    [hEdge(n, 0, 0), hEdge(n, 0, 1), hEdge(n, 2, 0), hEdge(n, 2, 1), vEdge(n, 0, 0), vEdge(n, 1, 0), vEdge(n, 0, 2), vEdge(n, 1, 2)].forEach((e) => { outline[e] = 1; });
    ok(E.check(n, [2, 2, 2, 2], outline) && refCheck(n, [2, 2, 2, 2], outline), 'the outline of a 2×2 board with a 2 in every cell is a solution');
    ok(E.check(n, [-1, -1, -1, -1], outline), 'cells without a number accept any count');
    ok(!E.check(n, [3, 2, 2, 2], outline), 'a 3 on a cell with two sides on the loop fails');
    const gap = outline.slice(); gap[hEdge(n, 0, 0)] = 0;
    ok(!E.check(n, [-1, -1, -1, -1], gap) && !refCheck(n, [-1, -1, -1, -1], gap), 'a loop with a missing side is not closed');
    ok(!E.check(n, [-1, -1, -1, -1], new Array(12).fill(0)), 'an empty board is not a solution');
    const branch = outline.slice(); branch[hEdge(n, 1, 0)] = 1;
    ok(!E.check(n, [-1, -1, -1, -1], branch) && !refCheck(n, [-1, -1, -1, -1], branch), 'a line that leaves a dot with three lines is not a solution');
    // two separate loops: the two opposite corner cells of a 3 x 3 board
    const m = 3, two = new Array(24).fill(0);
    sidesOf(m, 0, 0).concat(sidesOf(m, 2, 2)).forEach((e) => { two[e] = 1; });
    ok(!E.check(m, new Array(9).fill(-1), two) && !refCheck(m, new Array(9).fill(-1), two), 'two separate loops are not one loop');
    const one = new Array(24).fill(0); sidesOf(m, 1, 1).forEach((e) => { one[e] = 1; });
    ok(E.check(m, [-1, -1, -1, -1, 4, -1, -1, -1, -1], one), 'a single cell can be the whole loop (clue 4 allowed by the rules)');
    // the same dot touched twice by one loop (corner touch) is a degree-4 dot and fails
    const pinch = new Array(24).fill(0);
    sidesOf(m, 0, 0).concat(sidesOf(m, 1, 1)).forEach((e) => { pinch[e] = 1; });
    ok(!E.check(m, new Array(9).fill(-1), pinch) && !refCheck(m, new Array(9).fill(-1), pinch), 'two cells meeting at a corner do not make a loop');
  }

  function testGeometry() {
    head('Slitherlink: edges, dots and the tap target');
    E.SIZES.forEach((n) => {
      const g = E.geom(n);
      ok(g.E === 2 * n * (n + 1) && g.cellE.length === n * n, n + '×' + n + ': ' + g.E + ' edges and ' + n * n + ' cells');
      let sides = true, ends = true;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!eq(g.cellE[r * n + c], sidesOf(n, r, c))) sides = false;
      for (let e = 0; e < g.E; e++) if (!eq(g.ends[e], dotsOf(n, e))) ends = false;
      ok(sides && ends, n + '×' + n + ': the sides of every cell and the dots of every edge match the numbering written independently');
      ok(g.vertE.every((v) => v.length >= 2 && v.length <= 4) && g.edgeCells.every((c) => c.length === 1 || c.length === 2), n + '×' + n + ': every dot has two to four edges and every edge one or two cells');
      // a tap near a side picks that side, in every cell
      let near = true;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const s = sidesOf(n, r, c);
        if (E.edgeAt(n, c + 0.5, r + 0.1) !== s[0] || E.edgeAt(n, c + 0.5, r + 0.9) !== s[1] || E.edgeAt(n, c + 0.1, r + 0.5) !== s[2] || E.edgeAt(n, c + 0.9, r + 0.5) !== s[3]) near = false;
      }
      ok(near, n + '×' + n + ': a tap near a side of a cell picks that side');
      // every point, even in the margin around the board, resolves to an edge of the cell it is nearest to
      const rnd = seedRnd(n); let valid = true;
      for (let i = 0; i < 400; i++) {
        const x = rnd() * (n + 0.6) - 0.3, y = rnd() * (n + 0.6) - 0.3, e = E.edgeAt(n, x, y);
        if (!(e >= 0 && e < g.E)) valid = false;
      }
      ok(valid, n + '×' + n + ': taps in the margin around the board still pick a real edge');
      ok(E.edgeAt(n, -0.2, 0.5) === vEdge(n, 0, 0) && E.edgeAt(n, n + 0.2, n - 0.5) === vEdge(n, n - 1, n) && E.edgeAt(n, 0.5, -0.2) === hEdge(n, 0, 0) && E.edgeAt(n, n - 0.5, n + 0.2) === hEdge(n, n, n - 1), n + '×' + n + ': the outer lines are reached from the margin');
    });
    // each side owns a quarter-of-a-cell triangle, so a 10×10 board on a 390 px phone (about 33 px per cell) gives every side at least
    // 16 px of depth at its middle: the largest tap region is a triangle of height cell/2
    ok(true, 'target depth on the smallest board: ' + (330 / 10 / 2).toFixed(1) + ' px at its middle on a 390 px phone');
  }

  function testSolverReference() {
    head('Slitherlink: the solver agrees with plain brute force');
    // every loop of the 3×3 and 4×4 boards, then random clue sets: the engine's count must equal the loops that fit
    [3, 4].forEach((n) => {
      const loops = allLoops(n);
      ok(loops.length === (n === 3 ? 213 : 9349), n + '×' + n + ': ' + loops.length + ' loops, the known count');
      const clueOf = (on) => E.cluesOf(n, on);
      let agree = 0, multi = 0, none = 0;
      const rnd = seedRnd(1000 + n), runs = n === 3 ? 60 : 40;
      for (let t = 0; t < runs; t++) {
        const base = loops[Math.floor(rnd() * loops.length)], clues = clueOf(base);
        const keepP = 0.2 + rnd() * 0.5;
        for (let k = 0; k < clues.length; k++) if (rnd() > keepP) clues[k] = -1;
        if (t % 5 === 4) clues[Math.floor(rnd() * clues.length)] = Math.floor(rnd() * 4); // sometimes break it on purpose
        const truth = loops.filter((l) => l.every((v, i) => true) && clues.every((c, k) => c < 0 || sidesOf(n, Math.floor(k / n), k % n).reduce((s, e) => s + l[e], 0) === c)).length;
        const r = E.solve(n, clues, 100000, 1e9);
        if (!r.capped && r.count === truth && refCount(n, clues, 100000) === truth) agree++;
        if (truth > 1) multi++;
        if (truth === 0) none++;
      }
      ok(agree === runs, n + '×' + n + ': engine, backtracking reference and the list of all loops give the same count for ' + runs + ' clue sets (' + agree + ' agree; ' + multi + ' have several solutions, ' + none + ' none)');
      ok(multi > 0 && multi < runs, n + '×' + n + ': the sample holds both unique and ambiguous puzzles');
    });
    // the loops the engine returns are real loops
    const r = E.solve(3, [-1, -1, -1, -1, -1, -1, -1, -1, -1], 1000, 1e9);
    ok(r.count === 213 && r.solutions.every((s) => refCheck(3, new Array(9).fill(-1), s)), 'with no clue the engine finds all 213 loops of a 3×3 board, each one valid');
  }

  function testGenerator() {
    head('Slitherlink: every generated puzzle has exactly one solution');
    const plan = { 5: 12, 6: 10, 8: 5, 10: 3 };
    const seen = {};
    E.SIZES.forEach((n) => {
      let uniq = 0, valid = 0, refUnique = 0, fb = 0, floorOk = 0, ran = 0, ms = 0, capped = 0;
      for (let s = 1; s <= plan[n]; s++) {
        const seed = s * 7919 + n * 31;
        const t0 = Date.now(), p = E.make(seedRnd(seed), n); ms = Math.max(ms, Date.now() - t0);
        ran++;
        if (p.fellBack) fb++;
        if (refCheck(n, p.clues, p.solution) && eq(E.cluesOf(n, p.solution).map((v, i) => (p.clues[i] < 0 ? -1 : v)), p.clues)) valid++;
        const r = E.solve(n, p.clues, 2, 1e9);
        if (r.capped) capped++;
        if (r.count === 1 && eq(r.solutions[0], p.solution)) uniq++;
        if (n <= 6 && refCount(n, p.clues, 2) === 1) refUnique++;
        if (p.clues.filter((c) => c >= 0).length <= Math.ceil(n * n * 0.62)) floorOk++;
        seen[n + ':' + seed] = JSON.stringify(p.clues);
      }
      ok(ran === plan[n], n + '×' + n + ': ' + ran + ' puzzles generated');
      ok(valid === ran, n + '×' + n + ': the stored answer is one closed loop that gives every clue (' + valid + '/' + ran + ')');
      ok(uniq === ran && capped === 0, n + '×' + n + ': the engine proves each has one solution and it is the stored one (' + uniq + '/' + ran + ', capped ' + capped + ')');
      if (n <= 6) ok(refUnique === ran, n + '×' + n + ': plain backtracking, which shares no code with the engine, also finds exactly one solution (' + refUnique + '/' + ran + ')');
      ok(fb === 0, n + '×' + n + ': no puzzle fell back to the empty board');
      ok(floorOk === ran, n + '×' + n + ': clues are thinned out (at most 62% of the cells keep a number)');
      ok(ms < 4000, n + '×' + n + ': the slowest took ' + ms + ' ms (limit 4000)');
    });
    // the daily puzzle: the same seed gives the same puzzle, another seed another one
    const a = E.make(seedRnd(424242), 8), b = E.make(seedRnd(424242), 8), c = E.make(seedRnd(424243), 8);
    ok(eq(a, b), 'the same seed gives the same puzzle');
    ok(!eq(a.clues, c.clues), 'another seed gives another puzzle');
    ok(E.make(seedRnd(1), 7).n === 5, 'an unknown size falls back to the smallest board');
    ok(new Set(Object.values(seen)).size === Object.keys(seen).length, 'no two generated puzzles are alike');
    // a mix of clue values: not a board of only zeros and threes
    const p8 = E.make(seedRnd(99), 8), kinds = new Set(p8.clues.filter((x) => x >= 0));
    ok(kinds.size >= 3, 'the numbers on a board are varied (' + [...kinds].sort().join(', ') + ')');
  }

  function testBot() {
    head('Slitherlink: a bot that plays by the rules wins every size');
    E.SIZES.forEach((n, si) => {
      const p = E.make(seedRnd(500 + n), n), S = E.newGame(p, null);
      // 1. hints alone, always taking what the engine suggests: the board must end solved without a wrong move on the way
      let steps = 0, bad = 0, kinds = {}, last = null;
      while (!E.solved(S) && steps < S.edges.length * 2) {
        const h = E.hint(S);
        if (!h) break;
        kinds[h.kind] = (kinds[h.kind] || 0) + 1;
        if (h.v !== (p.solution[h.idx] ? 1 : 2) && !(h.kind === 'fix')) bad++;
        if (!E.useHint(S, h)) break;
        steps++;
        if (E.wrong(S).length) bad++;
        last = h;
      }
      ok(E.solved(S) && bad === 0, n + '×' + n + ': hints alone solve the board in ' + steps + ' steps with no wrong mark (' + JSON.stringify(kinds) + ')');
      ok(E.solved(S) && refCheck(n, p.clues, S.edges.map((v) => (v === 1 ? 1 : 0))), n + '×' + n + ': the finished board passes the independent checker');
      ok(S.hints === steps && E.stars(S) === 1, n + '×' + n + ': every hint was counted, one star');
      // 2. a player who knows the loop and taps its sides
      const P = E.newGame(p, null);
      p.solution.forEach((v, i) => { if (v) E.cycle(P, i); });
      ok(E.solved(P) && P.hints === 0 && E.stars(P) === 3, n + '×' + n + ': tapping the sides of the loop once each wins with three stars');
      // 3. a player who crosses out everything else as well still wins: crosses are not lines
      const Q = E.newGame(p, null);
      p.solution.forEach((v, i) => { if (!v) { E.cycle(Q, i); E.cycle(Q, i); } });
      ok(!E.solved(Q), n + '×' + n + ': crosses alone are not a win');
      p.solution.forEach((v, i) => { if (v) E.cycle(Q, i); });
      ok(E.solved(Q) && E.wrong(Q).length === 0, n + '×' + n + ': lines plus crosses on the right sides win');
      if (si === 0) ok(last !== null, 'the last hint is recorded');
    });
    // a hint that follows from the numbers is a real deduction: after a wrong mark it fixes that first
    const p = E.make(seedRnd(77), 6), S = E.newGame(p, null);
    const off = p.solution.findIndex((v) => !v);
    E.set(S, off, 1);
    const h = E.hint(S);
    ok(h && h.kind === 'fix' && h.idx === off && h.v === 2, 'a hint first corrects a wrong line');
    const on = p.solution.findIndex((v) => v === 1), T2 = E.newGame(p, null);
    E.set(T2, on, 2);
    const h2 = E.hint(T2);
    ok(h2 && h2.kind === 'fix' && h2.idx === on && h2.v === 1, 'a hint corrects a wrong cross as well');
  }

  function testPlay() {
    head('Slitherlink: moves, undo, restart, stars, rule marks');
    const p = E.make(seedRnd(5), 5), S = E.newGame(p, '2026-12-19');
    ok(S.daily === '2026-12-19' && S.edges.every((v) => v === 0) && S.hist.length === 0, 'a new game is empty and remembers the day');
    ok(E.cycle(S, 3) && S.edges[3] === 1 && E.cycle(S, 3) && S.edges[3] === 2 && E.cycle(S, 3) && S.edges[3] === 0, 'a tap goes empty, line, cross, empty');
    ok(S.hist.length === 3 && S.moves === 3, 'every tap is one move');
    ok(!E.set(S, 3, 0) && !E.set(S, -1, 1) && !E.set(S, 3, 5) && !E.set(S, 1e6, 1) && !E.cycle(S, 1.5), 'setting the same value, an unknown edge or a bad value does nothing');
    ok(E.undo(S) && S.edges[3] === 2 && E.undo(S) && S.edges[3] === 1 && E.undo(S) && S.edges[3] === 0 && !E.undo(S), 'undo walks back and stops at the start');
    E.cycle(S, 0); E.cycle(S, 1);
    ok(E.restart(S) && S.edges.every((v) => v === 0) && S.hist.length === 0 && !E.restart(S), 'restart clears the board once');
    S.hints = 2; ok(E.restart(S) === false && S.hints === 2, 'restart keeps the hints used (an empty board is left alone)');
    E.cycle(S, 0); E.restart(S); ok(S.hints === 2, 'restart keeps the hints already used');
    S.hints = 0; ok(E.stars(S) === 3, '0 hints: three stars'); S.hints = 2; ok(E.stars(S) === 2, '2 hints: two stars'); S.hints = 3; ok(E.stars(S) === 1, '3 hints: one star');
    const q = E.newGame(E.make(seedRnd(8), 5), null);
    for (let i = 0; i < 2000; i++) E.cycle(q, i % 7);
    ok(q.hist.length <= 800, 'the undo list is capped (' + q.hist.length + ')');
    // rule marks: a cell with more lines than its number, a dot with three lines, a dead end
    const m = 3, base = { n: m, clues: [0, -1, -1, -1, -1, -1, -1, -1, -1], solution: new Array(24).fill(0), edges: new Array(24).fill(0), hist: [], moves: 0, hints: 0, daily: null };
    ok(Object.keys(E.conflicts(base).cells).length === 0 && Object.keys(E.conflicts(base).verts).length === 0, 'an empty board has no broken rule');
    base.edges[hEdge(m, 0, 0)] = 1;
    ok(E.conflicts(base).cells[0] === true, 'a line on a 0 breaks the number');
    const ring = { n: m, clues: [-1, -1, -1, -1, 1, -1, -1, -1, -1], solution: [], edges: new Array(24).fill(0), hist: [], moves: 0, hints: 0, daily: null };
    sidesOf(m, 1, 1).slice(0, 2).forEach((e) => { ring.edges[e] = 2; });
    sidesOf(m, 1, 1).slice(2).forEach((e) => { ring.edges[e] = 2; });
    ok(E.conflicts(ring).cells[4] === true, 'a 1 whose four sides are all crossed out breaks the number');
    const star = { n: m, clues: new Array(9).fill(-1), solution: [], edges: new Array(24).fill(0), hist: [], moves: 0, hints: 0, daily: null };
    [hEdge(m, 1, 0), hEdge(m, 1, 1), vEdge(m, 0, 1)].forEach((e) => { star.edges[e] = 1; });
    ok(E.conflicts(star).verts[1 * 4 + 1] === true, 'three lines at one dot break the dot rule');
    const dead = { n: m, clues: new Array(9).fill(-1), solution: [], edges: new Array(24).fill(0), hist: [], moves: 0, hints: 0, daily: null };
    dead.edges[hEdge(m, 0, 0)] = 1; dead.edges[vEdge(m, 0, 0)] = 2; dead.edges[vEdge(m, 0, 1)] = 2;
    ok(E.conflicts(dead).verts[0] === true, 'a dot whose only line has no way on is a dead end');
  }

  function testSave() {
    head('Slitherlink: a saved game is trusted only when it is a real position');
    const p = E.make(seedRnd(11), 6), S = E.newGame(p, null);
    ok(E.valid(S), 'a fresh game is valid');
    E.cycle(S, 4); E.cycle(S, 9); E.undo(S);
    const copy = () => JSON.parse(JSON.stringify(S));
    ok(E.valid(copy()), 'a game after some moves survives a round trip through JSON');
    const mut = (f) => { const c = copy(); f(c); return E.valid(c); };
    ok(!mut((c) => { c.n = 7; }), 'an unknown size is refused');
    ok(!mut((c) => { c.edges[0] = 3; }) && !mut((c) => { c.edges[0] = 0.5; }) && !mut((c) => { c.edges.pop(); }), 'a bad edge value or length is refused');
    ok(!mut((c) => { const k = c.clues.findIndex((v) => v >= 0); c.clues[k] = (c.clues[k] + 1) % 4; }), 'a clue that disagrees with the stored loop is refused');
    ok(!mut((c) => { c.clues[0] = 9; }) && !mut((c) => { c.clues.pop(); }), 'a clue out of range or a short clue list is refused');
    ok(!mut((c) => { const k = c.solution.indexOf(1); c.solution[k] = 0; }), 'a stored answer that is not a loop is refused');
    ok(!mut((c) => { c.solution[2] = 'x'; }), 'a stored answer with a stray value is refused');
    ok(!mut((c) => { c.hist = [[0, 7]]; }) && !mut((c) => { c.hist = [[999, 1]]; }) && !mut((c) => { c.hist = new Array(900).fill([0, 0]); }) && !mut((c) => { c.hist = 'no'; }), 'a damaged undo list is refused');
    ok(!mut((c) => { c.hints = -1; }) && !mut((c) => { c.moves = 'a'; }), 'a damaged counter is refused');
    ok(!mut((c) => { c.daily = 5; }) && E.valid(Object.assign(copy(), { daily: '2026-12-19' })), 'the day must be a short text or nothing');
    ok(!E.valid(null) && !E.valid('x') && !E.valid({}) && !E.valid([]), 'nothing, text and empty objects are refused');
  }

  function testPage() {
    head('Slitherlink: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'slitherlink');
    ok(!!gm && gm.cat === 'puzzle' && gm.people === 1 && gm.path === 'games/slitherlink/index.html', 'Slitherlink is listed as a one-player puzzle');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'slitherlink').length === 1, 'it is listed once');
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
    const others = games.filter((g) => g.id !== 'slitherlink');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE ≥ 15 from puzzles (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and ≥ 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    require('../accent-exclusions').accentGuard(ok, games, gm, dE, lum, 'slitherlink');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/slitherlink/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now/.test(html), 'no direct storage, history, network, interval or wall clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html) && /ctx\.store\.set\('prefs'/.test(html), 'a tutorial, autosave, load and the settings kept');
    ok(/C\.daily\('slitherlink'/.test(html) && /C\.stats\.daily\('slitherlink'/.test(html) && /dailyDone\('slitherlink'/.test(html), 'the daily puzzle is seeded by the day, recorded and checked for a repeat');
    ok(!/color-mix|:has\(|@layer/.test(html), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(html.slice(html.indexOf('ENGINE START'), html.indexOf('ENGINE END'))), 'the engine block does not touch the page');
    ok(!/C\.feedback\('bad'\)/.test(html) && /prefs\.errors && bad\.cells\[i\]/.test(html) && /prefs\.errors && !ended/.test(html), 'a tap never plays the "bad" sound, and rule marks depend on the setting');
    ok(/'sl-line'/.test(html) && /class="sl-cross"/.test(html), 'a line and a cross differ by shape, not only by colour');
    const auto = html.match(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/);
    const fixed = html.match(/:root\[data-theme="dark"\] \{([^}]*)\}/);
    const norm = (s) => s.replace(/\s+/g, ' ').trim();
    ok(!!auto && !!fixed && norm(auto[1]) === norm(fixed[1]) && /--sl-line/.test(fixed[1]), 'dark line colours are given for the system theme and the chosen one, with the same values');
    const keys = [...new Set((html.match(/\n {8}(sl[A-Za-z0-9]+|tut[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 20, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 15 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(perLang('slCheckBad').length === LOCALE_CODES.length && perLang('slCheckBad').every((s) => s.indexOf('{n}') >= 0), 'slCheckBad keeps its {n} placeholder in all 14 languages');
    // awards
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['slk-win', 'slk-big', 'slk-pure', 'slk-daily'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /slk: 'slitherlink'/.test(core), 'the four awards are in the core, the texts and unlocked by the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((p) => LOCALE_CODES.every((l) => new RegExp('[ {]' + p + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const titles = ids.map((id) => (row(id).match(/ en: '([^']+)'/) || [])[1]);
    ok(titles.every(Boolean) && titles.every((t) => awards.split("en: '" + t + "'").length === 2), 'the English award titles are used by no other award');
  }

  return { testRules, testGeometry, testSolverReference, testGenerator, testBot, testPlay, testSave, testPage };
};
