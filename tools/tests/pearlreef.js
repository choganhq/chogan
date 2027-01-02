'use strict';
// #2091: Pearl Reef, the rules of Luzhanqi with sea creatures instead of ranks
const { accentGuard } = require('../accent-exclusions.js');

module.exports = function (T) {
  const { ok, head, loadEngine, rng, fs, path, LOCALE_CODES } = T;

  function testPearlReef() {
    head('Pearl Reef (#2091)');
    const E = loadEngine('pearlreef', 'ReefEngineFactory');
    const html = fs.readFileSync(path.join(T.ROOT, 'www/games/pearlreef/index.html'), 'utf8');

    const post = (r, c) => r * 5 + c;
    // pieces: [side, kind, row, column]; row 0 is side 2's back row
    const pos = (list, mode, turn) => {
      const S = { mode: mode || 'setup', board: [], down: [], floor: [], moved: [], turn: turn || 1, quiet: 0, plies: 0, swap: false, first: false, shown: [false, false, false], result: null, history: [], last: null };
      for (let i = 0; i < 60; i++) { S.board.push(0); S.down.push(false); S.floor.push(0); S.moved.push(false); }
      list.forEach((q) => { S.board[post(q[2], q[3])] = q[0] * 100 + q[1]; });
      return S;
    };
    const go = (S, a, b) => E.apply(S, { from: post(a[0], a[1]), to: post(b[0], b[1]) });
    const dests = (S, a) => E.destinations(S, post(a[0], a[1]));
    const has = (S, a, b) => dests(S, a).indexOf(post(b[0], b[1])) >= 0;
    // a creature on each side that keeps a bare test position from ending by "no move left"
    const idle = [[1, 2, 11, 0], [2, 2, 0, 4]];

    // the water and the pieces
    ok(E.W === 5 && E.H === 12 && E.CELLS === 60 && E.SHELTER.filter(Boolean).length === 10 && E.GROTTO.filter(Boolean).length === 4,
      'five by twelve posts, ten coral shelters, four grottos');
    ok(E.COUNT.reduce((a, b) => a + b, 0) === 25 && E.COUNT[E.PEARL] === 1 && E.COUNT[E.URCHIN] === 3 && E.COUNT[E.PUFFER] === 2 && E.COUNT[E.CRAB] === 3 && E.COUNT[E.WHALE] === 1,
      '25 pieces a side, counted as the army game counts them');
    ok(!E.ROAD[post(5, 1)].includes(post(6, 1)) && !E.ROAD[post(5, 3)].includes(post(6, 3)) && [0, 2, 4].every((c) => E.ROAD[post(5, c)].includes(post(6, c))),
      'only columns 0, 2 and 4 cross the middle');

    // arranging
    const r = rng(11);
    let layouts = 0;
    for (let i = 0; i < 200; i++) { const s = 1 + (i % 2); if (E.layoutOk(E.autoLayout(s, r), s)) layouts++; }
    ok(layouts === 200, 'every generated layout obeys the placing rules (' + layouts + '/200)');
    ok(E.mayStand(E.PEARL, E.at(1, 5, 1), 1) && !E.mayStand(E.PEARL, E.at(1, 5, 0), 1) && !E.mayStand(E.URCHIN, E.at(1, 3, 0), 1) && E.mayStand(E.URCHIN, E.at(1, 4, 0), 1) &&
      !E.mayStand(E.PUFFER, E.at(1, 0, 0), 1) && !E.mayStand(E.CRAB, E.at(1, 1, 1), 1) && !E.mayStand(E.CRAB, E.at(2, 0, 0), 1),
      'pearl in a grotto, urchins in the back two rows, no puffer in front, shelters start empty, own half only');
    const L1 = E.autoLayout(1, rng(3)), L2 = E.autoLayout(2, rng(4));
    const broken = Object.assign({}, L1);
    delete broken[Object.keys(broken)[0]];
    ok(E.newSetup(broken, L2) === null && E.newSetup(L1, L2) !== null, 'a layout that is short a piece is refused');

    // strength
    let bad = 0;
    for (let a = 1; a <= 9; a++) for (let b = 1; b <= 9; b++) if (E.duel(a, b) !== (a > b ? 'win' : a < b ? 'lose' : 'both')) bad++;
    ok(!bad, 'the stronger takes the weaker and equals both leave');
    ok(E.duel(E.PUFFER, 9) === 'both' && E.duel(1, E.PUFFER) === 'both' && E.duel(E.PUFFER, E.URCHIN) === 'both' && E.duel(E.PUFFER, E.PEARL) === 'both',
      'a pufferfish leaves together with whatever it meets');
    ok(E.duel(E.CRAB, E.URCHIN) === 'win' && E.duel(9, E.URCHIN) === 'lose' && E.duel(E.CRAB, E.PEARL) === 'win', 'only the crab clears an urchin; any creature takes a pearl');

    // moving
    const M = pos([[1, 5, 10, 0], [1, E.URCHIN, 10, 4], [1, E.PEARL, 11, 1], [1, 4, 11, 3]].concat(idle));
    ok(!dests(M, [10, 4]).length && !dests(M, [11, 1]).length && !dests(M, [11, 3]).length, 'urchins, pearls and anything in a grotto never move');
    ok(has(M, [10, 0], [1, 0]) && !has(M, [10, 0], [1, 1]) && has(M, [10, 0], [10, 3]), 'a creature runs any distance straight along a current');
    const K = pos([[1, E.CRAB, 10, 0]].concat(idle));
    ok(has(K, [10, 0], [1, 1]) && has(K, [10, 0], [6, 3]), 'only the crab turns corners on the currents');
    const Sh = pos([[1, 9, 8, 1], [2, 3, 9, 1], [1, 3, 9, 2]].concat(idle));
    ok(E.SHELTER[post(9, 1)] && !has(Sh, [8, 1], [9, 1]), 'a creature in a coral shelter cannot be challenged');

    // challenges and what they reveal
    const W1 = pos([[1, 9, 7, 0], [2, E.PUFFER, 6, 0], [2, E.PEARL, 0, 1]].concat(idle));
    const res = go(W1, [7, 0], [6, 0]);
    ok(res.out === 'both' && res.revealed === 1 && W1.shown[1] && !W1.shown[2] && !W1.board[post(6, 0)], 'losing the whale shows where its pearl lies');
    const F = pos([[1, 6, 7, 0], [2, 4, 6, 0]].concat(idle));
    go(F, [7, 0], [6, 0]);
    ok(F.board[post(6, 0)] === 106 && F.floor[post(6, 0)] === 4 && F.turn === 2 && F.quiet === 0, 'the winner stays, known to have beaten that strength');
    const P = pos([[1, 2, 1, 1], [2, E.PEARL, 0, 1]].concat(idle));
    go(P, [1, 1], [0, 1]);
    ok(P.result && P.result.winner === 1 && P.result.why === 'pearl' && go(P, [0, 1], [1, 1]) === null, 'taking the pearl wins and ends the game');
    const Stuck = pos([[1, 5, 7, 0], [1, 2, 11, 0], [2, E.URCHIN, 0, 0], [2, E.PEARL, 0, 1]]);
    go(Stuck, [7, 0], [8, 0]);
    ok(Stuck.result && Stuck.result.winner === 1 && Stuck.result.why === 'stuck', 'a side with no move loses');
    const Q = pos([[1, 9, 11, 0], [2, 2, 0, 4]]);
    Q.quiet = E.QUIET - 1;
    go(Q, [11, 0], [10, 0]);
    ok(Q.result && Q.result.why === 'quiet' && Q.result.winner === 1, 'a long quiet stretch is decided by the stronger side');

    // turned shells
    const shells = E.deal(rng(5));
    const N = E.newFlip(shells);
    ok(N && N.down.filter(Boolean).length === 50 && E.SHELTER.every((s, i) => !s || !N.board[i]), 'fifty shells face down and the shelters empty');
    ok(E.newFlip(shells.slice(1)) === null && E.newFlip(shells.map(() => shells[0])) === null, 'a damaged deal is refused');
    const first = N.board.findIndex((v) => E.sideOf(v) === 2);
    const kind = E.kindOf(N.board[first]);
    E.apply(N, { flip: first });
    ok(N.swap && N.board[first] === 100 + kind && N.turn === 2, 'the first shell turned names the mover\'s colour');
    const G = pos([[1, 5, 1, 1], [2, E.PEARL, 0, 1], [2, E.URCHIN, 0, 0]].concat(idle), 'flip');
    ok(!has(G, [1, 1], [0, 1]), 'a pearl is safe while its side has an urchin');
    G.board[post(0, 0)] = 0;
    ok(has(G, [1, 1], [0, 1]), 'and open once the last urchin is gone');
    G.down[post(0, 1)] = true;
    ok(!has(G, [1, 1], [0, 1]), 'a face-down shell cannot be challenged');

    // the computer must not look under unseen creatures
    let same = 0, asked = 0;
    for (let g = 0; g < 6; g++) {
      const S = E.newSetup(E.autoLayout(1, rng(20 + g)), E.autoLayout(2, rng(40 + g)));
      const play = rng(60 + g);
      for (let i = 0; i < 20 && !S.result; i++) E.apply(S, E.aiMove(S, 'easy', play));
      if (S.result) continue;
      const me = S.turn, other = JSON.parse(JSON.stringify(S));
      // shuffle the other side's hidden kinds among creatures a player could not tell apart
      const groups = {};
      other.board.forEach((v, p) => {
        if (!v || E.sideOf(v) === me || S.moved[p] || S.floor[p] || E.kindOf(v) === E.PEARL) return;
        (groups[E.depth(p, E.sideOf(v)) >= 4] = groups[E.depth(p, E.sideOf(v)) >= 4] || []).push(p);
      });
      Object.keys(groups).forEach((key) => {
        const ps = groups[key], vs = ps.map((p) => other.board[p]).reverse();
        ps.forEach((p, i) => { other.board[p] = vs[i]; });
      });
      asked++;
      if (JSON.stringify(E.aiMove(S, 'hard', rng(9))) === JSON.stringify(E.aiMove(other, 'hard', rng(9)))) same++;
    }
    ok(asked >= 4 && same === asked, 'the hidden-setup bot moves the same when unseen creatures are swapped (' + same + '/' + asked + ')');

    // #2142: six early positions never showed it. Urchins and crabs move differently from the
    // rest, so look at many later positions, where the creatures stand close enough to matter
    let alike = 0, looked = 0;
    for (let g = 0; g < 12; g++) {
      const S = E.newSetup(E.autoLayout(1, rng(200 + g)), E.autoLayout(2, rng(300 + g)));
      const play = rng(400 + g);
      for (let i = 0; i < 160 && !S.result; i++) {
        E.apply(S, E.aiMove(S, 'easy', play));
        if (S.result || i < 20 || i % 7) continue;
        const me = S.turn, other = JSON.parse(JSON.stringify(S));
        const groups = {};
        other.board.forEach((v, p) => {
          if (!v || E.sideOf(v) === me || S.floor[p] || E.kindOf(v) === E.PEARL) return;
          const key = S.moved[p] ? 'moved' : E.depth(p, E.sideOf(v)) >= 4 ? 'back' : 'front';
          (groups[key] = groups[key] || []).push(p);
        });
        Object.keys(groups).forEach((key) => {
          const ps = groups[key], vs = ps.map((p) => other.board[p]).reverse();
          ps.forEach((p, j) => { other.board[p] = vs[j]; });
        });
        looked++;
        if (JSON.stringify(E.aiMove(S, 'hard', rng(9))) === JSON.stringify(E.aiMove(other, 'hard', rng(9)))) alike++;
      }
    }
    ok(looked >= 60 && alike === looked, 'and does so in the middle of a game too (' + alike + '/' + looked + ')');

    // swapping keeps the rival's total strength, which the long-quiet rule once read
    let steady = 0, weighed = 0;
    for (let g = 0; g < 8; g++) {
      const S = E.newSetup(E.autoLayout(1, rng(500 + g)), E.autoLayout(2, rng(600 + g)));
      const play = rng(700 + g);
      for (let i = 0; i < 160 && !S.result; i++) {
        E.apply(S, E.aiMove(S, 'easy', play));
        if (S.result || i < 30 || i % 11) continue;
        const me = S.turn, now = JSON.parse(JSON.stringify(S));
        now.quiet = E.QUIET - 5;
        const runs = [2, E.WHALE].map((kind) => {
          const other = JSON.parse(JSON.stringify(now));
          other.board.forEach((v, p) => {
            if (v && E.sideOf(v) !== me && E.kindOf(v) !== E.PEARL) other.board[p] = E.sideOf(v) * 100 + kind;
          });
          return JSON.stringify(E.aiMove(other, 'hard', rng(9)));
        });
        weighed++;
        if (runs[0] === runs[1]) steady++;
      }
    }
    ok(weighed >= 30 && steady === weighed, 'how strong the unseen creatures are does not change its move late in a quiet stretch (' + steady + '/' + weighed + ')');

    // whole games by the real rules, and a saved history replays to the same water
    const start = (mode, r1, open) => mode === 'setup' ? E.newSetup(E.autoLayout(1, r1), E.autoLayout(2, r1), open) : E.newFlip(E.deal(r1), open);
    const playOut = (mode, levels, seed, open) => {
      const r1 = rng(seed), S = start(mode, r1, open);
      const layouts0 = JSON.parse(JSON.stringify(S.start));
      let illegal = 0;
      while (!S.result && S.plies < 2000) {
        const m = E.aiMove(S, levels[S.turn - 1], r1);
        if (!m || !E.apply(S, m)) { illegal++; break; }
      }
      const R = mode === 'setup' ? E.newSetup(layouts0[0], layouts0[1], open) : E.newFlip(layouts0, open);
      S.history.forEach((h) => E.apply(R, h.length === 1 ? { flip: h[0] } : { from: h[0], to: h[1] }));
      return { S, illegal, replayed: JSON.stringify(R.board) === JSON.stringify(S.board) && JSON.stringify(R.result) === JSON.stringify(S.result) };
    };
    ['setup', 'flip'].forEach((mode) => {
      const whys = {};
      let done = 0, replayed = 0, n = 0, wins = 0;
      const pairs = [['easy', 'easy'], ['medium', 'medium'], ['hard', 'hard']];
      pairs.forEach((levels, k) => {
        for (let g = 0; g < 2; g++) {
          const x = playOut(mode, levels, 100 + k * 10 + g);
          n++;
          if (x.S.result && !x.illegal) { done++; whys[x.S.result.why] = 1; }
          if (x.replayed) replayed++;
        }
      });
      ok(done === n && n === 6, mode + ': bots of every strength finish their games (' + done + '/' + n + ', ' + Object.keys(whys).join(' ') + ')');
      ok(replayed === n, mode + ': a saved history replays to the same water (' + replayed + '/' + n + ')');
      for (let g = 0; g < 6; g++) {
        const me = 1 + (g % 2);
        const x = playOut(mode, me === 1 ? ['medium', 'easy'] : ['easy', 'medium'], 300 + g);
        if (x.S.result && x.S.result.winner === me) wins++;
      }
      ok(wins >= 4, mode + ': the medium bot beats the easy one (' + wins + '/6)');
    });

    // open pieces: the same rules with nothing to hide
    const OS = E.newSetup(L1, L2, true), OF = E.newFlip(shells, true);
    ok(OS && OS.open && !E.newSetup(L1, L2).open && OF && OF.open && !OF.first && !OF.down.some(Boolean) && OF.board.filter(Boolean).length === 50, 'an open shuffled game starts with all fifty creatures face up');
    ok(E.actions(OF, 1).length > 0 && E.actions(OF, 1).every((m) => m.flip === undefined), 'and has moves but no shell to turn');
    const OP = pos([[1, 5, 1, 1], [2, E.PEARL, 0, 1], [2, E.URCHIN, 0, 0]].concat(idle), 'flip');
    OP.open = true;
    ok(!has(OP, [1, 1], [0, 1]), 'in an open shuffled game urchins still keep their pearl safe');
    const OW = pos([[1, 9, 7, 0], [2, E.PUFFER, 6, 0], [2, E.PEARL, 0, 1]].concat(idle));
    OW.open = true;
    ok(go(OW, [7, 0], [6, 0]).revealed === 0, 'losing the whale reveals nothing when everything is open');
    // a whale beside an urchin knows what it is
    const seesUrchin = (open) => {
      const S = pos([[1, 9, 2, 0], [2, E.URCHIN, 1, 0], [2, 8, 2, 1], [1, E.PEARL, 11, 1], [2, E.PEARL, 0, 3], [2, 3, 0, 4]]);
      S.open = open;
      return Array.from({ length: 20 }, (_, i) => E.aiMove(S, 'hard', rng(70 + i))).filter((m) => m.from === post(2, 0) && m.to === post(1, 0)).length;
    };
    ok(seesUrchin(true) === 0, 'the open-pieces bot never runs its whale into an urchin it can see');
    ['setup', 'flip'].forEach((mode) => {
      let done = 0, replayed = 0, wins = 0;
      for (let g = 0; g < 6; g++) {
        const me = 1 + (g % 2), x = playOut(mode, me === 1 ? ['medium', 'easy'] : ['easy', 'medium'], 500 + g, true);
        if (x.S.result && !x.illegal && x.S.open) done++;
        if (x.replayed) replayed++;
        if (x.S.result && x.S.result.winner === me) wins++;
      }
      ok(done === 6 && replayed === 6 && wins >= 4, 'open ' + mode + ': games finish (' + done + '/6), replay (' + replayed + '/6) and medium beats easy (' + wins + '/6)');
    });

    // the page and the catalogue
    const games = T.games().length ? T.games() : JSON.parse(fs.readFileSync(path.join(T.ROOT, 'www/games.json'), 'utf8')).games;
    const gm = games.find((g) => g.id === 'pearlreef');
    ok(gm && gm.cat === 'board' && gm.people === 2, 'listed as a board game for two');
    ok(LOCALE_CODES.length === 14 && LOCALE_CODES.every((l) => gm.name[l] && gm.summary[l] && html.includes("\n      " + l + ": {\n")), 'name, summary and strings in all ' + LOCALE_CODES.length + ' languages');
    const block = (l) => html.slice(html.indexOf('\n      ' + l + ': {\n'), html.indexOf('\n      }', html.indexOf('\n      ' + l + ': {\n')));
    const lacks = LOCALE_CODES.filter((l) => !['piecesT', 'pHidden', 'pOpen', 'rulesOpen'].every((k) => new RegExp('[ ,]' + k + ": '[^']+'").test(block(l))));
    ok(!lacks.length, 'the open-pieces option is written in every language' + (lacks.length ? '; missing: ' + lacks.join(' ') : ''));
    const words = /\b(army|military|soldier|general|colonel|major|captain|lieutenant|brigadier|marshal|sergeant|bomb|mine|war|battle|flag|railway|headquarters)\b/i;
    const en = html.slice(html.indexOf('\n      en: {\n'), html.indexOf('\n      zh: {\n'));
    ok(en.length > 500 && !words.test(en) && !words.test(gm.name.en + ' ' + gm.summary.en), 'no military word in what an English player reads');

    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const rgb = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16)));
    const lum = (h) => { const [a, b, c] = rgb(h); return 0.2126 * a + 0.7152 * b + 0.0722 * c; };
    const lab = (h) => {
      const [a, b, c] = rgb(h);
      const f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
      const x = f((0.4124 * a + 0.3576 * b + 0.1805 * c) / 0.95047), y = f(0.2126 * a + 0.7152 * b + 0.0722 * c), z = f((0.0193 * a + 0.1192 * b + 0.9505 * c) / 1.08883);
      return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    };
    const dE = (a, b) => { const x = lab(a), y = lab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
    ok(['bowling', 'lander'].every((id) => dE(gm.color, games.find((g) => g.id === id).color) >= 8), 'and stays 8 from Bowling and Lander, which skip it in their own checks');
    accentGuard(ok, games, gm, dE, lum, 'pearlreef', { html });
  }
  return { testPearlReef };
};
