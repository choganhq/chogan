'use strict';
// #1776: Bubble Shooter. The engine is cut out of the page. A greedy bot written here (not part of the
// game) plays every level and every daily seed by the real rules and has to clear them inside the shot
// budget; a bot that aims at random has to fail most of the time, so no level plays itself.
module.exports = function (T) {
  const { ok, head, loadEngine, fs, path, ROOT, LOCALE_CODES } = T;
  const E = loadEngine('bubbles', 'BubblesEngineFactory');
  const html = fs.readFileSync(path.join(ROOT, 'www/games/bubbles/index.html'), 'utf8');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const RAD = Math.PI / 180;

  // an empty board in a fresh state, for hand-built positions: cells is [[row, col, colour], ...]
  function board(cells, cur, next, shots) {
    const S = E.create(0, 1);
    S.g = S.g.map(() => 0);
    cells.forEach(([r, c, k]) => { S.g[E.ix(r, c)] = k; });
    S.cur = cur || 1; S.next = next || 2; S.max = shots || 10; S.shots = S.max; S.fired = 0;
    return S;
  }
  // the aim that sends a bubble from the launcher at a field point, straight, no wall
  const toward = (x, y) => Math.atan2(x - E.LX, E.LY - y);

  // A bot that looks one shot ahead on a copy of the position: every angle in 3 degree steps, with and without
  // the swap, scored by the bubbles it removes and, failing that, by the size of the group it builds.
  function bot(S) {
    let best = null;
    for (const sw of [0, 1]) {
      for (let d = -78; d <= 78; d += 2) {
        const T2 = E.clone(S); if (sw) E.swap(T2);
        const before = E.count(T2.g), pv = E.preview(T2, d * RAD);
        let gs = 0;
        if (pv.cell) { const G = T2.g.slice(); G[E.ix(pv.cell[0], pv.cell[1])] = T2.cur; gs = E.group(G, pv.cell[0], pv.cell[1]).length; }
        const r = E.shoot(T2, d * RAD); if (!r) continue;
        const sc = (before - E.count(T2.g)) * 10 + gs + (T2.won ? 1000 : 0) - (r.fizzled ? 50 : 0);
        if (!best || sc > best.sc) best = { sc, sw, a: d * RAD };
      }
    }
    return best;
  }
  function playBot(S) {
    let guard = 0;
    while (!S.done && guard++ < 200) { const m = bot(S); if (!m) break; if (m.sw) E.swap(S); E.shoot(S, m.a); }
    return S;
  }

  function testRules() {
    head('Bubble Shooter: board, flight, popping, falling');
    ok(E.W === 9 && E.ROWS === 11 && E.LEVELS === 12 && E.COLOURS === 5, 'a 9-wide board of 11 rows, twelve levels, five colours');
    let sym = true, cells = 0, deg = true;
    for (let r = 0; r < E.ROWS; r++) for (let c = 0; c < E.W; c++) {
      if (!E.isCell(r, c)) { sym = sym && r % 2 === 1 && c === E.W - 1; continue; }
      cells++;
      const nb = E.neighbours(r, c);
      deg = deg && nb.length <= 6 && nb.length >= 2;
      nb.forEach(([r2, c2]) => { sym = sym && E.isCell(r2, c2) && E.neighbours(r2, c2).some((q) => q[0] === r && q[1] === c); });
    }
    ok(cells === 6 * 9 + 5 * 8 && sym && deg, 'neighbours are mutual, the board has 94 cells and the odd rows are one short (' + cells + ')');
    ok(E.neighbours(2, 4).length === 6 && E.neighbours(0, 0).length === 2 && E.neighbours(1, 7).length === 5, 'a cell inside has six neighbours, a corner fewer');
    let apart = true;
    for (let r = 0; r < E.ROWS; r++) for (let c = 0; c < E.W; c++) {
      if (!E.isCell(r, c)) continue;
      E.neighbours(r, c).forEach(([r2, c2]) => { apart = apart && Math.abs(Math.hypot(E.cx(r, c) - E.cx(r2, c2), E.cy(r) - E.cy(r2)) - 2) < 1e-9; });
    }
    ok(apart, 'touching cells are exactly two radii apart, so bubbles pack without gaps');

    // flight: a straight shot meets the first bubble in its way; a steep one bounces off the wall
    let S = board([[0, 4, 1]]);
    let t = E.trace(S, 0);
    ok(t.hit === 'bubble' && Math.abs(t.end[0] - E.LX) < 1e-9 && t.end[1] > E.cy(0) && t.end[1] < E.cy(0) + E.COLL + 1e-6, 'straight up stops against the bubble above');
    S = board([]);
    t = E.trace(S, 60 * RAD);
    ok(t.pts.length >= 3 && t.hit === 'ceiling' && Math.abs(t.end[1] - 1) < 1e-9, 'an empty board lets a shot reach the ceiling');
    const wallHit = t.pts[1];
    ok(Math.abs(wallHit[0] - (E.FW - 1)) < 1e-9 && t.pts[2][0] < wallHit[0], 'a shot to the right turns back at the right wall');
    const tl = E.trace(S, -60 * RAD);
    ok(Math.abs(tl.pts[1][0] - 1) < 1e-9 && tl.pts[2][0] > 1, 'and to the left at the left wall');
    const sym2 = E.trace(S, 30 * RAD), sym3 = E.trace(S, -30 * RAD);
    ok(Math.abs((sym2.end[0] - E.LX) + (sym3.end[0] - E.LX)) < 1e-9, 'mirror aims mirror the flight');
    ok(E.clampAngle(3) === E.MAXA && E.clampAngle(-3) === -E.MAXA && E.aimAt(E.LX, E.LY + 1) === null && Math.abs(E.aimAt(E.LX, 5)) < 1e-12, 'the aim is limited to 78 degrees and a touch below the launcher gives none');
    ok(Math.abs(E.aimAt(E.LX + 8, 5) - Math.atan2(8, E.LY - 5)) < 1e-12, 'the aim points from the launcher to the finger');

    // the shot lands in the cell the preview showed
    let match = true;
    for (let k = 0; k < 20; k++) {
      const X = E.create(k % 12, 500 + k), a = (k * 7 - 70) * RAD, pv = E.preview(X, a);
      const colour = X.cur, r = E.shoot(X, a);
      match = match && (pv.cell ? (r.cell && r.cell[0] === pv.cell[0] && r.cell[1] === pv.cell[1]) : r.fizzled);
      if (r.cell && !r.popped.length) match = match && X.g[E.ix(r.cell[0], r.cell[1])] === colour;
    }
    ok(match, 'the dotted preview and the real shot end in the same cell');

    // popping: three of a colour go, two do not
    S = board([[0, 3, 1], [0, 5, 1], [0, 4, 2]], 1, 2, 5);
    let r = E.shoot(S, toward(E.cx(0, 4) + 0.01, E.cy(0) + 1.7));
    ok(r && r.cell && r.cell[0] === 1 && r.popped.length === 0 && S.g[E.ix(1, r.cell[1])] === 1, 'one bubble that joins only two stays on the board');
    S = board([[0, 3, 1], [1, 3, 1], [0, 4, 2]], 1, 2, 5);
    const aimAt = toward(E.cx(1, 2), E.cy(1) + 0.2);
    r = E.shoot(S, aimAt);
    ok(r.cell && r.popped.length >= 3 && r.popped.every((p) => p.col === 1), 'three of a colour pop');
    ok(S.g[E.ix(0, 4)] === 2, 'the bubble next to them stays');
    ok(S.shots === 4 && S.fired === 1 && S.score === 10 * r.popped.length + 20 * r.fallen.length && S.cur === 2, 'a shot costs one, scores, and the next bubble comes up');

    // falling: a bubble that loses its link to the ceiling falls with the pop
    S = board([[0, 3, 1], [0, 4, 1], [1, 3, 2], [2, 3, 2]], 1, 3, 5);
    const g0 = E.anchored(S.g);
    ok(!!g0[E.ix(2, 3)], 'a chain hanging from the ceiling is anchored');
    S = board([[0, 3, 1], [0, 4, 1], [1, 3, 2], [2, 3, 2], [2, 2, 2]], 1, 3, 5);
    S.g[E.ix(0, 3)] = 0; S.g[E.ix(0, 4)] = 0;
    ok(!E.anchored(S.g)[E.ix(1, 3)], 'a chain with nothing above it is not anchored');
    // build: row 0 has three 1s that pop, under the middle one hangs a 2 that must fall
    S = board([[0, 3, 1], [0, 4, 1], [0, 5, 1], [1, 4, 2], [2, 4, 2], [0, 7, 3]], 1, 3, 5);
    // shoot a 1 into row 0 col 2 so 2,3,4,5 form a group of four with the 1s
    S.g[E.ix(0, 5)] = 0; S.g[E.ix(0, 3)] = 0; S.g[E.ix(0, 4)] = 1; S.g[E.ix(0, 3)] = 1;
    const before = E.count(S.g);
    r = E.shoot(S, toward(E.cx(0, 2), E.cy(0) + 0.3));
    ok(r.cell && r.cell[0] === 0 && r.popped.length === 3, 'three in the top row pop (' + (r.popped.length) + ')');
    ok(r.fallen.length === 2 && S.g[E.ix(1, 4)] === 0 && S.g[E.ix(2, 4)] === 0 && S.dropped === 2 && S.bestDrop === 2, 'what hung from them falls and is counted');
    ok(E.count(S.g) === before + 1 - 3 - 2 && !!S.g[E.ix(0, 7)], 'nothing else is lost');

    // a colour that is no longer on the board is never handed out
    const X = E.create(7, 99);
    let queue = true;
    for (let k = 0; k < 60 && !X.done; k++) {
      const have = E.present(X.g);
      queue = queue && have.indexOf(X.cur) >= 0 && have.indexOf(X.next) >= 0;
      E.shoot(X, (k * 13 % 120 - 60) * RAD);
    }
    ok(queue, 'the bubbles in the launcher are always colours still on the board');

    // endings
    S = board([[0, 4, 1]], 1, 2, 3);
    S.g[E.ix(0, 4)] = 1; S.g[E.ix(0, 3)] = 1; S.g[E.ix(0, 5)] = 1; S.g[E.ix(0, 2)] = 1; S.cur = 1;
    r = E.shoot(S, toward(E.cx(1, 3), E.cy(1)));
    ok(S.done === (E.count(S.g) === 0 || S.shots <= 0), 'the round ends only when the board is empty or the shots run out');
    S = board([[0, 0, 1], [0, 8, 2]], 1, 2, 1);
    r = E.shoot(S, 0);
    ok(S.done && !S.won && S.shots === 0 && E.stars(S) === 0, 'no shots left with bubbles standing is a loss with no stars');
    ok(E.shoot(S, 0) === null && E.swap(S) === false, 'a finished round accepts nothing more');
    S = board([[0, 4, 1], [0, 5, 1]], 1, 2, 6);
    r = E.shoot(S, toward(E.cx(0, 3), E.cy(0)));
    ok(S.done && S.won && E.stars(S) >= 1 && r.popped.length === 3, 'popping the last bubbles wins');

    // swapping is free and keeps the shot count
    S = E.create(0, 3);
    const c0 = S.cur, n0 = S.next, sh0 = S.shots;
    E.swap(S);
    ok(S.cur === n0 && S.next === c0 && S.shots === sh0, 'swapping exchanges the two bubbles and costs nothing');

    // stars follow the share of shots left
    const st = (left, max) => { const Z = board([], 1, 2, max); Z.shots = left; Z.won = true; Z.done = true; return E.stars(Z); };
    ok(st(8, 20) === 3 && st(7, 20) === 2 && st(4, 20) === 2 && st(3, 20) === 1 && st(0, 20) === 1, 'three stars from 40% of the shots left, two from 20%, one for any win');
    const pot = (left) => { const Z = board([[0, 0, 1]], 1, 2, 20); Z.shots = left; return E.potential(Z); };
    ok(pot(20) === 3 && pot(9) === 3 && pot(8) === 2 && pot(5) === 2 && pot(4) === 1, 'the stars still possible count the clearing shot itself');
  }

  function testGenerator() {
    head('Bubble Shooter: the twelve levels and the daily boards');
    const t0 = Date.now();
    let ramp = true, grows = true;
    for (let l = 1; l < E.LEVELS; l++) {
      const a = E.params(l - 1), b = E.params(l);
      ramp = ramp && b.colours >= a.colours && b.colours - a.colours <= 1 && b.rows >= a.rows && b.pace < a.pace;
    }
    ok(ramp && E.params(0).colours === 3 && E.params(11).colours === 5 && E.params(0).rows === 4 && E.params(11).rows === 8, 'colours, rows and a tighter budget only ever grow, from 3 colours and 4 rows to 5 and 8');
    ok(E.params(-4).rows === E.params(0).rows && E.params(99).rows === E.params(11).rows, 'a level out of range is clamped');
    const a = E.create(4, E.levelSeed(4)), b = E.create(4, E.levelSeed(4)), c = E.create(5, E.levelSeed(5));
    ok(eq(a, b) && !eq(a, c), 'a level is the same board every time and differs from its neighbour');
    ok(E.levelSeed(0) !== E.levelSeed(1), 'every level has its own seed');
    let anchoredAll = true, colourOk = true, fits = true, mix = true, sizes = [], holes = false;
    for (let l = 0; l < E.LEVELS; l++) {
      for (let k = 0; k < 6; k++) {
        const S = E.create(l, k ? E.levelSeed(l) + k * 977 : E.levelSeed(l)), p = E.params(l), seen = E.anchored(S.g);
        const used = new Set();
        S.g.forEach((v, i) => {
          if (!v) return;
          anchoredAll = anchoredAll && !!seen[i];
          colourOk = colourOk && v <= p.colours;
          used.add(v);
          const r = Math.floor(i / E.W), cc = i % E.W;
          fits = fits && E.isCell(r, cc) && r < p.rows;
        });
        mix = mix && used.size >= Math.min(p.colours, 2);
        sizes.push(E.count(S.g));
        if (E.count(S.g) < p.rows * 8 && l >= 4) holes = true;
        fits = fits && S.shots === S.max && S.max > 0 && S.fired === 0 && !S.done && E.present(S.g).indexOf(S.cur) >= 0;
      }
    }
    ok(anchoredAll, 'every bubble of every generated board hangs from the ceiling');
    ok(colourOk && mix && fits, 'each level uses only its colours (at least two of them), stays inside its rows and starts untouched');
    ok(Math.min(...sizes) >= 20 && Math.max(...sizes) <= 70 && holes, 'boards hold 20 to 70 bubbles and the later ones have gaps (' + Math.min(...sizes) + ' to ' + Math.max(...sizes) + ')');
    const S0 = E.create(0, E.levelSeed(0)), S11 = E.create(11, E.levelSeed(11));
    ok(S0.max / E.count(S0.g) > S11.max / E.count(S11.g), 'the shot budget per bubble shrinks as the levels grow');

    // daily boards: the same day always gives the same board, in the middle of the ramp
    const day = (d) => { const rnd = E.mulberry(Number(d.replace(/-/g, ''))); return [E.dailyLevel(rnd), E.dailySeed(rnd)]; };
    const d1 = day('2026-12-19'), d2 = day('2026-12-19'), d3 = day('2026-12-20');
    ok(eq(d1, d2) && !eq(d1, d3), 'a daily board is fixed by its date');
    let lv = true;
    for (let k = 0; k < 400; k++) { const x = day(new Date(Date.UTC(2026, 0, 1) + k * 86400000).toISOString().slice(0, 10))[0]; lv = lv && x >= 3 && x <= 8; }
    ok(lv, 'daily boards are levels 4 to 9');
    ok(Date.now() - t0 < 4000, 'generating a few hundred boards is quick (' + (Date.now() - t0) + ' ms)');
  }

  function testBot() {
    head('Bubble Shooter: a bot plays every level, a random shooter does not');
    const t0 = Date.now();
    let wins = 0, total = 0, notes = [], threeStar = 0, noStar = 0;
    for (let l = 0; l < E.LEVELS; l++) {
      for (const seed of [E.levelSeed(l), E.levelSeed(l) + 4099]) {
        const S = E.create(l, seed), n = E.count(S.g);
        playBot(S);
        total++;
        if (S.won) { wins++; if (E.stars(S) === 3) threeStar++; } else notes.push(l + ':' + E.count(S.g) + '/' + n);
        ok(S.done && E.count(S.g) === (S.won ? 0 : E.count(S.g)) && S.fired <= S.max, 'level ' + (l + 1) + ' (seed ' + seed + ') ends within its shot budget (' + (S.won ? 'cleared in ' + S.fired + ' of ' + S.max : 'LOST') + ')');
      }
    }
    ok(total === 24 && wins === total, 'the bot clears all ' + total + ' boards (' + wins + ', lost: ' + (notes.join(' ') || 'none') + ')');
    ok(threeStar >= 12, 'most of them with three stars, so the stars are reachable (' + threeStar + ' of ' + total + ')');

    // the dailies: every day of a year is winnable
    let dailyWins = 0, dailyTotal = 0;
    for (let k = 0; k < 30; k++) {
      const d = new Date(Date.UTC(2026, 0, 1) + k * 12 * 86400000).toISOString().slice(0, 10), rnd = E.mulberry(Number(d.replace(/-/g, '')));
      const S = E.create(E.dailyLevel(rnd), E.dailySeed(rnd));
      playBot(S); dailyTotal++; if (S.won) dailyWins++;
    }
    ok(dailyTotal === 30 && dailyWins === dailyTotal, 'the bot clears thirty daily boards (' + dailyWins + ' of ' + dailyTotal + ')');

    // a shooter that aims at random, never swaps and never looks, has to lose most of the time
    let seed = 7;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    let dumbWins = 0, dumbTotal = 0, lateWins = 0, lateTotal = 0;
    for (let l = 0; l < E.LEVELS; l++) for (let k = 0; k < 25; k++) {
      const S = E.create(l, E.levelSeed(l) + k * 31);
      let g = 0; while (!S.done && g++ < 400) E.shoot(S, (rnd() * 2 - 1) * 1.3);
      dumbTotal++; if (S.won) dumbWins++;
      if (l >= 3) { lateTotal++; if (S.won) lateWins++; }
    }
    ok(dumbTotal === 300 && dumbWins / dumbTotal < 0.3, 'a random shooter clears fewer than 30% of the boards (' + dumbWins + ' of ' + dumbTotal + ')');
    ok(lateTotal === 225 && lateWins / lateTotal < 0.1, 'and fewer than 10% from level 4 on (' + lateWins + ' of ' + lateTotal + ')');
    ok(Date.now() - t0 < 25000, 'the whole bot run takes under 25 s (' + (Date.now() - t0) + ' ms)');
  }

  function testSave() {
    head('Bubble Shooter: saved games and progress');
    const S = E.create(6, E.levelSeed(6));
    E.shoot(S, 0.3); E.shoot(S, -0.4); E.swap(S);
    const o = JSON.parse(JSON.stringify(E.serialize(S)));
    const R = E.restore(o);
    ok(!!R && eq(R.g, S.g) && R.shots === S.shots && R.cur === S.cur && R.next === S.next && R.rs === S.rs && R.score === S.score && R.level === 6, 'a saved game comes back as it was');
    // the generator state is saved, so the bubbles that follow are the same ones
    const a = E.restore(JSON.parse(JSON.stringify(E.serialize(S)))), b = S;
    for (let k = 0; k < 6 && !a.done && !b.done; k++) { E.shoot(a, 0.1 * k - 0.2); E.shoot(b, 0.1 * k - 0.2); }
    ok(eq(a.g, b.g) && a.cur === b.cur && a.next === b.next, 'after reopening, the same shots give the same board and the same bubbles');
    const broke = (f) => { const x = JSON.parse(JSON.stringify(o)); f(x); return E.restore(x) === null; };
    ok(broke((x) => { x.v = 2; }) && broke((x) => { x.level = 12; }) && broke((x) => { x.level = '3'; }), 'a wrong version or level is refused');
    ok(broke((x) => { x.g = x.g.slice(1); }) && broke((x) => { x.g = x.g.replace(/./, '9'); }) && broke((x) => { x.g = 5; }), 'a short or damaged board is refused');
    ok(broke((x) => { x.g = '0'.repeat(99); }), 'an empty board is refused');
    ok(broke((x) => { x.g = '0'.repeat(80) + '1' + '0'.repeat(18); }), 'a bubble floating with nothing above it is refused');
    ok(broke((x) => { x.shots = 0; }) && broke((x) => { x.shots = x.max + 1; }) && broke((x) => { x.fired = x.fired + 1; }), 'shots that do not add up are refused');
    ok(broke((x) => { x.cur = 0; }) && broke((x) => { x.next = 6; }) && broke((x) => { x.rs = -1; }) && broke((x) => { x.score = -5; }), 'a bad bubble, generator state or score is refused');
    ok(broke((x) => { x.daily = 5; }), 'a daily marker that is not a string is refused');
    ok(E.restore(null) === null && E.restore('x') === null && E.restore({}) === null && E.restore([]) === null && E.restore(undefined) === null, 'junk is refused');
    // a colour the level does not use cannot be smuggled in
    ok(broke((x) => { const lv0 = E.create(0, 1); const s0 = E.serialize(lv0); s0.g = s0.g.replace(/[12]/, '5'); Object.keys(s0).forEach((k) => { x[k] = s0[k]; }); }), 'a colour the level never uses is refused');

    // progress: best stars per level, the next level opens when one is cleared
    let P = E.freshProg();
    ok(E.validProg(P) && E.unlocked(P) === 0 && !E.allCleared(P), 'a new player has level one open');
    P = E.progress(P, 0, 2);
    ok(E.unlocked(P) === 1 && P.best[0] === 2, 'clearing a level opens the next');
    P = E.progress(P, 0, 1);
    ok(P.best[0] === 2, 'a worse result never lowers the best');
    P = E.progress(P, 0, 3);
    ok(P.best[0] === 3, 'a better one raises it');
    for (let l = 0; l < E.LEVELS; l++) P = E.progress(P, l, 1);
    ok(E.allCleared(P) && E.unlocked(P) === E.LEVELS - 1, 'twelve cleared levels finish the journey');
    ok(!E.validProg({ best: [0, 1] }) && !E.validProg({ best: new Array(12).fill(4) }) && !E.validProg(null) && !E.validProg({ best: new Array(12).fill('1') }), 'damaged progress is refused');
  }

  function testPage() {
    head('Bubble Shooter: the listing, the page, the awards and every language');
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'bubbles');
    ok(!!gm && gm.cat === 'skill' && gm.people === 1 && gm.path === 'games/bubbles/index.html', 'Bubble Shooter is listed as a one-player skill game');
    ok(!!gm && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l]), 'its name and summary exist in every language');
    ok(games.filter((g) => g.id === 'bubbles').length === 1, 'it is listed once');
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
    const others = games.filter((g) => g.id !== 'bubbles');
    const same = others.filter((g) => g.cat === gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    const rest = others.filter((g) => g.cat !== gm.cat).map((g) => [g.id, dE(g.color, gm.color)]).sort((x, y) => x[1] - y[1])[0];
    ok(games.length > 100 && same[1] >= 15 && rest[1] >= 8, 'the accent differs by ΔE ≥ 15 from skill games (nearest ' + same[0] + ', ' + same[1].toFixed(1) + ') and ≥ 8 from the rest (nearest ' + rest[0] + ', ' + rest[1].toFixed(1) + ')');
    ok(1.05 / (lum(gm.color) + 0.05) >= 4.5 && html.indexOf("ACCENT = '" + gm.color + "'") > 0 && /accent: ACCENT/.test(html), 'white text on the accent keeps 4.5:1 and the page uses the listed colour');
    const icon = fs.readFileSync(path.join(ROOT, 'www/games/bubbles/icon.svg'), 'utf8');
    ok(new RegExp('^<svg[^>]*>\\s*<rect width="96" height="96" rx="22" fill="' + gm.soft + '"/>').test(icon.trim()), 'the icon starts on the soft tint of games.json');
    ok(!/localStorage|history\.(push|replace)State|fetch\(|XMLHttpRequest|setInterval|Date\.now/.test(html), 'no direct storage, history, network, interval or wall clock');
    ok(/ctx\.tutorialIfNew/.test(html) && /ctx\.autosave/.test(html) && /ctx\.loadSave/.test(html) && /ctx\.store\.set\('prefs'/.test(html), 'a tutorial, autosave, load and the settings kept');
    ok(/C\.daily\('bubbles'/.test(html) && /C\.stats\.daily\('bubbles'/.test(html) && /dailyDone\('bubbles'/.test(html), 'the daily board is seeded by the day, recorded and checked for a repeat');
    ok(!/color-mix|:has\(|@layer/.test(html), 'no CSS the oldest supported WebView cannot read');
    ok(!/document\.|window\./.test(html.slice(html.indexOf('ENGINE START'), html.indexOf('ENGINE END'))), 'the engine block does not touch the page');
    ok(/pointerdown/.test(html) && /pointermove/.test(html) && /pointerup/.test(html) && /touch-action: none/.test(html) && /ArrowLeft/.test(html) && /C\.keyIs\(e, 's'\)/.test(html), 'aiming by dragging on the board, the arrow keys second, S swaps');
    ok(/class: 'bb-canvas'/.test(html) && /ch-split/.test(html) && /ch-fit/.test(html) && /ResizeObserver/.test(html), 'the board fills the space through the shared split layout');
    const auto = html.match(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme="light"\]\) \{([^}]*)\}/);
    const fixed = html.match(/:root\[data-theme="dark"\] \{([^}]*)\}/);
    const norm = (s) => s.replace(/\s+/g, ' ').trim();
    ok(!!auto && !!fixed && norm(auto[1]) === norm(fixed[1]) && /--bb-field:/.test(fixed[1]), 'dark field colours are given for the system theme and the chosen one, with the same values');
    const keys = [...new Set((html.match(/\n {8}(bb[A-Za-z0-9]+): /g) || []).map((s) => s.trim().replace(/:$/, '')))];
    ok(keys.length >= 30, 'the page has its strings (' + keys.length + ')');
    const lacking = keys.filter((k) => (html.match(new RegExp('\\n {8}' + k + ": '", 'g')) || []).length !== LOCALE_CODES.length);
    ok(lacking.length === 0, 'every string exists once in each of the 14 languages' + (lacking.length ? ' (missing: ' + lacking.slice(0, 5).join(', ') + ')' : ''));
    const core = fs.readFileSync(path.join(ROOT, 'www/lib/chogan.js'), 'utf8');
    const used = [...new Set([...html.matchAll(/C\.t\('([A-Za-z0-9]+)'/g)].map((m) => m[1]))];
    const undef = used.filter((k) => keys.indexOf(k) < 0 && !new RegExp('\\b' + k + ': ').test(core));
    ok(used.length >= 15 && undef.length === 0, 'every C.t key the page uses exists' + (undef.length ? ' (missing: ' + undef.join(', ') + ')' : ''));
    const perLang = (k) => [...html.matchAll(new RegExp('\\n {8}' + k + ": '([^\\n]*)',?\\n", 'g'))].map((m) => m[1]);
    ok(perLang('bbLevelN').length === LOCALE_CODES.length && perLang('bbLevelN').every((s) => s.indexOf('{n}') >= 0) && perLang('bbNextUp').every((s) => s.indexOf('{n}') >= 0), 'the level strings keep their {n} placeholder in all 14 languages');
    const awards = fs.readFileSync(path.join(ROOT, 'www/lib/awards.js'), 'utf8');
    const ids = ['bub-win', 'bub-stars3', 'bub-drop', 'bub-daily'];
    ok(ids.every((id) => core.indexOf("id: '" + id + "'") > 0 && html.indexOf("unlock('" + id + "')") > 0 && awards.indexOf("id: '" + id + "'") > 0) && /bub: 'bubbles'/.test(core), 'the four awards are in the core, the texts and unlocked by the game');
    const row = (id) => awards.split('\n').find((l) => l.indexOf("id: '" + id + "'") > 0) || '';
    ok(ids.every((id) => ['', 'd'].every((q) => LOCALE_CODES.every((l) => new RegExp('[ {]' + q + l + ": '[^']+'").test(row(id))))), 'each award has a title and text in all 14 languages');
    const titles = ids.map((id) => (row(id).match(/ en: '([^']+)'/) || [])[1]);
    ok(titles.every(Boolean) && titles.every((t) => awards.split("en: '" + t + "'").length === 2), 'the English award titles are used by no other award');
    const md = fs.readFileSync(path.join(ROOT, 'GAMES.md'), 'utf8');
    ok(md.indexOf('| Bubble Shooter |') > 0 && md.indexOf('| ' + gm.name.fa + ' |') > 0, 'GAMES.md has both rows');
    const meta = path.join(ROOT, 'fastlane/metadata/android');
    const dirs = fs.readdirSync(meta).filter((d) => fs.existsSync(path.join(meta, d, 'full_description.txt')));
    ok(dirs.length === 14 && dirs.every((d) => { const t = fs.readFileSync(path.join(meta, d, 'full_description.txt'), 'utf8'); const l = d === 'zh-CN' ? 'zh' : d.split('-')[0]; return t.length <= 4000 && t.indexOf('\n* ' + gm.name[l]) > 0; }), 'every store text names the game and stays within 4000 characters');
  }

  return { testRules, testGenerator, testBot, testSave, testPage };
};
